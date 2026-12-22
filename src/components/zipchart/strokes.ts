// The current: fine strokes, thin at the tail and full at the head, that run along the paths worked
// out by scripts/build-tide-current.mjs. In from the Bay while the tide rises, out while it falls,
// shorter as it slows, gone at the turn. This file works out where they are; water.ts draws them.
import data from "../../assets/tide/current.json";
import type { Cam } from "./camera";

export type Box = [number, number, number, number];
/** The view: camera, chart size in CSS px, and the names and marks the strokes keep clear of. */
export interface View { cam: Cam; W: number; H: number; boxes: Box[] }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

// A path: its tier (4 the rivers and the Roads, 0 open water, 1 to 3 added as the view comes closer)
// and its points, the same time apart, in chart units.
const paths = data.lines.split(" ").map((s, id) => {
  const cut = s.indexOf(",", s.indexOf(",", 2) + 1), [tier, X, Y] = s.slice(0, cut).split(",").map(Number), n = (s.length - cut - 1) / 2 + 1;
  const xy = new Float32Array(n * 2), step = (i: number) => { const c = s.charCodeAt(cut + 1 + i); return (c === 126 ? 92 : c) - 80; };
  xy[0] = X / 5; xy[1] = Y / 5;
  for (let i = 2; i < n * 2; i++) xy[i] = xy[i - 2] + step(i - 2) / 5;
  return { tier, last: n - 1, xy, seed: (id * 0.61803) % 1, strokes: Math.max(1, Math.round(n / (tier === 4 ? 15 : 26))) * (tier === 4 ? 2 : 1) };
});

/** Points along one stroke, and the most strokes in one drawing. */
export const POINTS = 9, MOST = 700;
/** Two corners a point: x, y, how far off the middle, half the width there, strength. */
export const corners = new Float32Array(MOST * POINTS * 2 * 5);

/** Fills `corners` and returns the number of strokes. `flow` runs from -1 (falling fast) to 1, `drift` is how far they have run, in points of the paths. */
export function strokes(v: View, flow: number, drift: number): number {
  const k = v.W / v.cam[2], ox = v.W / 2 - v.cam[0] * k, oy = v.H / 2 - v.cam[1] * k, pow = Math.abs(flow), dir = flow < 0 ? -1 : 1;
  const strength = smooth(0.05, 0.4, pow), small = clamp(v.W / 640, 0.62, 1);
  if (strength <= 0) return 0;
  const long = (30 * pow ** 0.6 * small) / (3 * k), x = new Float32Array(POINTS), y = new Float32Array(POINTS);
  let count = 0, o = 0;
  for (const p of paths) {
    const show = p.tier % 4 === 0 ? 1 : smooth([0, 1.1, 1.7, 2.4][p.tier], [0, 1.6, 2.4, 3.2][p.tier], k);
    if (show <= 0) continue;
    for (let j = 0; j < p.strokes && count < MOST; j++) {
      // Every second river stroke waits until the view gives it room.
      const extra = p.tier === 4 && j % 2 ? smooth(0.55, 0.8, k) : 1;
      const raw = (drift + p.seed * p.last) / p.last + (j + 0.55 * hash(j * 5.7 + p.seed * 37)) / p.strokes, turn = Math.floor(raw), at = (raw - turn) * p.last;
      const h = hash(turn * 7.3 + j * 3.1 + p.seed * 91), ends = Math.min(6, p.last * 0.3);
      const alpha = strength * show * extra * (p.tier === 4 ? 0.75 + 0.25 * h : 0.35 + 0.4 * h) * smooth(0, ends, at) * smooth(0, ends, p.last - at);
      if (alpha < 0.04) continue;
      const len = Math.min(long * (0.7 + 0.6 * h) * (p.tier === 4 ? 0.85 : 1), p.last * 0.5);
      // A little to one side of the path, each its own way, so they never line up like a dashed route.
      const aside = (hash(turn * 3.7 + j * 9.1 + p.seed * 53) - 0.5) * (p.tier === 4 ? 9 : 14) * small;
      let on = false;
      for (let q = 0; q < POINTS; q++) {
        const u = clamp(at + dir * len * (q / (POINTS - 1) - 0.5), 0, p.last), i = Math.min(p.last - 1, Math.floor(u)), f = u - i;
        x[q] = (p.xy[i * 2] * (1 - f) + p.xy[i * 2 + 2] * f) * k + ox; y[q] = (p.xy[i * 2 + 1] * (1 - f) + p.xy[i * 2 + 3] * f) * k + oy;
        if (x[q] > -9 && y[q] > -9 && x[q] < v.W + 9 && y[q] < v.H + 9) on = true;
      }
      if (!on) continue;
      const wide = (p.tier === 4 ? 0.82 : 0.66) * (0.85 + 0.3 * h) * (1 + 0.3 * smooth(1, 2.6, k));
      for (let q = 0; q < POINTS; q++) {
        const a = Math.max(0, q - 1), b = Math.min(POINTS - 1, q + 1), dx = x[b] - x[a], dy = y[b] - y[a], m = Math.hypot(dx, dy) || 1, t = q / (POINTS - 1);
        const w = wide * (t > 0.9 ? 0.7 : 0.1 + t), r = w + 1;
        let s = alpha * (0.15 + 0.85 * t);
        for (const c of v.boxes) { const d = Math.max(c[0] - x[q], x[q] - c[2], c[1] - y[q], y[q] - c[3]); if (d < 10) s *= smooth(2, 10, d); }
        for (const side of [r, -r]) { corners[o++] = x[q] - (dy / m) * (side + aside * dir); corners[o++] = y[q] + (dx / m) * (side + aside * dir); corners[o++] = side; corners[o++] = w; corners[o++] = s; }
      }
      count++;
    }
  }
  return count;
}
