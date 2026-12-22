// The sheet: where every pipe, wall and fixture is. One table of coordinates serves the live
// drawing, the still drawings and the drop. x runs from the garage (0) to the street (100), y is
// height with grade at 0, and one unit is 6 inches indoors. Phones use the same table squeezed
// into a tall, narrow house by TALL; pipe sizes stay natural in both.
import { trace } from "./engrave.mjs";

const TALL_X = [-12, -5, 0, 0, 1, 0.4, 11, 2, 12.1, 3, 13.3, 4.1, 14.7, 5.3, 16.4, 6.9, 18.3, 8.1, 20.6, 9.6, 21.4, 10, 21.7, 10.1, 22.2, 10.45, 23, 11.15, 23.5, 11.55, 26, 11.9, 26.35, 12.15, 26.8, 12.55, 27.3, 13, 27.6, 13.25, 28, 13.6, 29.4, 15.6, 37.6, 20, 38.6, 20.5, 39.4, 21.2, 43.4, 24, 47.4, 27, 49.4, 28, 50.6, 29, 56.5, 31.2, 60.6, 33, 63, 34.4, 66, 35.8, 67.1, 36.4, 72, 38.6, 77, 41, 78, 41.5, 79, 42, 82, 44, 83, 44.6, 84, 45.2, 88, 47.6, 94.6, 50.6, 96, 51.4, 100, 53.4, 112, 58];
const TALL_Y = [-14, -27, -9.6, -20, -8.1, -17.05, -7, -14.89, -5, -10.96, -4, -9, -3, -6.75, -2.5, -5.63, 0, 0, 1, 1.28, 3.6, 4.6, 4.3, 5.5, 6, 7.3, 12.5, 14.26, 13.6, 15.88, 15, 18.4, 22, 31, 22.6, 31.8, 23.5, 32.9, 25, 35, 28.2, 38.2, 30.7, 40.7, 41, 60, 54, 75, 60, 84];
const along = (t) => (v) => {
  let i = 0;
  while (i < t.length - 4 && v > t[i + 2]) i += 2;
  return t[i + 1] + ((v - t[i]) * (t[i + 3] - t[i + 1])) / (t[i + 2] - t[i]);
};

// Pipe radii. Supplies are drawn about three times life size and drains about twice, always in
// the right order of size.
export const R = { service: 0.32, main: 0.26, half: 0.18, tub: 0.42, branch: 0.47, sink: 0.24, vent: 0.34, stack: 0.62, sewer: 0.9, water: 1.6, city: 1.75 };

export function layout(tall) {
  const X = tall ? along(TALL_X) : (v) => v, Y = tall ? along(TALL_Y) : (v) => v;
  const P = (x, y, r) => (r === undefined ? [X(x), Y(y)] : [X(x), Y(y), r]);
  // The two city mains run across the street, so both are cut as circles. The tap leaves the water
  // main on its upper side; the lateral enters the sewer main high.
  const water = P(96, -6.7), mouth = P(87.55, -9.12), city = [mouth[0] + 1.66, mouth[1] - 0.52];
  // The drop's whole way, city main to city sewer.
  const route = trace(
    [
      water, P(94.3, -5, 0.6), P(83, -5, 0.8), P(82, -3, 0.5), P(79, -3, 0.5), P(78, -4, 0.7), P(63, -4, 0.8), P(63, 3.6, 0.55), P(23, 3.6, 0.6), P(23, 13.6, 0.6), P(14.7, 13.6, 0.55),
      P(14.7, 5.35, 0.45), P(13.3, 5.35, 0.7), P(13.3, 15, 0.6), P(22.2, 15, 0.55), P(22.2, 22.6, 0.5), P(26.8, 22.6, 0.5), P(26.8, 30.35, 0.24), P(27.3, 30.35, 0.24), P(27.3, 29.25, 0.34), P(28.9, 29.25, 0.42),
      P(28.95, 26.6, 0.3), P(29.2, 25.9, 0.3), P(29.2, 24.75, 0.4), P(28, 24.75, 0.42), P(28, 22.8, 0.66), P(29.4, 22.8, 0.66), P(29.4, 23.74, 0.42), P(39, 23.5), P(47, 23.2), P(50, 23.05, 0.5), P(50, 2.62, 1.5), P(60, 2.2),
      P(60.6, 2.15, 1), P(60.6, -7.65, 1.7), P(72, -8.1), P(77, -8.37), [mouth[0] + 0.85, mouth[1] - 0.06, 0.6], [mouth[0] + 1.35, mouth[1] - 1.05],
    ],
    0.4, 0.18,
  );
  // Distance along the route nearest to a table point, searching after `from`.
  const at = (x, y, from = 0) => {
    const [px, py] = P(x, y);
    let best = 1e9, s = 0;
    for (const q of route) {
      if (q[4] < from) continue;
      const d = Math.hypot(q[0] - px, q[1] - py);
      if (d < best - 1e-6) { best = d; s = q[4]; }
      if (best < 0.35 && d > best + 1.2) break;
    }
    return s;
  };
  const S = {};
  S.tap = route.find((q) => Math.hypot(q[0] - water[0], q[1] - water[1]) > R.water + 0.35)[4];
  S.kerb = at(84.6, -5, S.tap);
  S.meter = at(80.5, -3, S.tap);
  S.yard = at(70, -4, S.meter);
  S.footing = at(66.5, -4, S.yard);
  S.riser = at(63, -1, S.footing);
  S.shut = at(63, 1.4, S.riser);
  S.turn = at(63, 3.6, S.shut);
  S.prv = at(56.5, 3.6, S.turn);
  S.cross = at(50, 3.6, S.prv);
  S.trunk = at(30, 3.6, S.cross);
  S.up = at(23, 8, S.trunk);
  S.over = at(20.6, 13.6, S.up);
  S.cold = at(14.7, 12.4, S.over);
  S.dip = at(14.7, 5.9, S.cold);
  S.warm = at(13.3, 7.4, S.dip);
  S.hot = at(13.3, 12.4, S.warm);
  S.hall = at(22.2, 18, S.hot);
  S.wall = at(26.8, 24, S.hall);
  S.valve = at(27.05, 30.35, S.wall);
  S.spout = at(28.92, 28.85, S.valve);
  S.splash = at(28.95, 26.95, S.spout);
  S.drain = at(29.2, 25.6, S.splash);
  S.trap = at(28.7, 22.8, S.drain);
  S.arm = at(30.6, 23.7, S.trap);
  S.vent = at(39, 23.5, S.arm);
  S.stack = at(50, 21.5, S.vent);
  S.foot = at(51.8, 2.55, S.stack);
  S.out = at(60.6, 0, S.foot);
  S.lateral = at(62.6, -7.73, S.out);
  S.clean = at(72, -8.1, S.lateral);
  S.root = at(75, -8.26, S.clean);
  S.line = at(77, -8.37, S.root);
  S.city = route.find((q) => q[4] > S.line && Math.hypot(q[0] - city[0], q[1] - city[1]) < R.city - 0.08)[4];
  S.end = route.len;

  // The route between two distances, cut exactly.
  const point = (s) => {
    let lo = 0, hi = route.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (route[m][4] <= s) lo = m; else hi = m; }
    const a = route[lo], b = route[hi], t = Math.min(1, Math.max(0, (s - a[4]) / (b[4] - a[4] || 1)));
    return a.map((v, i) => v + (b[i] - v) * t);
  };
  const span = (a, b) => [point(a), ...route.filter((q) => q[4] > a + 0.01 && q[4] < b - 0.01), point(b)];
  // Drawn radius of the pipe around the drop; 0 where the water is free.
  const bands = [[S.tap, 0.2], [S.meter, R.service], [S.yard, R.main + 0.03], [S.cold, R.main], [S.dip, 0.2], [S.hot, 0], [S.wall, R.main], [S.spout, R.half], [S.drain, 0], [S.vent, R.tub], [at(47.95, 23.13, S.vent), R.branch], [S.out, R.stack], [S.city, R.sewer], [1e9, 0]];
  const radius = (s) => bands.find((b) => s < b[0])[1];
  // How far the water has settled to the floor of the pipe: all the way in the buried sewer.
  const low = (s) => Math.min(1, Math.max(0, (s - S.out) / 4));
  // 0 cold, 1 hot.
  const heat = (s) => {
    const up = Math.min(1, Math.max(0, (s - S.dip) / (S.hot - S.dip))), down = Math.min(1, Math.max(0, (s - S.splash) / (S.trap - S.splash)));
    return up * (1 - down);
  };
  const places = [[S.kerb, "street"], [S.footing, "yard"], [S.trunk + 6, "crawlspace"], [S.hot + 9, "heater"], [S.valve, "wall"], [S.drain, "tub"], [S.arm, "trap"], [S.stack, "drain"], [S.foot, "stack"], [S.out, "drain"], [1e9, "sewer"]];
  const place = (s) => places.find((p) => s < p[0])[1];
  return { tall, X, Y, P, route, S, water, city, at, point, span, radius, low, heat, place };
}
