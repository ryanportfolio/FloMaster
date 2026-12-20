// Vercel Node function. Resend calls it when mail arrives for the domain (webhook event
// "email.received"); it sends that mail on to the owner's inbox (RESEND_TO), with the original
// sender as the reply-to. The webhook carries only the mail's ID, so the content is read back from
// Resend. Nothing is stored here.
import { createHmac, timingSafeEqual } from "node:crypto";

const json = (status) => Response.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "no-store", ...(status === 405 && { Allow: "POST" }) } });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mailbox = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const TOLERANCE = 300; // seconds a signed webhook stays valid
const MAX_ATTACHED = 20 * 1024 * 1024; // larger attachments are named, not sent on

// Svix signature (Resend's webhooks): HMAC-SHA256 of "id.timestamp.body" with the base64 secret
// after "whsec_". The header may list several "v1,<signature>" values during a secret rotation.
function signed(body, headers, secret) {
  const id = headers.get("svix-id"), time = headers.get("svix-timestamp"), given = headers.get("svix-signature");
  if (!id || !given || !/^\d{1,12}$/.test(time ?? "") || Math.abs(Date.now() / 1000 - Number(time)) > TOLERANCE) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  if (!key.length) return false;
  const want = createHmac("sha256", key).update(`${id}.${time}.${body}`).digest();
  return given.split(" ").some((part) => {
    const [version, value] = part.split(",");
    const got = Buffer.from(value ?? "", "base64");
    return version === "v1" && got.length === want.length && timingSafeEqual(got, want);
  });
}

// "Name <a@b.c>" or "a@b.c" -> "a@b.c" (empty when it isn't one plain address)
const address = (from) => {
  const found = String(from ?? "").match(/<([^<>]+)>\s*$/)?.[1] ?? String(from ?? "").trim();
  return mailbox.test(found) ? found : "";
};

export default {
  async fetch(request) {
    if (request.method !== "POST") return json(405);
    const env = process.env;
    const secret = env.RESEND_WEBHOOK_SECRET?.trim();
    // Reading received mail needs a full-access key; the sending key alone is refused.
    const token = (env.RESEND_INBOUND_KEY || env.RESEND_API_KEY)?.trim();
    const from = env.RESEND_FROM?.trim(), to = env.RESEND_TO?.trim();
    if (!secret || !token || /[^!-~]/.test(token) || !from || !to || !mailbox.test(from) || !mailbox.test(to)) return json(503);

    const limit = 64 * 1024;
    if (Number(request.headers.get("content-length")) > limit) return json(413);
    const body = await request.text();
    if (body.length > limit) return json(413);
    if (!signed(body, request.headers, secret)) return json(401);
    let event;
    try { event = JSON.parse(body); } catch { return json(400); }
    if (event?.type !== "email.received") return json(200);
    const id = event.data?.email_id;
    if (typeof id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return json(400);

    const auth = { Authorization: `Bearer ${token}` };
    const get = async (path) => {
      const result = await fetch(`https://api.resend.com/emails/receiving/${id}${path}`, { headers: auth, redirect: "error", signal: AbortSignal.timeout(8000) });
      if (!result.ok) throw Error(`Resend ${result.status}`);
      return result.json();
    };
    try {
      const mail = await get("");
      const sender = address(mail.from);
      // Our own sending address must never loop back in, and mail that fails both sender checks is dropped.
      if (sender.toLowerCase() === from.toLowerCase()) return json(200);
      if (mail.authentication?.spf === "fail" && mail.authentication?.dkim === "fail") return json(200);

      // Files the sender attached (pictures inside the message are already part of its HTML).
      const files = (mail.attachments ?? []).filter((a) => a.content_disposition !== "inline");
      let attachments = [], left = "";
      if (files.length) {
        const total = files.reduce((sum, a) => sum + (a.size ?? 0), 0);
        if (total > MAX_ATTACHED) left = `Attachments not forwarded (too large): ${files.map((a) => a.filename || "unnamed").join(", ")}`;
        else {
          const urls = new Map((await get("/attachments?limit=100")).data.map((a) => [a.id, a.download_url]));
          attachments = files.flatMap((a) => urls.get(a.id) ? [{ filename: a.filename || "attachment", path: urls.get(a.id) }] : []);
        }
      }

      const who = `From ${mail.from || "unknown sender"} to ${(mail.to ?? []).join(", ")}`;
      const note = [who, left].filter(Boolean);
      const text = `${note.join("\n")}\n\n${mail.text ?? ""}`;
      const html = `<p style="font:14px/1.4 Arial,sans-serif;color:#44546a;border-bottom:1px solid #d6dee8;padding-bottom:8px;">${note.map(esc).join("<br>")}</p>${mail.html ?? `<pre style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap;">${esc(mail.text ?? "")}</pre>`}`;
      const subject = String(mail.subject || "(no subject)").replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, 300);
      const sent = await fetch("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
        // A redelivered webhook for the same mail reuses the key, so the owner gets it once.
        headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": `inbound-${id}` },
        body: JSON.stringify({ from, to: [to], subject, text, html, ...(sender && { reply_to: [sender] }), ...(attachments.length && { attachments }) }),
      });
      // 409: an earlier delivery of this webhook already sent it.
      return json(sent.ok || sent.status === 409 ? 200 : 502);
    } catch { return json(502); }
  },
};
