// The plate as a still SVG, cut from the same lines as the live one, for readers without scripts,
// WebGL or motion. The water stands as far as the stop shown.
import { AFTER } from "./engrave.mjs";
import { layout } from "./plan.mjs";
import { draw } from "./house.mjs";
import { drop } from "./drop.mjs";
import { outlines } from "./water.mjs";

const INKS = ["#d8cdb4", "#8e9296", "#f0a675", "#d3cfc4", "#6fb9e4", "#f4fcff", "#6d6c66", "#ffcb9c", "#b89c78", "#f3ecdb", "#7fa08f", "#4a6078", "#e8c987", "#8fd2f6"];
const S = (name) => (l) => l.S[name];
// Centre, scale and size of each picture, and how far the water has come.
export const shots = {
  house: { tall: false, cx: 49, cy: 21.4, z: 11.7, w: 1200, h: 830, at: S("end"), pitch: 6.4 },
  "house-tall": { tall: true, cx: 26, cy: 27, z: 10.4, w: 620, h: 1080, at: S("end"), pitch: 6 },
  "leaks-and-pipes": { cx: 60, cy: 1.4, z: 58, w: 800, h: 600, at: (l) => l.S.cross + 10 },
  "water-heaters": { cx: 16.4, cy: 9.3, z: 50, w: 800, h: 600, at: S("dip") },
  fixtures: { cx: 36.6, cy: 28.2, z: 35, w: 800, h: 600, at: (l) => l.S.spout + 0.9 },
  drains: { cx: 34.4, cy: 25, z: 58, w: 800, h: 600, at: (l) => l.S.stack + 4 },
  "sewer-lines": { cx: 74, cy: -5.2, z: 46, w: 800, h: 600, at: S("city") },
};
const plates = {};

const num = (v) => {
  const s = v.toFixed(1).replace(/\.0$/, "").replace(/^(-?)0\./, "$1.");
  return s === "-0" ? "0" : s;
};
const pair = (a, b) => (b.startsWith("-") ? a + b : `${a} ${b}`);
const ipair = (a, b) => (b < 0 ? `${a}${b}` : `${a} ${b}`);

export function still(name) {
  const { tall = false, cx, cy, z, w, h, at, pitch = 5 } = shots[name], l = layout(tall), g = (plates[tall] ??= draw(l)), s0 = at(l), groups = new Map(), end = name.startsWith("house") ? 1e9 : s0;
  const parts = []; drop(l, { s: s0, z }, (p, ink) => parts.push([p, ink]), 0, 0);
  const add = (p, ink, tone, key) => {
    // A stroke becomes a few runs of even width; tenths of a pixel are not needed.
    const pts = p.map((q) => [w / 2 + (q[0] - cx) * z, h / 2 - (q[1] - cy) * z, q[2] * tone]);
    if (!pts.some((q) => q[0] > -20 && q[0] < w + 20 && q[1] > -20 && q[1] < h + 20)) return;
    let run = [], was = 0;
    const flush = () => {
      if (run.length > 1 && was > 0) {
        const keep = [run[0]];
        for (let i = 1; i < run.length - 1; i++) { const a = keep.at(-1), b = run[i], c = run[i + 1], l2 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / l2 > 0.45 || Math.hypot(b[0] - a[0], b[1] - a[1]) > 300) keep.push(b); }
        keep.push(run.at(-1));
        let x = Math.round(keep[0][0]), y = Math.round(keep[0][1]), d = `M${ipair(x, y)}`, has = false;
        if (key === 1) { d = "M" + keep.map((q) => pair(num(q[0]), num(q[1]))).join("L"); has = keep.length > 1; }
        else for (const q of keep.slice(1)) { const nx = Math.round(q[0]), ny = Math.round(q[1]); if (nx === x && ny === y) continue; d += ny === y ? `h${nx - x}` : nx === x ? `v${ny - y}` : `l${ipair(nx - x, ny - y)}`; x = nx; y = ny; has = true; }
        const id = `${key}|${ink}|${was}`;
        if (has) groups.set(id, (groups.get(id) || "") + d);
      }
      run = [];
    };
    for (let i = 1; i < pts.length; i++) { const t = Math.min(4, Math.round((pts[i][2] + pts[i - 1][2]) * 1.9)); if (t !== was) { flush(); run = [pts[i - 1]]; was = t; } run.push(pts[i]); }
    flush();
  };
  for (const s of g.strokes) {
    if (s.d * z < pitch) continue;
    if (s.flag === AFTER && s.p[0][6] > end) continue;
    // Behind the front the pipe stands open: only the lines along its two walls are left.
    const open = (q) => (!s.flag && q[6] >= 0 && q[6] < s0 && Math.abs(q[5]) < s.r * 0.6 ? [q[0], q[1], 0] : q);
    add(s.flag === AFTER ? s.p.filter((q) => q[6] <= end) : s.p.map(open), s.ink, 1, s.flag === AFTER ? 0.5 : 0);
  }
  const heat = l.heat(s0) > 0.5;
  for (const [p, ink] of parts) add(p, ink, 1.1, 1);
  const paths = (k) => [...groups].filter(([id]) => (id.startsWith("1|") ? 1 : 0) === k).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])).map(([id, v]) => { const [, ink, t] = id.split("|"); return `<path d="${v}" stroke="${ink === "14" ? (heat ? "#ffd3a0" : "#a9e2ff") : ink === "15" ? "#fff" : INKS[ink]}" stroke-width="${(0.35 + t * 0.52).toFixed(2).replace(/^0\./, ".")}"/>`; }).join("");
  // The water, only where the picture shows it and with no more corners than its bends need.
  const px = ([x, y]) => [w / 2 + (x - cx) * z, h / 2 - (y - cy) * z], near = ([x, y]) => x > -60 && x < w + 60 && y > -60 && y < h + 60;
  const thin = (p) => {
    const kept = [p[0]];
    for (let i = 1; i < p.length - 1; i++) { const a = kept.at(-1), b = p[i], c = p[i + 1]; if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 0.3 * Math.hypot(c[0] - a[0], c[1] - a[1])) kept.push(b); }
    return [...kept, p.at(-1)];
  };
  const banks = outlines(l, s0).flatMap(([one, two]) => {
    const runs = [[]];
    one.forEach((p, i) => { const a = px(p), b = px(two[i]); if (near(a) || near(b)) runs.at(-1).push([a, b]); else if (runs.at(-1).length) runs.push([]); });
    return runs.filter((r) => r.length > 1).map((r) => [...thin(r.map((q) => q[0])), ...thin(r.map((q) => q[1])).reverse()]);
  });
  const wet = `<path fill="#48aef2" fill-opacity=".3" d="${banks.map((o) => "M" + o.map((q) => pair(num(q[0]), num(q[1]))).join("L") + "Z").join("")}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${wet}${paths(0)}${paths(1)}</g></svg>`;
}
