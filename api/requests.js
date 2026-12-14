// Vercel Node function. Resend acceptance is not a delivery receipt or an appointment.
import { Redis } from "@upstash/redis";
import { createHash, createHmac } from "node:crypto";
import { zips, sometimes } from "../src/data/coverage.js";
import { jobs, phoneDigits, requestDates, windowHours, workingHours } from "../src/data/requestRules.js";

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
  const { type, what = "", biz, addr, need, job, note = "", date, start, street, zip } = data;
  if (type === "callback" && only(data, ["type", "phone", "what"]) && message(what, 0)) {
    return { subject: "FloMasters callback request", text: `Phone: ${phone}\nMessage: ${what.trim() || "None"}` };
  }
  if (type === "commercial" && only(data, ["type", "phone", "biz", "addr", "need"]) &&
      line(biz, 2, 150) && line(addr, 5, 250) && message(need, 3)) {
    return { subject: "FloMasters commercial visit request", text: `Phone: ${phone}\nBusiness: ${biz.trim()}\nSite: ${addr.trim()}\nWork requested: ${need.trim()}` };
  }
  if (type !== "booking" || !only(data, ["type", "phone", "job", "note", "date", "start", "street", "zip"]) ||
      typeof job !== "string" || !Object.hasOwn(jobs, job) || !line(note, 0, 500) || (job !== "other" && note) ||
      !line(street, 4, 200) || typeof zip !== "string" || !Object.hasOwn(zips, zip) || !validWindow(date, start)) return;
  return {
    subject: "FloMasters visit request (not scheduled)",
    text: [
      `Phone: ${phone}`,
      `Requested: ${date}, ${start}:00 to ${start + windowHours}:00 Virginia time (not confirmed)`,
      `Address: ${street.trim()}, ${zips[zip]} VA ${zip}${sometimes.includes(zip) ? " (check coverage)" : ""}`,
      `Problem: ${jobs[job]}${note.trim() ? `: ${note.trim()}` : ""}`,
    ].join("\n"),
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
