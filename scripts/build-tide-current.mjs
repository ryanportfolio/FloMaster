// Works out the paths the tide takes on the service area map: src/assets/tide/current.json.
// Run: node scripts/build-tide-current.mjs [--look <picture.png>]   (about a minute; commit the output)
//
// The flow is solved like water in a flat dish. The level rises everywhere at once, the water comes in
// from the ocean, and the deep channels (zipchart/field.ts) carry most of it. Each path is stored as
// points the same time apart, so a stroke on it runs faster where the water is squeezed. It shows which
// way the tide sets; it is not a survey of currents.
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { CITIES, NEIGHBORS_D } from "../src/components/zipchart/shapes.ts";
import { measure } from "../src/components/zipchart/field.ts";

const OUT = path.resolve(import.meta.dirname, "../src/assets/tide/current.json");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const f = measure([...CITIES.map((c) => c.d), NEIGHBORS_D], CITIES.length);
const un = (h) => { const e = (h >> 10) & 31, m = h & 1023; return (h & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : 0); };
const near = Float32Array.from(f.fine, un), slow = Float32Array.from(f.slow, un);
const W = 1000, H = 827, N = W * H;

// ---- The dish, one cell per unit ----
const depth = new Float32Array(N), wide = new Float32Array(N), dist = new Float32Array(N), frac = new Float32Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, s = (Math.min(f.ch - 1, y >> 1) * f.cw + (x >> 1)) * 4;
  // A cell is water when any part of it is, so rivers narrower than a cell stay joined.
  let n = 0;
  for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) if (near[(y * 2 + b) * f.fw + x * 2 + a] > 0) n++;
  const mid = near[(y * 2 + 1) * f.fw + x * 2 + 1];
  dist[i] = mid > 11 ? Math.max(mid, slow[s]) : mid;
  wide[i] = (f.room[i * 2] / 255) ** 2 * 64;
  if (n && slow[s + 2] > 0.5) { frac[i] = n / 9; depth[i] = Math.max(4, slow[s + 1]); }
}
const k = Float32Array.from(depth, (d, i) => (d ? (d / 30) ** 1.6 * Math.max(0.06, frac[i]) : 0)), src = Float64Array.from(frac), fixed = new Uint8Array(N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (k[y * W + x] && (x === W - 1 || (y === H - 1 && x > 890) || (y === 0 && x > 850))) fixed[y * W + x] = 1;
// Water that goes on past the edge of the map: the upper Bay, the York, the James.
const feed = (x0, y0, x1, y1, total) => {
  const c = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (k[y * W + x]) c.push(y * W + x);
  if (!c.length) throw new Error(`no water at ${x0}, ${y0}`);
  const sum = c.reduce((n, i) => n + k[i], 0);
  for (const i of c) src[i] += (total * k[i]) / sum;
};
feed(515, 0, 785, 2, 300000); feed(455, 0, 514, 2, 30000); feed(20, 78, 40, 120, 26000);

// ---- The flow: a slope p with div(k grad p) = rise, by conjugate gradients ----
const cond = (a, b) => (k[a] && k[b] ? (2 * k[a] * k[b]) / (k[a] + k[b]) : 0);
const ce = new Float64Array(N), cs = new Float64Array(N), dia = new Float64Array(N), p = new Float64Array(N);
for (let i = 0; i < N; i++) { if (i % W < W - 1) ce[i] = cond(i, i + 1); if (i < N - W) cs[i] = cond(i, i + W); }
for (let i = 0; i < N; i++) dia[i] = ce[i] + cs[i] + (i % W ? ce[i - 1] : 0) + (i >= W ? cs[i - W] : 0);
// Only water that reaches the ocean; ponds cut off from it have no flow to solve.
const joined = Uint8Array.from(fixed), todo = [...joined.keys()].filter((i) => joined[i]);
while (todo.length) { const i = todo.pop(); for (const [j, c] of [[i + 1, ce[i]], [i - 1, i % W ? ce[i - 1] : 0], [i + W, cs[i]], [i - W, i >= W ? cs[i - W] : 0]]) if (c && !joined[j]) { joined[j] = 1; todo.push(j); } }
const live = [];
for (let i = 0; i < N; i++) if (joined[i] && !fixed[i]) live.push(i); else if (!joined[i]) depth[i] = 0;
{
  const r = new Float64Array(N), z = new Float64Array(N), s = new Float64Array(N), as = new Float64Array(N);
  let rz = 0;
  for (const i of live) { r[i] = -src[i]; z[i] = r[i] / dia[i]; s[i] = z[i]; rz += r[i] * z[i]; }
  const first = rz; let n = 0;
  for (; n < 12000 && rz > first * 1e-10; n++) {
    let d = 0;
    for (const i of live) { as[i] = dia[i] * s[i] - ce[i] * s[i + 1] - cs[i] * (s[i + W] ?? 0) - (i % W ? ce[i - 1] * s[i - 1] : 0) - (i >= W ? cs[i - W] * s[i - W] : 0); d += s[i] * as[i]; }
    const a = rz / d; let next = 0;
    for (const i of live) { p[i] += a * s[i]; r[i] -= a * as[i]; z[i] = r[i] / dia[i]; next += r[i] * z[i]; }
    const b = next / rz; rz = next;
    for (const i of live) s[i] = z[i] + b * s[i];
  }
  console.log(`flow solved in ${n} steps`);
}
const vx = new Float32Array(N), vy = new Float32Array(N);
for (const i of live) {
  vx[i] = (ce[i] * (p[i] - p[i + 1]) + (i % W ? ce[i - 1] * (p[i - 1] - p[i]) : 0)) / 2;
  vy[i] = (cs[i] * (p[i] - (p[i + W] ?? 0)) + (i >= W ? cs[i - W] * (p[i - W] - p[i]) : 0)) / 2;
}
// Read between the wet cells only.
const read = (x, y, ...of) => {
  const u = clamp(x - 0.5, 0, W - 1.001), v = clamp(y - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = of.map(() => 0); let w = 0;
  for (const [q, s] of [[j * W + i, (1 - a) * (1 - b)], [j * W + i + 1, a * (1 - b)], [(j + 1) * W + i, (1 - a) * b], [(j + 1) * W + i + 1, a * b]]) if (depth[q]) { of.forEach((g, n) => { o[n] += g[q] * s; }); w += s; }
  return w ? o.map((n) => n / w) : o;
};
const at = (g, x, y) => g[clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1)];
// Units per beat. Real speeds differ a hundredfold; the drawing keeps their order and squeezes their size.
const pace = (x, y) => { const [u, v, d] = read(x, y, vx, vy, depth); return clamp(3 * ((Math.hypot(u, v) / d) * 0.035) ** 0.34, 1.3, 4.6); };

// ---- The paths ----
// Strokes stay where there is water at the lowest tide.
const open = (x, y) => { if (x < 0 || y < 0 || x > W || y > H || !at(depth, x, y)) return false; const w = at(wide, x, y); return at(dist, x, y) > Math.min(w * 0.62, 15); };
const taken = new Map(), KEY = 5, key = (x, y) => Math.floor(x / KEY) * 4096 + Math.floor(y / KEY);
const crowded = (x, y, d) => {
  const R = Math.ceil(d / KEY), cx = Math.floor(x / KEY), cy = Math.floor(y / KEY);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) for (const q of taken.get((cx + i) * 4096 + cy + j) ?? []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < d * d) return true;
  return false;
};
function trace(x0, y0, sep) {
  const go = (sign) => {
    const pts = []; let x = x0, y = y0, left = 1;
    for (let n = 0; n < 4000 && pts.length < 90; n++) {
      const [u, v] = read(x, y, vx, vy), m = Math.hypot(u, v); if (m < 1e-9) break;
      const h = 0.4 * sign, [u2, v2] = read(x + (u / m) * h / 2, y + (v / m) * h / 2, vx, vy), m2 = Math.hypot(u2, v2); if (m2 < 1e-9) break;
      x += (u2 / m2) * h; y += (v2 / m2) * h;
      if (!open(x, y) || crowded(x, y, sep)) break;
      // Never back past itself (a swirl in a dead-end corner).
      if (n % 12 === 0 && pts.some(([a, b], i) => i < pts.length - 8 && Math.hypot(a - x, b - y) < 1.2)) break;
      left -= 0.4 / pace(x, y);
      if (left <= 0) { pts.push([x, y]); left += 1; }
    }
    return pts;
  };
  const pts = [...go(-1).reverse(), [x0, y0], ...go(1)];
  // Ease the bends: more in open water, a little in the rivers.
  for (let n = 0; n < 12; n++) for (let i = 1; i < pts.length - 1; i++) if (n < 2 || at(wide, ...pts[i]) > 14) pts[i] = [0, 1].map((a) => pts[i][a] / 2 + (pts[i - 1][a] + pts[i + 1][a]) / 4);
  return pts;
}
const lines = [];
function add(x, y, sep, tier, min) {
  if (!open(x, y) || crowded(x, y, sep)) return;
  const pts = trace(x, y, sep * 0.62);
  if (pts.length < min) return;
  pts.forEach(([a, b], i) => { for (const [X, Y] of i ? [[a, b], [(a + pts[i - 1][0]) / 2, (b + pts[i - 1][1]) / 2]] : [[a, b]]) { const c = key(X, Y); if (!taken.has(c)) taken.set(c, []); taken.get(c).push([X, Y]); } });
  lines.push({ tier, pts });
}
// Tier 4: the Roads, the James and the other named rivers, drawn on the whole map. From the deepest
// spot close by, so the path starts in the channel.
const RIVERS = [[548, 332, 7], [505, 352, 7], [470, 356, 7], [520, 330, 7], [515, 368, 7], [445, 345, 7], [452, 372, 7], [400, 283, 8], [345, 243, 8], [360, 262, 8], [318, 232, 8], [305, 180, 8], [265, 128, 8], [230, 135, 8], [150, 104, 8],
  [537, 395, 5], [541, 432, 4], [571, 480, 3], [561, 520, 3], [600, 461, 3], [515, 460, 3], [492, 472, 3], [420, 412, 4], [398, 440, 3], [372, 472, 3], [722, 402, 3], [735, 415, 3], [708, 418, 3], [765, 405, 3]];
for (const [x, y, sep] of RIVERS) {
  let best = [x, y], v = -9;
  for (let j = -4; j <= 4; j += 0.5) for (let i = -4; i <= 4; i += 0.5) { const d = at(dist, x + i, y + j); if (at(depth, x + i, y + j) && d > v) { v = d; best = [x + i, y + j]; } }
  add(...(sep > 4 ? [x, y] : best), sep, 4, 4);
}
// Tier 0 is open water on the whole map; 1 to 3 fill in as the view comes closer.
const rnd = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
for (const [sep, tier, min] of [[44, 0, 9], [21, 1, 7], [10, 2, 6], [5, 3, 5]]) {
  const seeds = [];
  for (let y = 1; y < H; y += sep / 2.6) for (let x = 1; x < W; x += sep / 2.6) seeds.push([x + (rnd(x | 0, y | 0, 11) - 0.5) * sep * 0.4, y + (rnd(x | 0, y | 0, 12) - 0.5) * sep * 0.4]);
  seeds.sort((a, b) => rnd((a[0] * 9) | 0, (a[1] * 9) | 0, 13) - rnd((b[0] * 9) | 0, (b[1] * 9) | 0, 13));
  for (const [x, y] of seeds) if (tier < 3 || at(wide, x, y) < 24) add(x, y, sep, tier, min);
}

// Each path: tier, start x and y in fifths of a unit, then two characters a point, the step from the last.
const text = lines.map(({ tier, pts }) => {
  let X = Math.round(pts[0][0] * 5), Y = Math.round(pts[0][1] * 5), s = `${tier},${X},${Y},`;
  for (const [a, b] of pts.slice(1)) for (const xy of [0, 1]) { const q = clamp(Math.round([a, b][xy] * 5) - (xy ? Y : X), -40, 40); if (xy) Y += q; else X += q; s += String.fromCharCode(80 + q); }
  return s.replaceAll("\\", "~");
}).join(" ");
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ about: "Built by scripts/build-tide-current.mjs. Do not edit.", lines: text }));
console.log(`${lines.length} paths (${[0, 1, 2, 3, 4].map((t) => lines.filter((l) => l.tier === t).length).join(", ")}), ${(gzipSync(text).length / 1024).toFixed(1)} KB compressed`);

const look = process.argv[process.argv.indexOf("--look") + 1];
if (process.argv.includes("--look")) {
  const { default: sharp } = await import("sharp");
  const px = Buffer.alloc(N * 3), color = ["#ffd27a", "#7fe0c8", "#8fb7ff", "#e58fd0", "#ff7a5a"];
  for (let i = 0; i < N; i++) { const v = dist[i] <= 0 ? 235 : clamp(150 - depth[i] * 2.6, 0, 255); px.set(dist[i] <= 0 ? [v, v, v] : depth[i] ? [v * 0.4, v * 0.7, v + 30] : [30, 90, 90], i * 3); }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}">${lines.map((l) => `<path d="M${l.pts.map((q) => q.map((n) => n.toFixed(1)).join(" ")).join("L")}" fill="none" stroke="${color[l.tier]}" stroke-width="${l.tier % 4 ? 0.4 : 1}"/>`).join("")}</svg>`;
  const base = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).resize(W * 2, H * 2).png().toBuffer();
  await sharp(base).composite([{ input: Buffer.from(svg) }]).png().toFile(look);
}
