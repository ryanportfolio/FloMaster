// The owner's notification as an HTML email that looks like the site's work order: a status line,
// the request as label and value rows, then large buttons to call, text, open the address in Maps
// and add the visit to a calendar. Tables and inline styles only, since mail apps drop the rest.
// Every value is escaped here; callers pass plain text.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const prettyPhone = (d) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
const hour = (h) => `${h % 12 || 12}${h < 12 ? "AM" : "PM"}`;
/** 8, 2 -> "8AM - 10AM" */
export const hours = (start, length) => `${hour(start)} - ${hour(start + length)}`;
/** A Virginia calendar day, formatted from its own components: "2026-12-23" -> "Wed, Dec 23" */
export const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export const telUrl = (digits) => `tel:+1${digits}`;
// "?&body=" is the form both iOS and Android accept.
export const smsUrl = (digits, body = "") => `sms:+1${digits}${body ? `?&body=${encodeURIComponent(body)}` : ""}`;
export const mapsUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
export function calendarUrl({ title, date, start, length, location, details }) {
  const at = (h) => `${date.replaceAll("-", "")}T${String(h).padStart(2, "0")}0000`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${at(start)}/${at(start + length)}`, ctz: "America/New_York", location, details });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const NAVY = "#1b3556", INK = "#12253f", SOFT = "#44546a", LINE = "#d6dee8", SIGNAL = "#c2410c", TINT = "#e4f1f9";
// A long run with no spaces (a pasted link) wraps inside the card, so it never widens the table.
const WRAP = "word-break:break-word;overflow-wrap:anywhere;";
const SLAB = "Georgia,'Times New Roman',serif", BODY = "-apple-system,'Segoe UI',Roboto,Arial,sans-serif";

// A row: its label, then either `lines` (the first set large, the rest a little smaller), or `text`
// (a customer's own words, kept as written with their line breaks). `warn` adds an orange note.
function row({ k, lines, text, warn }, last) {
  const edge = `border-top:1px solid ${LINE};${last ? `border-bottom:2px solid ${NAVY};` : ""}`;
  const value = text !== undefined
    ? `<div style="font:400 17px/1.45 ${BODY};color:#13233a;${WRAP}">${esc(text).replace(/\n/g, "<br>")}</div>`
    : lines.map((l, i) => `<div style="font:700 ${i ? 17 : 19}px/1.3 ${SLAB};color:${INK};${WRAP}">${esc(l)}</div>`).join("");
  const note = warn ? `<div style="font:700 14px/1.4 ${BODY};color:${SIGNAL};margin-top:3px;">${esc(warn)}</div>` : "";
  return `<tr><td style="padding:11px 12px 11px 0;${edge}width:80px;font:400 14px/1.4 ${BODY};color:${SOFT};vertical-align:top;">${esc(k)}</td><td style="padding:11px 0;${edge}vertical-align:top;">${value}${note}</td></tr>`;
}

const button = (b, i, main) => {
  const look = main
    ? `background:${i ? NAVY : SIGNAL};color:#ffffff;font:700 18px ${BODY};padding:15px 8px;`
    : `background:${TINT};color:${INK};font:700 16px ${BODY};padding:13px 8px;`;
  return `<td width="50%" style="padding:${main ? 0 : 10}px ${i ? 0 : 5}px 0 ${i ? 5 : 0}px;"><a href="${esc(b.href)}" style="display:block;text-align:center;text-decoration:none;border-radius:10px;${look}">${esc(b.label)}</a></td>`;
};
const pair = (list, main) => list.length ? `<tr>${list.map((b, i) => button(b, i, main)).join("")}${list.length === 1 ? '<td width="50%"></td>' : ""}</tr>` : "";

/**
 * @param {{ status: string, title: string, rows: { k: string, lines?: string[], text?: string, warn?: string }[],
 *   main: { label: string, href: string }[], more?: { label: string, href: string }[] }} mail
 */
export function workOrder({ status, title, rows, main, more = [] }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(status)}</title></head>
<body style="margin:0;background:${TINT};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TINT};"><tr><td align="center" style="padding:18px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;">
<tr><td style="padding:18px 20px 12px;border-bottom:2px solid ${NAVY};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="font:400 20px ${SLAB};letter-spacing:2px;color:${NAVY};">FLOMASTERS</td>
<td align="right" style="font:700 15px ${SLAB};letter-spacing:1px;color:${INK};">WORK ORDER</td>
</tr></table></td></tr>
<tr><td style="padding:16px 20px 4px;">
<div style="font:700 13px/1.3 ${BODY};letter-spacing:1.5px;text-transform:uppercase;color:${SIGNAL};">${esc(status)}</div>
<div style="font:700 28px/1.15 ${SLAB};color:${INK};margin-top:6px;">${esc(title)}</div>
</td></tr>
<tr><td style="padding:10px 20px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;">
${rows.map((r, i) => row(r, i === rows.length - 1)).join("\n")}
</table></td></tr>
<tr><td style="padding:16px 20px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${pair(main, true)}${pair(more, false)}
</table></td></tr>
</table>
</td></tr></table>
</body></html>`;
}
