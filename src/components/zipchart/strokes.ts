// The current: long, thin, even lines along the paths worked out by scripts/build-tide-current.mjs. A
// soft light travels along each one, in from the Bay while the tide rises, out while it falls; the lines
// fade as the tide slows and are gone at the turn. This file works out where they are; water.ts draws them.
import data from "../../assets/tide/current.json";
import type { Cam } from "./camera";

export type Box = [number, number, number, number];
/** The view: camera, chart size in CSS px, and the names and marks the lines keep clear of. */
export interface View { cam: Cam; W: number; H: number; boxes: Box[] }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// A path: its tier (4 the rivers and the Roads, 0 and 1 open water, 2 and 3 added as the view comes
// closer), its points, the same time apart, and its length, both in chart units.
const paths = data.lines.split(" ").map((s, id) => {
  const cut = s.indexOf(",", s.indexOf(",", 2) + 1), [tier, X, Y] = s.slice(0, cut).split(",").map(Number), n = (s.length - cut - 1) / 2 + 1;
  const xy = new Float32Array(n * 2), step = (i: number) => { const c = s.charCodeAt(cut + 1 + i); return (c === 126 ? 92 : c) - 80; };
  xy[0] = X / 5; xy[1] = Y / 5;
  for (let i = 2; i < n * 2; i++) xy[i] = xy[i - 2] + step(i - 2) / 5;
  let long = 0;
  for (let i = 2; i < n * 2; i += 2) long += Math.hypot(xy[i] - xy[i - 2], xy[i + 1] - xy[i - 1]);
  return { tier, last: n - 1, long, xy, seed: (id * 0.61803) % 1 };
});

/** Points along one piece of a line, and the most pieces in one drawing. */
export const POINTS = 9, MOST = paths.reduce((n, p) => n + Math.ceil(p.last / (POINTS - 1)), 0);
/** Two corners a point: x, y, how far off the middle, half the width there, strength. */
export const corners = new Float32Array(MOST * POINTS * 2 * 5);

// From one light to the next, in points of the paths, and half a line's width in CSS px.
const GAP = 46, HALF = 0.45;

/** Fills `corners` and returns the number of pieces. `flow` runs from -1 (falling fast) to 1, `drift` is how far the light has run, in points of the paths. */
export function strokes(v: View, flow: number, drift: number): number {
  const k = v.W / v.cam[2], ox = v.W / 2 - v.cam[0] * k, oy = v.H / 2 - v.cam[1] * k, strength = smooth(0.05, 0.4, Math.abs(flow));
  if (strength <= 0) return 0;
  const x = new Float32Array(POINTS), y = new Float32Array(POINTS);
  let count = 0, o = 0;
  for (const p of paths) {
    // A path too short to read as a line is left out until the view makes it longer.
    const show = strength * (p.tier < 2 || p.tier === 4 ? 1 : p.tier === 2 ? smooth(1.7, 2.4, k) : smooth(2.4, 3.2, k)) * smooth(24, 44, p.long * k);
    if (show <= 0) continue;
    const ends = Math.min(14, p.last * 0.3), [low, light] = p.tier === 4 ? [0.2, 0.55] : [0.13, 0.45];
    for (let from = 0; from < p.last; from += POINTS - 1) {
      let on = false;
      for (let q = 0; q < POINTS; q++) {
        const i = Math.min(p.last, from + q);
        x[q] = p.xy[i * 2] * k + ox; y[q] = p.xy[i * 2 + 1] * k + oy;
        if (x[q] > -9 && y[q] > -9 && x[q] < v.W + 9 && y[q] < v.H + 9) on = true;
      }
      if (!on) continue;
      for (let q = 0; q < POINTS; q++) {
        // The direction comes from the path, not the piece, so neighbouring pieces join.
        const i = Math.min(p.last, from + q), a = Math.max(0, i - 1) * 2, b = Math.min(p.last, i + 1) * 2, dx = p.xy[b] - p.xy[a], dy = p.xy[b + 1] - p.xy[a + 1], m = Math.hypot(dx, dy) || 1;
        let s = show * smooth(0, ends, i) * smooth(0, ends, p.last - i) * (low + light * (0.5 + 0.5 * Math.cos(2 * Math.PI * ((i - drift) / GAP + p.seed * 6))) ** 2);
        for (const c of v.boxes) { const d = Math.max(c[0] - x[q], x[q] - c[2], c[1] - y[q], y[q] - c[3]); if (d < 10) s *= smooth(2, 10, d); }
        for (const side of [HALF + 1, -HALF - 1]) { corners[o++] = x[q] - (dy / m) * side; corners[o++] = y[q] + (dx / m) * side; corners[o++] = side; corners[o++] = HALF; corners[o++] = s; }
      }
      count++;
    }
  }
  return count;
}
