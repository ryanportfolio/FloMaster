// Vercel Node function. Resend acceptance is not a delivery receipt or an appointment.
import { Redis } from "@upstash/redis";
import { createHash, createHmac } from "node:crypto";
import { zips, sometimes } from "../src/data/coverage.js";
import { jobs, phoneDigits, requestDates, windowHours, workingHours } from "../src/data/requestRules.js";
import { prices, summary } from "../src/data/prices.js";
import { calendarUrl, day, hours, mapsUrl, prettyPhone, smsUrl, telUrl, workOrder } from "./_email.js";

const json = (status) => Response.json({ ok: status === 200 }, {
  status, headers: { "Cache-Control": "no-store", ...(status === 405 && { Allow: "POST" }) },
});
const only = (data, keys) => Object.keys(data).every(k => keys.includes(k));
const line = (s, min, max) => typeof s === "string" && s.length <= max && s.trim().length >= min && !/[\x00-\x1f\x7f]/.test(s);
const message = (s, min) => typeof s === "string" && s.length <= 2000 && s.trim().length >= min && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);

function validWindow(date, start) {
  if (!Number.isInteger(start) || !requestDates().includes(date)) return false;
  const day = new Date(`${date}T00:00:00Z`);
  const [open, close] = workingHours[day.getUTCDay()];
  return start >= open && start + windowHours <= close && (start - open) % windowHours === 0;
}

// Match textarea length semantics and accept addresses pasted from spreadsheets.
function clean(value) {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").replace(/\t/g, " ") : value;
}

function email(data) {
  const phone = phoneDigits(data?.phone);
  if (!phone) return;
  const { type, name = "", what = "", biz, addr, need, job, note = "", date, start, street, unit = "", zip } = data;
  const reach = [{ label: "Call", href: telUrl(phone) }, { label: "Text", href: smsUrl(phone) }];
  const phoneRow = { k: "Phone", lines: [prettyPhone(phone)] };
  if (type === "callback" && only(data, ["type", "name", "phone", "what"]) && line(name, 0, 100) && message(what, 0)) {
    const who = name.trim();
    return {
      subject: `Callback request: ${prettyPhone(phone)}`,
      text: `${who ? `Name: ${who}\n` : ""}Phone: ${phone}\nMessage: ${what.trim() || "None"}`,
      html: workOrder({ status: "Callback request", title: prettyPhone(phone), rows: [...(who ? [{ k: "Name", lines: [who] }] : []), { k: "Message", text: what.trim() || "None" }], main: reach }),
    };
  }
  if (type === "commercial" && only(data, ["type", "phone", "biz", "addr", "need"]) &&
      line(biz, 2, 150) && line(addr, 5, 250) && message(need, 3)) {
    return {
      subject: `Commercial visit request: ${prettyPhone(phone)}`,
      text: `Phone: ${phone}\nBusiness: ${biz.trim()}\nSite: ${addr.trim()}\nWork requested: ${need.trim()}`,
      html: workOrder({
        status: "Commercial visit request", title: biz.trim(),
        rows: [{ k: "Site", lines: [addr.trim()] }, { k: "Work", text: need.trim() }, phoneRow],
        main: reach, more: [{ label: "Open in Maps", href: mapsUrl(addr.trim()) }],
      }),
    };
  }
  if (type !== "booking" || !only(data, ["type", "name", "phone", "job", "note", "date", "start", "street", "unit", "zip"]) ||
      !line(name, 0, 100) || typeof job !== "string" || !Object.hasOwn(jobs, job) || !line(note, 0, 500) || (job !== "other" && note) ||
      !line(street, 4, 200) || !line(unit, 0, 50) || typeof zip !== "string" || !Object.hasOwn(zips, zip) || !validWindow(date, start)) return;
  const who = name.trim();
  const city = zips[zip], check = sometimes.includes(zip);
  const where = `${street.trim()}${unit.trim() ? `, ${unit.trim()}` : ""}`;
  const when = `${day(date)}, ${hours(start, windowHours)}`;
  const problem = `${jobs[job]}${note.trim() ? `: ${note.trim()}` : ""}`;
  const shown = prices[job];
  return {
    subject: `Visit request (not scheduled): ${jobs[job]}, ${day(date)} ${hours(start, windowHours).split(" ")[0]}, ${city}`,
    text: [
      ...(who ? [`Name: ${who}`] : []),
      `Phone: ${phone}`,
      `Requested: ${date}, ${start}:00 to ${start + windowHours}:00 Virginia time (not confirmed)`,
      `Address: ${where}, ${city} VA ${zip}${check ? " (check coverage)" : ""}`,
      `Problem: ${problem}`,
    ].join("\n"),
    html: workOrder({
      status: "Visit request · not scheduled yet", title: jobs[job],
      rows: [
        ...(note.trim() ? [{ k: "Details", text: note.trim() }] : []),
        { k: "When", lines: [day(date), hours(start, windowHours)] },
        ...(who ? [{ k: "Name", lines: [who] }] : []),
        { k: "Where", lines: [where, `${city}, VA ${zip}`], ...(check && { warn: "Check coverage for this ZIP" }) },
        phoneRow,
        // From the price list in prices.js, which the public site hides until the prices are confirmed.
        ...(shown ? [shown.length === 1 ? { k: "Price list", text: `${shown[0].job} ${shown[0].range}` } : { k: "Prices", text: `Typical prices ${summary(shown).toLowerCase()}` }] : []),
      ],
      main: [reach[0], { label: "Text to confirm", href: smsUrl(phone, `Hi, this is FloMasters Plumbing. I can come ${when}. Reply YES to confirm.`) }],
      more: [
        { label: "Open in Maps", href: mapsUrl(`${street.trim()}, ${city}, VA ${zip}`) },
        { label: "Add to calendar", href: calendarUrl({ title: `${jobs[job]} (${who || prettyPhone(phone)})`, date, start, length: windowHours, location: `${where}, ${city}, VA ${zip}`, details: `${problem}\n${who ? `Name: ${who}\n` : ""}Phone: ${prettyPhone(phone)}` }) },
      ],
    }),
  };
}

// Vercel sets x-real-ip. Limit attempts across function instances without
// storing the address or any form content. Expire even abandoned counters.
async function withinLimit(request, token) {
  const ip = request.headers.get("x-real-ip");
  const env = process.env;
  if (!ip || !(env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL) ||
      !(env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)) throw Error("Limiter unavailable");
  const digest = createHmac("sha256", token).update(ip).digest("hex");
  const key = `flomaster:requests:${digest}`;
  const redis = Redis.fromEnv();
  const [count] = await redis.multi().incr(key).expire(key, 600, "NX").exec();
  return count <= 10;
}

export default {
  async fetch(request) {
    if (request.method !== "POST") return json(405);
    if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) return json(415);
    const key = request.headers.get("idempotency-key");
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key)) return json(400);
    const limit = 16 * 1024;
    if (Number(request.headers.get("content-length")) > limit) return json(413);
    let mail;
    try {
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > limit) return json(413);
      mail = email(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes), (_, v) => clean(v)));
    } catch { return json(400); }
    if (!mail) return json(400);

    const token = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM?.trim();
    const to = process.env.RESEND_TO?.trim();
    const mailbox = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
    if (!token || /[^!-~]/.test(token) || !from || !to || !mailbox.test(from) || !mailbox.test(to)) return json(503);
    try {
      if (!await withinLimit(request, token)) return json(429);
    } catch { return json(503); }
    const body = JSON.stringify({ from, to: [to], ...mail });
    // One attempt ID survives retries. Editing a field creates a distinct message.
    const id = createHash("sha256").update(key).update(body).digest("hex");
    try {
      const result = await fetch("https://api.resend.com/emails", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8000), body,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": id },
      });
      if (result.status === 409) return json(409);
      if (!result.ok) return json(502);
      const receipt = await result.json();
      return json(typeof receipt?.id === "string" && receipt.id.trim() ? 200 : 502);
    } catch { return json(502); }
  },
};
