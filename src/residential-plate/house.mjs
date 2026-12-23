// The engraving: one flat section of the whole house, its street and the ground under both.
// Cut front to back (see engrave.mjs), so what is drawn first stands in front.
import { FLUID, INK, Plate, clamp, ellipse, lit, mix, noise, noise2, rank, rect, rnd, step, trace } from "./engrave.mjs";
import { R } from "./plan.mjs";

const { line, tone, copper, iron, water, glint, earth, warm, wood, china, leaf, far, brass } = INK;
const arc = (cx, cy, rx, ry, a, b, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n) * Math.PI; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });

export function draw(l) {
  const g = new Plate(), { X, Y, P, S, tall } = l;
  const box = (x0, y0, x1, y1) => rect(X(x0), Y(y0), X(x1), Y(y1));
  const pathOf = (pts, r = 0.4) => trace(pts.map(([x, y, q]) => [X(x), Y(y), q]), r, 0.2);
  const near = (tr, x, y) => { let b = 1e9, s = 0; for (const q of tr) { const d = Math.hypot(q[0] - X(x), q[1] - Y(y)); if (d < b) { b = d; s = q[4]; } } return s; };
  // Route pipe between two stations, with sockets on its corners.
  const run = (a, b, r, o = {}) => {
    const tr = l.span(a, b), { id, gain } = g;
    g.part("route");
    if (o.joints !== false) {
      let bend = null;
      for (let i = 1; i < tr.length - 1; i++) {
        const turn = Math.abs(tr[i][2] * tr[i + 1][3] - tr[i][3] * tr[i + 1][2]) > 0.02;
        if (turn && bend === null) bend = tr[i][4];
        const nextStraight = bend !== null && !turn && (i + 4 >= tr.length || Math.abs(tr[i][2] * tr[i + 3][3] - tr[i][3] * tr[i + 3][2]) < 0.005);
        if (nextStraight) {
          for (const s of [bend - r * 0.5, tr[i][4] + r * 0.6]) if (s > a + r && s < b - r) g.collar(tr, s, r * 1.1, r * 1.22, { ink: o.ink ?? copper, n: 5, gain: 0.95 });
          bend = null;
        }
      }
    }
    g.pipe(tr, r, { route: 0, n: o.n ?? 12, ink: o.ink ?? copper, dim: o.dim ?? 1, low: o.low, trail: o.trail, mask: o.mask });
    g.id = id;
    g.gain = gain;
    return tr;
  };
  // Pipe insulation, cut through: foam above and below, the pipe and its water left in sight.
  const lag = (a, b, r) => {
    const tr = l.span(a, b), R1 = r + 0.05, R2 = r * 1.95, { id } = g, at = (q, v, t) => [q[0] + q[2] * v, q[1] + q[3] * v, t];
    g.id = 1;
    for (const s of [-1, 1]) {
      g.put([at(tr[0], s * R1, 0.6), ...tr.map((q) => at(q, s * R2, 0.62)), at(tr.at(-1), s * R1, 0.6)], { ink: wood });
      for (let i = 0, k = 0; k < tr.length; i++) { const u = tr[0][4] + 0.05 + i * 0.075; while (k < tr.length && tr[k][4] < u) k++; if (!tr[k]) break; const q = l.point(u), w = rnd(i * 3 + s) * 0.3; g.put([at(q, s * mix(R1, R2, 0.08 + w * 0.5), 0.42), at(l.point(u + 0.05), s * mix(R1, R2, 0.5), 0.5), at(l.point(u + 0.01), s * mix(R1, R2, 0.95 - w), 0.36)], { ink: wood, d: 0.075 * 2 ** rank(i, 3) }); }
    }
    g.id = id;
    return () => g.maskTube(tr, R2, 0.05);
  };
  // A fitting that joins two sizes of the drop's pipe at distance s.
  const reducer = (s, Ra, Rb, len, ink = iron) => { const q = l.point(s), tx = q[3], ty = -q[2], { id } = g; g.part("route"); g.band([q[0] - tx * len / 2, q[1] - ty * len / 2], [q[0] + tx * len / 2, q[1] + ty * len / 2], (t) => mix(Ra, Rb, step(0.25, 0.75, t)) * 1.16, 0, { n: Math.round(len / 0.09), ink }); g.id = id; };
  const tube = (pts, r, o = {}) => { const tr = pathOf(pts, o.bend ?? r * 1.7); g.pipe(tr, r, { n: o.n ?? 10, ink: o.ink ?? copper, dim: o.dim ?? 0.82 }); return tr; };
  const nut = (cx, cy, r, len, up, o = {}) => (up ? g.band([cx, cy - len / 2], [cx, cy + len / 2], r, r, { n: 5, ink: brass, bulge: 0.05, ...o }) : g.band([cx - len / 2, cy], [cx + len / 2, cy], r, r, { n: 5, ink: brass, bulge: 0.05, ...o }));
  // Full-open valve: body, two hex ends, lever in line with the pipe.
  const valve = (cx, cy, r, up, lever = 1) => {
    const D = up ? [0, 1] : [1, 0], N = up ? [lever, 0] : [0, lever], q = (a, b) => [cx + D[0] * a + N[0] * b, cy + D[1] * a + N[1] * b];
    // Lever and stem.
    const h = [q(-r * 0.3, r * 2.15), q(r * 4.6, r * 2.3), q(r * 4.75, r * 2.65), q(r * 4.5, r * 2.8), q(-r * 0.3, r * 2.6)];
    g.loop(h, 0.75, { ink: warm });
    g.hatch(h, { ang: up ? 90 : 0, d: r * 0.12, ink: warm, max: 2, tone: () => 0.6 });
    g.mask(h, 0.05);
    g.band(q(0, r * 1.1), q(0, r * 2.2), r * 0.42, r * 0.36, { n: 5, ink: brass });
    nut(...q(-r * 1.75, 0), r * 1.42, r * 0.95, up);
    nut(...q(r * 1.75, 0), r * 1.42, r * 0.95, up);
    g.band(q(-r * 1.3, 0), q(r * 1.3, 0), (t) => r * (1.25 + 0.4 * Math.sin(t * Math.PI)), 0, { n: 12, ink: brass, bulge: 0.05 });
  };
  const slashes = (poly, { top, ink = water, d = 0.085, gain = 0.55, seed = 1, fade = 3, flag = FLUID, ragged = 0.2 }) =>
    g.hatch(poly, { ang: 0, d, ink, max: 4, flag, gap: 0.12, seed, wob: 0.02, freq: 0.8,
      tone: (x, y, i) => { const deep = clamp((top - y) / fade), n = noise(x * 0.55 + i * 11.3, seed); return n > 0.42 - deep * 0.35 ? 0 : gain * (1 - deep * 0.55) * (0.65 + 0.5 * rnd(i * 7 + Math.floor(x * 1.3))) - ragged * deep * rnd(i); } });

  // ───────── Garage: heater ─────────
  {
    const hx = X(14), hw = 1.85, hb = Y(4.3), ht = Y(12.5), hl = hx - hw, hr = hx + hw, cold = X(14.7), hot = X(13.3), oy = (v) => hb + ((v - 4.3) / 8.2) * (ht - hb);
    // Expansion tank under its tee, with a bracket.
    const ex = X(18.3), ey = Y(13.6), er = tall ? 0.62 : 0.8;
    g.part("expansion");
    g.band([ex, ey - 0.62], [ex, ey - 0.2], 0.2, 0.2, { n: 5, ink: brass });
    {
      // Strap round its waist, bolted through an arm to the house wall.
      const wy = ey - 0.6 - er * 1.35, wall = X(21.7), a = ex + er * 1.05;
      g.band([ex, wy - 0.13], [ex, wy + 0.13], er * 1.07, er * 1.07, { n: 4, ink: brass, bulge: 0.12 });
      g.part("strap");
      const arm = rect(a, wy - 0.1, wall - 0.12, wy + 0.1), plate2 = rect(wall - 0.12, wy - 0.42, wall, wy + 0.42);
      for (const p of [arm, plate2]) { g.loop(p, 0.7, { ink: brass }); g.hatch(p, { ang: 45, d: 0.07, max: 2, ink: brass, tone: () => 0.45, gap: 1 }); g.mask(p); }
      g.part("expansion");
    }
    g.band([ex, ey - 0.6 - er * 2.7], [ex, ey - 0.6], (t) => er * Math.sin(Math.acos(clamp(Math.abs(t * 2 - 1) * 1.18 - 0.18)) ) ** 0.7, 0, { n: 26, ink: china, bulge: 0.12, gain: 0.85, lip: false });
    g.part("route");
    g.collar(l.span(S.up, S.cold), l.at(18.3, 13.6, S.up), 0.85, R.main * 1.35, { ink: brass, n: 7 });
    const vs = l.point(l.at(20.6, 13.6, S.up));
    valve(vs[0], vs[1], R.main, false, 1);
    // Nipples and unions on top of the tank.
    g.part("heater");
    for (const x of [cold, hot]) { g.part("route"); nut(x, ht + 0.72, R.main * 1.45, 0.34, true); g.part("heater"); g.band([x, ht + 0.02], [x, ht + 0.3], R.main * 1.6, R.main * 1.3, { n: 4, ink: iron }); }
    run(S.up - 6.8, S.cold + 0.1, R.main);
    {
      const wraps = (tall ? [[4.6, 7.4], [10.5, 14.5]] : [[4.6, 7.2], [8.4, 11.2]]).map(([a, b]) => lag(S.hot + a, S.hot + b, R.main));
      run(S.hot - 0.1, S.hall, R.main, { trail: warm });
      for (const w of wraps) w();
    }
    // Relief valve and its open pipe.
    const rx = hl, ry = oy(11.6), dx = X(11);
    g.band([rx - 0.05, ry], [rx - 0.5, ry], 0.22, 0.26, { n: 6, ink: brass });
    g.band([rx - 0.36, ry + 0.2], [rx - 0.36, ry + 0.62], 0.2, 0.1, { n: 6, ink: brass });
    g.line([[rx - 0.36, ry + 0.62], [rx - 0.02, ry + 0.86], [rx + 0.12, ry + 0.8]], 0.9, { ink: warm });
    const rel = trace([[rx - 0.45, ry - 0.02], [Math.min(dx, rx - 1), ry - 0.12, 0.35], [Math.min(dx, rx - 1), Y(1.7)]], 0.35, 0.2);
    g.pipe(rel, 0.2, { n: 8, dim: 0.85 });
    // Insulated cable to the top of the heater.
    g.band([hx, ht + 0.02], [hx, ht + 0.2], 0.2, 0.16, { n: 3, ink: iron });
    g.part();
    g.put(trace([[hx, ht + 0.2], [hx + 0.02, ht + 1.7], [hx - 0.25, ht + 3.4], [hx - 0.1, Y(21.9)]], 1.2, 0.2).map((q) => [q[0], q[1], 0.75]), { ink: iron });
    g.part("heater");
    // Shell: jacket and insulation cut through, the tank wall inside them.
    const dome = (r, y, h, k) => arc(hx, y, r, h, k ? 1 : 0, k ? 0 : -1, 24);
    const inner = 1.32, tb = hb + 0.62, tt = ht - 0.72;
    const shellL = rect(hl, hb, hx - inner - 0.12, ht), shellR = rect(hx + inner + 0.12, hb, hr, ht);
    const topPoly = [[hx - inner - 0.12, ht], ...dome(inner + 0.12, tt, 0.52, true), [hx + inner + 0.12, ht]];
    const botPoly = [[hx - inner - 0.12, hb], [hx - inner - 0.12, tb], ...dome(inner + 0.12, tb, -0.34, true).map(([x, y]) => [x, y]), [hx + inner + 0.12, hb]];
    // Things inside, front first: dip tube (cold), hot outlet, two heating elements.
    const inside = [...dome(inner, tt, 0.46, true), ...arc(hx, tb, inner, 0.3, 0, -1, 24)];
    const dip = l.span(S.cold, S.dip + 0.2);
    g.part("route");
    g.cutPipe(dip, 0.24, 0.07, { ink: copper, route: 0 });
    g.part("heater");
    for (const [ey2, on] of [[oy(10), 1], [oy(6.9), 1]]) {
      const x0 = hx - inner, x1 = cold - 0.42, loop = [[x0, ey2 + 0.17], [x1 - 0.17, ey2 + 0.17], ...arc(x1 - 0.17, ey2, 0.17, 0.17, 0.5, -0.5, 10), [x0, ey2 - 0.17]];
      g.line(loop, 1, { ink: warm }); g.line(loop.map(([x, y]) => [x, y - 0.06]), 0.5, { ink: warm });
      g.mask(loop, 0.07);
      g.band([hl - 0.12, ey2], [x0 + 0.05, ey2], 0.24, 0.24, { n: 6, ink: brass });
    }
    const drainY = oy(5.05);
    g.band([hx - 0.2, drainY], [hx + 0.2, drainY], 0.17, 0.17, { n: 5, ink: brass });
    // Water: cold slashes low, warm ones high.
    const mid = oy(8.4);
    g.hatch(inside, { ang: 0, d: 0.075, max: 4, ink: water, flag: FLUID, gap: 0.16, wob: 0.03, freq: 1.2, tone: (x, y, i) => (noise(x * 1.1 + i * 7.7, 4) > 0.3 ? 0 : 0.62 * step(mid + 0.8, mid - 1.6, y) * (0.7 + 0.4 * rnd(i))) });
    g.hatch(inside, { ang: 0, d: 0.075, max: 4, ink: warm, flag: FLUID, gap: 0.16, wob: 0.05, freq: 1.2, seed: 9, tone: (x, y, i) => (noise(x * 1.1 + i * 5.1, 6) > 0.3 ? 0 : 0.58 * step(mid - 1, mid + 1.4, y) * (0.7 + 0.4 * rnd(i))) });
    g.line(dome(inner, tt, 0.46, true), 0.9, { ink: iron });
    g.line(dome(inner + 0.12, tt, 0.52, true), 0.6, { ink: iron });
    g.line(arc(hx, tb, inner, 0.3, 0, -1, 24), 0.8, { ink: iron });
    g.line(arc(hx, tb, inner + 0.12, 0.38, 0, -1, 24), 0.6, { ink: iron });
    for (const s of [-1, 1]) { g.line([[hx + s * inner, tb], [hx + s * inner, tt]], 0.8, { ink: iron }); g.line([[hx + s * (inner + 0.12), tb], [hx + s * (inner + 0.12), tt]], 0.6, { ink: iron }); }
    g.mask(inside, 0.12);
    // Insulation: loose loops, packed evenly; the jacket is the firm line outside.
    for (const poly of [shellL, shellR, topPoly, botPoly]) g.hatch(poly, { ang: 32, d: 0.075, max: 3, ink: wood, wob: 0.06, freq: 2.4, gap: 0.12, tone: () => 0.4 });
    g.loop(rect(hl, hb, hr, ht), 1, { ink: china });
    g.line([[hl - 0.07, hb], [hl - 0.07, ht + 0.06], [hr + 0.07, ht + 0.06], [hr + 0.07, hb]], 0.5, { ink: china });
    g.mask(rect(hl - 0.1, hb, hr + 0.1, ht + 0.08));
    // Pan, then the stand.
    const pan = rect(hl - 0.4, hb - 0.3, hr + 0.4, hb);
    g.loop(pan, 0.8, { ink: iron }); g.hatch(pan, { ang: 90, d: 0.09, max: 3, ink: iron, tone: (x) => 0.2 + 0.4 * lit((x - hx) / 2.6, 0) }); g.mask(pan);
    tube([[16.4, 4.15], [17.4, 4.1], [17.4, 1.4]], 0.17, { ink: iron, n: 6 });
    for (const x of [hl - 0.25, hx - 0.18, hr - 0.11]) g.board(x, Y(1), x + 0.36, hb - 0.55, { seed: 3 + x });
    g.board(hl - 0.45, hb - 0.62, hr + 0.45, hb - 0.3, { seed: 11 });
    g.board(hl - 0.25, Y(1) + 0.5, hr + 0.25, Y(1) + 0.8, { seed: 12 });
    // Steel post in front.
    g.part("post", 0.8);
    const bx = X(8.6);
    g.band([bx, Y(1)], [bx, Y(6)], 0.32, 0.32, { n: 60, ink: brass, bulge: 0.1, gain: 0.7 });
  }
  g.part("tub");

  // ───────── Bathroom: tub, valve, spout ─────────
  const rim = Y(28.2), floor2 = Y(25), tl = X(27.6), tr = X(37.6), wl = Y(26.95);
  {
    const wx = X(27.6), vy = l.point(S.valve)[1], sy = Y(29.25);
    // Handle, escutcheon.
    g.band([wx + 0.02, vy], [wx + 0.16, vy], 0.62, 0.55, { n: 6, ink: china });
    g.band([wx + 0.16, vy], [wx + 0.62, vy], 0.2, 0.24, { n: 7, ink: china });
    const lever = [[wx + 0.44, vy - 0.1], [wx + 0.72, vy + 0.9], [wx + 0.92, vy + 0.86], [wx + 0.68, vy - 0.14]];
    g.loop(lever, 0.9, { ink: china }); g.hatch(lever, { ang: 75, d: 0.05, max: 2, ink: china, tone: () => 0.6 }); g.mask(lever);
    // Spout: cast nose over the rim, open below.
    const tip = l.point(S.spout);
    const nose = [[wx + 0.02, sy + 0.3], [tip[0] - 0.05, sy + 0.32], [tip[0] + 0.22, sy + 0.18], [tip[0] + 0.3, sy - 0.12], [tip[0] + 0.27, tip[1] - 0.02], [tip[0] - 0.25, tip[1] - 0.02], [tip[0] - 0.32, sy - 0.26], [wx + 0.02, sy - 0.3]];
    g.loop(nose, 0.9, { ink: china });
    g.sweep(11, (t, u) => { const x = mix(wx + 0.03, tip[0] + 0.24 * Math.sqrt(1 - (t * 2 - 1) ** 2 * 0.6), u), a = 1 - t * 2, dip = u > 0.72 ? (u - 0.72) * -0.7 * (1 - t) : 0; return [x, sy + a * 0.28 + dip, 0.1 + 0.85 * Math.max(0, lit(0.15, a) - 0.3) ** 1.5]; }, { d: 0.05, ink: china, max: 2, steps: 14 });
    g.mask(nose, 0.05);
    // Shower riser and head.
    g.part("shower");
    const sh = trace([[X(27.3), vy + 0.25], [X(27.3), Y(38.4), 0.4], [wx + 0.75, Y(38.5), 0.5], [wx + 1.15, Y(38.05)]], 0.4, 0.2);
    g.band([wx + 1.05, Y(38.05) + 0.14], [wx + 1.42, Y(38.05) - 0.36], 0.16, 0.5, { n: 9, ink: china });
    g.pipe(sh, 0.15, { n: 7, dim: 0.75 });
    // Mixing valve body in the wall.
    g.part("route");
    g.band([X(27.05), vy - 0.42], [X(27.05), vy + 0.42], (t) => 0.42 + 0.12 * Math.sin(t * Math.PI), 0, { n: 14, ink: brass });
    // Shoe, overflow and the tub itself, cut through.
    g.part("tub");
    const end = tl + 0.18, rimT = 0.26, th = 0.17, dx = X(29.2), far2 = tr - 0.45, fy = Y(25.75);
    const innerL = Math.max(end + 0.72, dx - 0.95), basin = [];
    for (const p of trace([[innerL, rim - 0.02], [innerL + 0.12, fy + 0.05, 0.9], [dx, fy - 0.02], [far2 - 1.9, fy + 0.22, 1.5], [far2, rim - 0.02]], 0.9, 0.16)) basin.push([p[0], p[1], p[2], p[3]]);
    const outer = basin.map(([x, y, nx, ny]) => [x - nx * th, y - ny * th]);
    // Overflow plate and tube outside the basin, waste shoe below.
    const oy2 = Y(27.4);
    g.band([innerL + 0.02, oy2], [innerL + 0.14, oy2], 0.26, 0.24, { n: 5, ink: brass });
    // Water standing in the tub.
    const wet = basin.filter((p) => p[1] < wl).map((p) => [p[0], p[1]]);
    const pool = [[innerL, wl], ...wet, [far2, wl]].map(([x, y]) => [clamp(x, innerL, far2), y]);
    const wx0 = basin.find((p) => p[1] <= wl)[0], wx1 = [...basin].reverse().find((p) => p[1] <= wl)[0];
    pool[0] = [wx0, wl]; pool[pool.length - 1] = [wx1, wl];
    g.line(Array.from({ length: 60 }, (_, i) => [mix(wx0, wx1, i / 59), wl, 0.95]), 0.95, { ink: water, flag: FLUID });
    slashes(pool, { top: wl, d: 0.07, gain: 0.72, fade: 2.2, seed: 21 });
    // Rings on the surface, widest under the spout.
    for (let i = 1; i < 9; i++) for (const s of [-1, 1]) { const c = l.point(S.splash)[0], x = c + s * i * i * 0.085 - s * 0.03; if (x > wx0 + 0.1 && x < wx1 - 0.1) g.line([[x - 0.12 * i ** 0.6, wl + 0.05, 0], [x, wl + 0.09, 0.8], [x + 0.12 * i ** 0.6, wl + 0.05, 0]], 0.6, { ink: glint, flag: FLUID }); }
    // Inside of the far side of the tub, above the water: porcelain, lines around the form.
    const bowl = [[innerL, rim], ...basin.map((p) => [p[0], p[1]]), [far2, rim]];
    g.mask(pool, 0.03);
    g.hatch(bowl, { ang: 0, d: 0.075, max: 3, ink: china, gap: 0.24, wob: 0.03, freq: 0.3, seed: 5, tone: (x, y, i) => { const u = (x - innerL) / (far2 - innerL), glow = Math.exp(-(((u - 0.66) / 0.24) ** 2)); return clamp(0.12 + 0.72 * glow * step(wl - 0.3, rim, y) - 0.25 * rnd(i) * (1 - glow)); } });
    g.line([[innerL - 0.1, rim - 0.02], [far2 + 0.1, rim - 0.02]], 0.5, { ink: china });
    // Shell: even hatch between two firm lines; rolled rim at both ends.
    g.line(basin.map((p) => [p[0], p[1]]), 0.8, { ink: china }); g.line(outer, 0.7, { ink: china });
    const skin = [...basin.map((p) => [p[0], p[1]]), ...[...outer].reverse()];
    g.hatch(skin, { ang: 45, d: 0.06, max: 2, ink: china, tone: () => 0.4, gap: 1 });
    for (const [x, s] of [[innerL, -1], [far2, 1]]) { const e = s < 0 ? tl + 0.02 : tr; const roll = rect(Math.min(x, e), rim - 0.02, Math.max(x, e), rim + rimT - 0.02); g.loop(roll, 0.85, { ink: china }); g.hatch(roll, { ang: 45, d: 0.06, max: 2, ink: china, tone: () => 0.42 }); g.mask(roll, 0.03); }
    // Apron at the far end and feet.
    g.line([[tr - 0.02, rim], [tr - 0.02, floor2]], 0.8, { ink: china }); g.line([[tr - 0.18, rim], [tr - 0.18, floor2]], 0.4, { ink: china });
    // Waste: shoe, overflow tube, trap.
    const ofl = trace([[innerL - 0.02, oy2], [X(28), oy2, 0.22], [X(28), Y(24.75)]], 0.22, 0.12);
    g.band([dx, fy - 0.36], [dx, fy - 0.02], 0.36, 0.5, { n: 7, ink: brass });
    g.part("route");
    g.collar(l.span(S.drain, S.trap), l.at(28, 24.12, S.drain), 0.42, R.tub * 1.2, { ink: brass, n: 6 });
    g.collar(l.span(S.trap, S.vent), l.at(30.75, 23.71, S.trap), 0.42, R.tub * 1.2, { ink: brass, n: 6 });
    // The trap is cut open: standing water shows in the U.
    const cut0 = l.at(28, 24.0, S.drain), cut1 = l.at(30.7, 23.71, S.trap), bore = R.tub - 0.09, weir = l.point(S.arm)[1] - bore + 0.02;
    const U = l.span(cut0, cut1), water2 = [];
    const a = U.map((q) => [q[0] + q[2] * bore, q[1] + q[3] * bore]), b = U.map((q) => [q[0] - q[2] * bore, q[1] - q[3] * bore]);
    for (const p of [...a, ...b.reverse()]) water2.push([p[0], Math.min(p[1], weir)]);
    g.hatch(water2, { ang: 0, d: 0.055, max: 3, ink: water, gap: 0.07, tone: (x, y, i) => (noise(x * 2.2 + i * 9.1, 31) > 0.45 ? 0 : 0.75 - 0.25 * clamp((weir - y) / 0.9)) });
    for (const q of [[X(28), 1], [X(29.4), 1]]) g.line([[q[0] - bore, weir, 1], [q[0] + bore, weir, 1]], 1, { ink: water });
    g.cutPipe(U, R.tub, 0.09, { ink: iron, route: 0, bore: 0 });
    run(S.drain - 0.05, cut0, R.tub, { ink: iron, joints: false });
    g.part("tub");
    g.pipe(ofl, 0.24, { n: 8, ink: iron, dim: 0.85 });
    run(cut1, S.vent, R.tub, { ink: iron, joints: false });
    g.mask(bowl, 0.02);
    g.mask([...outer.map((p) => [p[0], p[1]]), [far2, rim], [innerL, rim]], 0.03);
    const ap = rect(tl, floor2, tr, rim);
    // Under the tub: bare, with two blocks.
    for (const x of [mix(tl, tr, 0.42), mix(tl, tr, 0.8)]) g.board(x, floor2, x + 0.7, fy + 0.02, { seed: 41 });
    g.mask(ap, 0);
  }

  // ───────── Sink and toilet ─────────
  {
    g.part("sink");
    const cx = X(41.3), cl = X(39.4) + 0.1, cr = X(42.9), top = Y(30.7), fl = floor2;
    // Faucet.
    g.band([cx, top], [cx, top + 0.24], 0.32, 0.2, { n: 5, ink: china });
    const f = trace([[cx, top + 0.2], [cx, top + 0.95, 0.3], [cx + 0.62, top + 1.0, 0.25], [cx + 0.68, top + 0.62]], 0.3, 0.1);
    g.pipe(f, 0.11, { n: 6, ink: china });
    for (const s of [-0.55, 0.55]) g.band([cx + s, top], [cx + s, top + 0.42], 0.13, 0.2, { n: 7, ink: china });
    // Counter, bowl in section.
    const bowl = arc(cx, top - 0.05, 1.12, 0.78, 0, -1, 26);
    g.sweep(9, (t, u) => { const q = Math.sqrt(1 - t * t * 0.96), x = cx + (u * 2 - 1) * 1.08 * q; return [x, top - 0.08 - t * 0.7, 0.15 + 0.75 * Math.exp(-(((u - 0.34) / 0.2) ** 2)) - (u > 0.72 ? 0.2 : 0)]; }, { d: 0.075, ink: china, max: 2, steps: 20 });
    g.line(bowl, 0.85, { ink: china }); g.line(arc(cx, top - 0.05, 1.24, 0.92, 0, -1, 26), 0.6, { ink: china });
    g.mask(arc(cx, top - 0.05, 1.24, 0.92, 0, -1, 26), 0.04);
    for (const [x0, x1] of [[cl - 0.1, cx - 1.2], [cx + 1.2, cr + 0.15]]) if (x1 > x0) g.cut(rect(x0, top - 0.32, x1, top), { ink: china, d: 0.07, tone: 0.4 });
    g.line([[cl - 0.1, top], [cr + 0.15, top]], 0.95, { ink: china });
    // Trap: one P, arm falling to the wall.
    const ty = (v) => top - (30.7 - v), t1 = trace([[cx, ty(29.75)], [cx, ty(27.75), 0.38], [cx - 0.76, ty(27.75), 0.38], [cx - 0.76, ty(28.5), 0.26], [X(39), Y(28.45)]], 0.38, 0.12);
    g.collar(t1, 0.95, 0.24, 0.33, { ink: brass, n: 4 }); g.collar(t1, t1.len - 1.15, 0.24, 0.33, { ink: brass, n: 4 });
    g.pipe(t1, 0.23, { n: 8, ink: iron });
    // Supplies, each with its own stop: hot left, cold right.
    const hx = X(40.9) + (tall ? -0.1 : 0), kx = X(41.7) + (tall ? 0.2 : 0.35), sy = Y(26.7);
    for (const [x, s] of [[hx, -1], [kx, 1]]) {
      g.loop(ellipse(x + s * 0.3, sy, 0.17, 0.11, 14), 0.7, { ink: brass }); g.mask(ellipse(x + s * 0.3, sy, 0.17, 0.11, 14));
      g.band([x, sy - 0.2], [x, sy + 0.2], 0.16, 0.13, { n: 6, ink: brass });
      const c = trace([[x, sy + 0.2], [x + s * 0.12, sy + 1.1], [cx + s * 0.5, top - 1.05, 0.5], [cx + s * 0.42, top - 0.3]], 0.5, 0.12);
      g.pipe(c, 0.075, { n: 3, ink: iron });
    }
    g.sinkX = [hx, kx];
    // Cabinet, doors off.
    g.loop(rect(cl, fl + 0.4, cr, top - 0.32), 0.75, { ink: wood }); g.loop(rect(cl + 0.14, fl + 0.54, cr - 0.14, top - 0.46), 0.45, { ink: wood });
    g.board(cl + 0.1, fl, cr - 0.1, fl + 0.4, { seed: 51 });
    g.cabinet = rect(cl + 0.14, fl + 0.54, cr - 0.14, top - 0.46);

    // Toilet, seen from the front.
    g.part("toilet");
    const tx = X(45.5), tw = 1.62, ty0 = floor2 + 2.45, ty1 = floor2 + 4.95;
    const lid = rect(tx - tw - 0.12, ty1 - 0.28, tx + tw + 0.12, ty1);
    const porcelain = (poly, cx2, w, d, o = {}) => g.hatch(poly, { ang: 0, d, max: 3, ink: china, gap: 0.13, seed: 61, tone: (x, y, i) => { const a = clamp((x - cx2) / w, -1, 1), I = lit(a * 0.95, o.ny ?? 0.1); return 0.05 + 0.92 * Math.max(0, (I - 0.42) / 0.58) ** 1.7 - (I < 0.62 ? 0.2 * rnd(i * 3) : 0); } });
    g.loop(lid, 0.9, { ink: china }); porcelain(lid, tx, tw, 0.075); g.mask(lid);
    // Seat and bowl: ellipses, then the foot.
    const seat = ellipse(tx, floor2 + 2.42, 1.22, 0.3), hole = ellipse(tx, floor2 + 2.44, 0.86, 0.17);
    g.loop(hole, 0.6, { ink: china }); g.mask(hole, 0.02);
    g.loop(seat, 0.95, { ink: china }); g.loop(ellipse(tx, floor2 + 2.32, 1.24, 0.31), 0.6, { ink: china });
    g.sweep(5, (t, u) => { const a = u * 2 * Math.PI, r = mix(0.9, 1.2, t); return [tx + r * Math.cos(a), floor2 + 2.43 + mix(0.19, 0.28, t) * Math.sin(a), 0.25 + 0.5 * lit(Math.cos(a) * 0.8, Math.sin(a) * 0.8)]; }, { d: 0.06, ink: china, max: 1, steps: 40 });
    g.mask(ellipse(tx, floor2 + 2.32, 1.26, 0.4), 0.02);
    const half = (t) => mix(1.18 * Math.sqrt(Math.max(0, 1 - (t / 0.9) ** 2.4)), mix(0.7, 0.86, step(0.6, 1, t)), step(0.42, 0.74, t)), foot = [];
    for (let i = 0; i <= 20; i++) foot.push([tx - half(i / 20), mix(floor2 + 2.2, floor2, i / 20)]);
    for (let i = 20; i >= 0; i--) foot.push([tx + half(i / 20), mix(floor2 + 2.2, floor2, i / 20)]);
    g.sweep(30, (t, u) => { const a = Math.sin((u * 2 - 1) * 1.5), w = half(t), I = lit(a * 0.95, t < 0.6 ? -0.25 * t : 0.05); const v = 0.04 + 0.95 * Math.max(0, (I - 0.4) / 0.6) ** 1.6 - (I < 0.6 ? 0.18 * rnd(Math.round(t * 30)) : 0); return [tx + a * w, mix(floor2 + 2.18, floor2 + 0.02, t) - 0.16 * Math.sqrt(1 - a * a) * (1 - t), v]; }, { d: 0.073, ink: china, max: 3, steps: 26 });
    g.line(foot.slice(0, 21), 0.8, { ink: china }); g.line(foot.slice(21), 0.5, { ink: china });
    g.mask(foot, 0.04);
    // Tank body.
    const tank = [[tx - tw, ty1 - 0.28], [tx - tw + 0.12, ty0], [tx + tw - 0.12, ty0], [tx + tw, ty1 - 0.28]];
    g.line([[tx - tw + 0.35, ty1 - 0.62], [tx - tw + 0.85, ty1 - 0.7]], 1, { ink: brass }); g.band([tx - tw + 0.2, ty1 - 0.62], [tx - tw + 0.38, ty1 - 0.62], 0.1, 0.1, { n: 3, ink: brass });
    g.loop(tank, 0.8, { ink: china }); porcelain(tank, tx, tw, 0.075); g.mask(tank);
    // Cold stop, left of centre.
    const kx2 = Math.min(X(44.5), tx - 1.05);
    g.loop(ellipse(kx2 - 0.28, Y(26.2), 0.15, 0.1, 14), 0.7, { ink: brass }); g.mask(ellipse(kx2 - 0.28, Y(26.2), 0.15, 0.1, 14));
    g.band([kx2, Y(26.2) - 0.16], [kx2, Y(26.2) + 0.2], 0.15, 0.12, { n: 6, ink: brass });
    g.pipe(trace([[kx2, Y(26.2) + 0.2], [kx2 - 0.05, Y(27)], [tx - tw + 0.5, ty0]], 0.4, 0.12), 0.07, { n: 3, ink: iron });
    g.stopX = kx2;
  }

  // ───────── Drains inside the house ─────────
  {
    g.part("route");
    const joint = (x, y, r = 1.2, len = 0.55, from = S.stack) => { const s = l.at(x, y, from), q = l.point(s), tx = q[3], ty = -q[2]; g.band([q[0] - tx * len / 2, q[1] - ty * len / 2], [q[0] + tx * len / 2, q[1] + ty * len / 2], l.radius(s) * r, l.radius(s) * r, { n: 6, ink: iron }); };
    const sx = X(50), grow = l.at(47.95, 23.13, S.vent), into = l.at(49.2, 23.09, S.vent), by = l.point(into)[1], rs = R.stack;
    // Sockets of the tee, above and below the branch, and the hub at its side.
    for (const [a, b] of [[by + 0.95, by + 1.4], [by - 1.75, by - 1.3]]) g.band([sx, b], [sx, a], rs * 1.2, rs * 1.2, { n: 5, ink: iron });
    g.band([sx - rs - 0.62, by + 0.02], [sx - rs - 0.24, by], rs * 1.18, rs * 1.18, { n: 5, ink: iron });
    // Its sweep: the lower side of the inlet curves down into the stack.
    {
      const x0 = sx - rs - 0.24, y0 = by - rs, x1 = sx - rs - 0.01, y1 = by - 1.3, curve = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [mix(mix(x0, x1, t), x1, t), mix(y0, mix(y0, y1, t), t)]; });
      const web = [[x1, by + rs], [x0, by + rs], ...curve];
      g.line(curve, 0.8, { ink: iron }); g.line([[x0, by + rs], [x1, by + rs]], 0.8, { ink: iron });
      g.sweep(6, (t, u) => { const y = mix(by + rs - 0.08, by - rs + 0.12, t); return [mix(x0, x1, u), y - 0.5 * t * u * u, 0.2 + 0.6 * lit(0, 1 - 2 * t)]; }, { d: 0.17, ink: iron, max: 1, steps: 8 });
      g.mask(web);
    }
    for (const [x, y] of [[50, 13.4], [50, 7.3], [52.6, 2.51], [57.6, 2.3], [63.6, -7.78]]) joint(x, y);
    joint(39, 23.5, 1.18, 0.4, S.arm);
    // Which lines fade first beside the words follows from this count, and the walls were tuned with it.
    g.seed += 4;
    reducer(grow, R.branch, rs, 0.5);
    reducer(l.at(60.6, -0.05, S.foot), rs, R.sewer, 0.85);
    // Hangers under the joists.
    g.part();
    for (const x of [54.2, 59.3]) { const q = l.point(l.at(x, 2.4, S.foot)); g.line([[X(x), Y(4.3)], [X(x), q[1] + rs]], 0.8, { ink: brass }); g.line([[X(x) + 0.12, Y(4.3)], [X(x) + 0.12, q[1] + rs]], 0.6, { ink: brass }); g.part("route"); g.band([X(x) - 0.06, q[1]], [X(x) + 0.18, q[1]], rs * 1.08, rs * 1.08, { n: 3, ink: brass }); g.part(); }
    // The stack: one pipe from the roof to the crawlspace. Only its part below the tee is on the
    // drop's way; above it is the vent.
    const roof = Y(52.2), flash = Y(54) - ((sx - X(44)) / (X(66) - X(44))) * (Y(54) - Y(41.5));
    g.loop(ellipse(sx, roof, rs, 0.15, 20), 0.8, { ink: iron });
    g.band([sx, flash + 0.25], [sx, flash + 1.3], rs * 1.75, rs * 1.12, { n: 9, ink: iron });
    for (const y of [27.4, 34, 40.5]) g.band([sx, Y(y) - 0.2], [sx, Y(y) + 0.2], rs * 1.2, rs * 1.2, { n: 5, ink: iron });
    const up = trace([[sx, roof], [sx, l.point(S.stack)[1]]], 0.5, 0.2), below = l.span(S.stack, S.out), tee = l.at(50, 22.3, S.vent);
    g.part("route");
    g.pipe([...up.slice(0, -1), ...below.map((q) => [q[0], q[1], q[2], q[3], q[4] - S.stack + up.len])], rs, { n: 14, ink: iron, route: (s) => { const v = s - up.len + S.stack; return v > tee ? v : -1; }, dim: (s) => mix(0.68, 1, step(up.len - 1.2, up.len + 0.6, s)) });
    run(S.vent, grow, R.branch, { ink: iron, joints: false });
    run(grow, into, rs, { ink: iron, joints: false, n: 14 });
    // Toilet bend into the branch, leaning with the flow.
    g.part("toilet");
    const bend = trace([P(45.5, 25), P(45.5, 24.05, 0.55), [X(47), l.point(l.at(47, 23.2, S.vent))[1] + 0.02]], 0.55, 0.12);
    g.collar(bend, 0.12, 0.24, 0.8, { ink: brass, n: 4 });
    g.pipe(bend, 0.5, { n: 12, ink: iron });
    // Sink drain and wet vent, joined to the branch with a sweep.
    g.part();
    const sinkDrain = trace([[X(39) + 0.75, l.point(S.vent + 0.75)[1]], [X(39), Y(24.2), 0.6], P(39, 28.45)], 0.6, 0.15);
    g.collar(sinkDrain, sinkDrain.len, 0.8, 0.46, { ink: brass, n: 7 });
    g.pipe(sinkDrain, 0.4, { n: 10, ink: iron });
    const vent = pathOf([[39, 28.45], [39, 43, 0.6], [50, 43.6]], 0.6);
    for (const y of [33, 38]) g.collar(vent, near(vent, 39, y), 0.3, R.vent * 1.3, { ink: iron, n: 3 });
    g.collar(vent, vent.len - 0.8, 0.4, R.vent * 1.3, { ink: iron, n: 3 });
    g.pipe(vent, R.vent, { n: 10, ink: iron, dim: 0.78 });
  }

  // ───────── Water pipes inside the house ─────────
  {
    // Tub risers: hot is on the route, cold runs behind it.
    const vy = l.point(S.valve)[1];
    reducer(S.wall, R.main, R.half, 0.5, copper);
    run(S.valve, S.spout - 0.4, R.half, { n: 8, joints: false, trail: warm });
    run(S.wall, S.valve, R.half, { n: 8, trail: warm });
    run(S.hall, S.wall, R.main, { trail: warm });
    const cy = Y(22.02);
    // Hot on to the sink; cold to tub, sink and toilet.
    const hy = Y(22.6), [hx, kx] = g.sinkX;
    g.pipe(trace([[X(26.8) + 0.3, hy], [hx, hy, 0.35], [hx, Y(26.6)]], 0.35, 0.2), R.half, { n: 8, dim: 0.8 });
    g.pipe(trace([[X(26.35), cy + 0.1], [X(26.35), vy, 0.2], [X(27.05), vy]], 0.2, 0.2), R.half, { n: 8, dim: 0.72 });
    g.pipe(trace([[kx, cy + 0.1], [kx, Y(26.6)]], 0.3, 0.2), R.half, { n: 8, dim: 0.72 });
    g.pipe(trace([[X(23), Y(13.9)], [X(23), cy, 0.4], [g.stopX, cy, 0.35], [g.stopX, Y(26.1)]], 0.4, 0.2), R.half + 0.02, { n: 8, dim: 0.72 });
    // Shut-off on the riser, reducing valve on the trunk, hangers along it.
    g.part("route");
    const v = l.point(S.shut);
    valve(v[0], v[1], R.main, true, -1);
    const [px, py] = l.point(S.prv);
    g.band([px, py + 0.2], [px, py + 1.35], (t) => (t < 0.18 ? 0.52 : mix(0.62, 0.2, step(0.15, 0.95, t))), 0, { n: 18, ink: brass, bulge: 0.12 });
    g.band([px, py + 1.35], [px, py + 1.62], 0.09, 0.09, { n: 4, ink: brass });
    nut(px - 0.72, py, 0.4, 0.3, false); nut(px + 0.72, py, 0.4, 0.3, false);
    g.band([px - 0.55, py], [px + 0.55, py], (t) => 0.38 + 0.12 * Math.sin(t * Math.PI), 0, { n: 12, ink: brass });
    g.part();
    for (const x of tall ? [26, 41] : [26.5, 31.8, 37.2, 42.6, 47.6, 53.2, 60.2]) { const q = l.point(l.at(x, 3.6, S.riser)); g.line([[q[0], Y(4.3)], [q[0], q[1] + R.main]], 0.7, { ink: brass }); g.band([q[0] - 0.09, q[1]], [q[0] + 0.09, q[1]], R.main * 1.16, R.main * 1.16, { n: 2, ink: brass }); }
    // Insulation between the hangers and on the riser; a sleeve where the line dips under the footing.
    const cosy = (tall ? [[44, 48], [27.5, 34.5]] : [[43.4, 46.6], [32.8, 36.2], [27.6, 30.8]]).map(([a, b]) => lag(l.at(b, 3.6, S.turn), l.at(a, 3.6, S.turn), R.main));
    cosy.push(lag(l.at(63, tall ? -2 : -0.1, S.footing), l.at(63, tall ? -0.4 : 0.68, S.footing), R.main));
    const slot = l.span(l.at(68.6, -4, S.meter), l.at(64.9, -4, S.meter));
    g.part("route");
    for (const s of [-1, 1]) { const y = slot[0][1] + s * R.main * 1.75, p = rect(slot.at(-1)[0], y - 0.09, slot[0][0], y + 0.09); g.loop(p, 0.8, { ink: iron }); g.hatch(p, { ang: 45, d: 0.07, max: 3, ink: iron, tone: () => 0.5, gap: 1 }); g.mask(p, 0.03); }
    g.part();
    run(S.footing - 1.2, S.over - 0.9, R.main);
    for (const w of cosy) w();
  }


  // Breaks in the yard and the road, where the drawing is shortened.
  for (const cx of tall ? [37.05, 49] : [70.4, 91]) {
    const a = 0.11, zig = (o) => [[cx + o + 0.1, 0.55], [cx + o - 0.02, -0.25], [cx + o + 0.3, -0.45], [cx + o - 0.26, -0.75], [cx + o + 0.02, -0.95], [cx + o - 0.1, -1.75]];
    g.line(zig(-a), 0.8); g.line(zig(a), 0.8);
    g.mask([...zig(-a), ...zig(a).reverse()], 0.06);
  }
  // ───────── Yard and street ─────────
  {
    // Meter in its box, stop on the street side.
    g.part("route");
    const [mx, my] = l.point(S.meter), x0 = X(78.8), x1 = X(82.2), wall = tall ? 0.2 : 0.3;
    g.band([mx, my + 0.42], [mx, my + 1.0], 0.52, 0.5, { n: 9, ink: brass });
    g.loop(ellipse(mx, my + 1.02, 0.5, 0.13, 20), 0.9, { ink: brass }); g.mask(ellipse(mx, my + 1.02, 0.5, 0.13, 20));
    g.band([mx - 0.62, my], [mx + 0.62, my], (t) => 0.34 + 0.34 * Math.sin(t * Math.PI) ** 0.7, 0, { n: 20, ink: brass });
    nut(mx - 0.82, my, 0.44, 0.34, false); nut(mx + 0.82, my, 0.44, 0.34, false);
    const vx = mx + (tall ? 1.05 : 1.35);
    g.band([vx, my + 0.3], [vx, my + 0.62], 0.14, 0.2, { n: 5, ink: brass });
    g.band([vx - 0.22, my], [vx + 0.22, my], 0.42, 0.42, { n: 6, ink: brass });
    g.part("box");
    for (const [a, b] of [[x0 - wall, x0], [x1, x1 + wall]]) g.cut(rect(a, Y(-4) - 0.1, b, -0.02), { d: 0.1, tone: 0.4 });
    const lid = rect(x0 - wall, -0.02, x1 + wall, 0.2); g.cut(lid, { ink: iron, d: 0.08, ang: 0, tone: 0.5 });
    // Corporation stop and the main itself: a ring of iron full of water.
    g.part("route");
    const [tx, ty, nx, ny] = l.point(S.tap), ux = ny, uy = -nx;
    g.band([tx - ux * 0.42, ty - uy * 0.42], [tx + ux * 0.4, ty + uy * 0.4], (t) => 0.4 + 0.1 * Math.sin(t * Math.PI), 0, { n: 9, ink: brass });
    const main = ([cx, cy], r, w, full, lineAt, pipe) => {
      const inside = ellipse(cx, cy, r - w, r - w, 48);
      const fill = full ? inside : inside.map(([x, y]) => [x, Math.min(y, lineAt)]);
      if (!full) { const hw = Math.sqrt((r - w) ** 2 - (lineAt - cy) ** 2); g.line(Array.from({ length: 14 }, (_, i) => [cx + mix(-hw, hw, i / 13), lineAt, 1]), 1, { ink: water, flag: FLUID }); }
      g.hatch(fill, { ang: 0, d: 0.07, max: 4, ink: water, gap: 0.1, wob: 0.03, freq: 1.6, seed: 71, tone: (x, y, i) => (noise(x * 1.3 + i * 8.3, 72) > 0.4 ? 0 : 0.5 + 0.4 * lit((x - cx) / r, (y - cy) / r)) });
      // Finer lines that only show close up, so the pipe keeps its weight as the view comes down.
      g.hatch(fill, { ang: 0, d: 0.035, max: 0, ink: water, gap: 0.08, wob: 0.03, freq: 1.6, seed: 75, tone: (x, y, i) => (noise(x * 2.1 + i * 6.1, 76) > 0.15 ? 0 : 0.42) });
      // The wall is open where another pipe comes through it.
      const [ox, oy, on, om, half] = pipe;
      g.clip = (x, y) => Math.abs((x - ox) * on + (y - oy) * om) < half && (x - cx) * (ox - cx) + (y - cy) * (oy - cy) > 0;
      g.loop(inside, 0.8, { ink: iron }); g.loop(ellipse(cx, cy, r, r, 72), 1, { ink: iron });
      const ring = [...ellipse(cx, cy, r, r, 56), ...ellipse(cx, cy, r, r, 56).slice(0, 1), ...[...inside, inside[0]].reverse()];
      g.hatch(ring, { ang: 45, d: 0.0375, max: 4, ink: iron, tone: () => 0.45, gap: 1 });
      g.clip = null;
      g.mask(ellipse(cx, cy, r, r, 40), 0.03);
    };
    const tap = l.point(S.tap - 0.3), end = l.point(S.city - 0.4);
    g.part("main");
    main(l.water, R.water, 0.22, true, 0, [tap[0], tap[1], tap[2], tap[3], 0.2]);
    // City sewer: further down, part full; the lateral comes in high and its mouth is open.
    g.part("city");
    main(l.city, R.city, 0.22, false, l.city[1] - 0.45, [end[0], end[1], end[2], end[3], R.sewer - 0.13]);
    g.part();
    run(S.tap, S.meter, R.service, { n: 14 });
    run(S.meter, S.footing - 1.2, R.main);
    // The buried sewer: cut open between the house cleanout and the property line, where the
    // camera and the roots are.
    const a = l.at(64.6, -7.82, S.lateral), b = S.city + 0.25, jr = l.point(S.root), bore = R.sewer - 0.13;
    // Camera on its cable, looking downstream: a steel head with a lit glass front, held in the
    // upper half of the pipe so the water runs past under it.
    {
      g.part("camera");
      const cam = l.point(S.root - (tall ? 1.05 : 1.75)), ux = cam[3], uy = -cam[2], up = bore * 0.5, q = (a, v) => [cam[0] + ux * a - uy * (v + up), cam[1] + uy * a + ux * (v + up)];
      g.loop(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return q(0.66 + 0.06 * Math.cos(a), 0.2 * Math.sin(a)); }), 1, { ink: glint });
      for (let i = -3; i <= 3; i++) g.line([[...q(0.84, i * 0.05), 0.9], [...q(1.3 - Math.abs(i) * 0.05, i * 0.13), 0]], 0.6, { ink: glint, d: i % 2 ? 0.1 : 99 });
      g.band(q(0.44, 0), q(0.66, 0), 0.3, 0.27, { n: 5, ink: iron });
      g.band(q(-0.3, 0), q(0.44, 0), 0.26, 0.26, { n: 14, ink: brass });
      g.band(q(-0.62, 0), q(-0.3, 0), 0.1, 0.22, { n: 6, ink: iron });
      const cx = X(72) + (tall ? -0.42 : 0.08), cable = trace([[cx, 0.55], [cx, cam[1] + up + (tall ? 0.35 : 0.9), 0.5], q(-0.95, 0.02), q(-0.6, 0)], 0.5, 0.1);
      g.pipe(cable, 0.055, { n: 3, ink: brass, edge: 0.9 });
      g.part("roots");
    }
    // Roots through the joint, hanging in the bore.
    const [rx, ry] = jr;
    for (let i = 0; i < 26; i++) {
      const s0 = rnd(i + 300), pts = []; let x = rx - 0.1 + s0 * 0.24, y = ry + bore + 0.1, dx = (rnd(i + 330) - 0.5) * 0.5;
      const n = 5 + Math.floor(rnd(i + 360) * 7);
      for (let k = 0; k <= n; k++) { pts.push([x, y, 0.95 * (1 - k / n) + 0.12]); x += dx * 0.24 + 0.05; y -= 0.085 + 0.05 * rnd(i * 9 + k); dx += (rnd(i * 13 + k) - 0.46) * 0.55; }
      g.put(pts, { ink: leaf });
    }
    g.part("route");
    for (const s of [-1, 1]) g.band([rx - 0.3, ry + s * (bore + 0.07) - 0.004 * s], [rx + 0.3, ry + s * (bore + 0.07)], 0.17, 0.17, { n: 5, ink: iron });
    for (const x of [68.6, 81.8]) for (const s of [-1, 1]) { const q = l.point(l.at(x, x < 70 ? -7.97 : -8.7, S.lateral)); g.band([q[0] - 0.34, q[1] + s * (bore + 0.07) + 0.01], [q[0] + 0.34, q[1] + s * (bore + 0.07) - 0.01], 0.17, 0.17, { n: 5, ink: iron }); }
    // The whole pipe breaks off raggedly where the cut length begins.
    const br = l.point(a), rag = (v) => { const u = (v / R.sewer) * 3.1 + 7.3, f = u - Math.floor(u); return 0.3 * (Math.floor(u) % 2 ? f : 1 - f) + 0.09 * noise(v * 9, 78); };
    const past = (x, y) => (x - br[0]) * br[3] - (y - br[1]) * br[2] - rag((x - br[0]) * br[2] + (y - br[1]) * br[3]);
    g.put(Array.from({ length: 41 }, (_, i) => { const v = mix(-R.sewer, R.sewer, i / 40), e = rag(v); return [br[0] + br[3] * e + br[2] * v, br[1] - br[2] * e + br[3] * v, 0.95]; }), { ink: iron });
    g.clip = (x, y) => past(x, y) > -0.03;
    run(S.out, a + 0.6, R.sewer, { ink: iron, joints: false, n: 16, mask: false });
    g.clip = (x, y) => past(x, y) < 0.05;
    g.cutPipe(l.span(a - 0.4, b), R.sewer, 0.13, { ink: iron, route: 0, bore: 0.13, low: 1 });
    g.clip = null;
    g.maskTube(l.span(S.out, a), R.sewer);
    // Cleanouts: capped risers to the grass.
    for (const [x, y] of [[72, -8.1], [77, -8.37]]) {
      g.part(x === 72 ? "cleanout" : "cleanout2");
      const cx = X(x), cy = Y(y) + R.sewer;
      g.band([cx, 0.42], [cx, 0.66], 0.24, 0.24, { n: 3, ink: brass }); g.band([cx, 0.1], [cx, 0.42], 0.86, 0.82, { n: 5, ink: brass });
      g.band([cx, -0.35], [cx, 0.1], 0.88, 0.88, { n: 6, ink: iron });
      const tr2 = trace([[cx, 0], [cx, cy + 0.02]], 0.3, 0.2);
      if (x === 72) g.cutPipe(tr2, 0.72, 0.12, { ink: iron, bore: 0.12 }); else g.pipe(tr2, 0.72, { n: 12, ink: iron, dim: 0.75 });
    }
    g.part();
  }

  // ───────── Structure ─────────
  const stud = (a, b, y0, y1, seed) => { // interior wall, opened: two studs' edges, plates, bare cavity
    const x0 = X(a), x1 = X(b), t = Math.min(0.12, (x1 - x0) * 0.16);
    for (const [p, q] of [[x0, x0 + t], [x1 - t, x1]]) { g.hatch(rect(p, Y(y0), q, Y(y1)), { ang: 45, d: 0.12, max: 3, ink: line, tone: () => 0.4, gap: 2 }); g.line([[p, Y(y0)], [p, Y(y1)]], 0.6); g.line([[q, Y(y0)], [q, Y(y1)]], 0.45); }
    g.board(x0 + t, Y(y0), x1 - t, Y(y0) + 0.3, { seed }); g.board(x0 + t, Y(y1) - 0.3, x1 - t, Y(y1), { seed: seed + 1 });
    g.mask(box(a, y0, b, y1), 0.02);
  };
  const block = (a, b, y0, y1) => { // block wall in section: joints, cores
    const x0 = X(a), x1 = X(b), n = Math.max(3, Math.round((Y(y1) - Y(y0)) / 1.33));
    for (let i = 0; i < n; i++) {
      const p = mix(Y(y0), Y(y1), i / n), q = mix(Y(y0), Y(y1), (i + 1) / n), w = (x1 - x0) * 0.27;
      g.line([[x0, q - 0.03], [x1, q - 0.03]], 0.7);
      for (const [u, v] of [[x0, x0 + w], [x1 - w, x1]]) { const poly = rect(u, p + 0.05, v, q - 0.05); g.hatch(poly, { ang: 45, d: 0.1, max: 3, ink: line, tone: () => 0.46, gap: 1 }); g.loop(poly, 0.4); }
    }
    g.line([[x0, Y(y0)], [x0, Y(y1)]], 0.9); g.line([[x1, Y(y0)], [x1, Y(y1)]], 0.9);
    g.mask(box(a, y0, b, y1), 0.02);
  };
  const insul = (poly, seed, vertical, d = 0.13) => g.hatch(poly, { ang: vertical ? 0 : 90, d, max: 2, ink: wood, wob: 0.16, freq: 2.2, gap: 0.1, seed, tone: (x, y, i) => 0.34 + 0.2 * noise(i * 0.7, seed) });
  const outside = (a, b, y0, y1, seed, out) => { // outside wall: sheathing, insulation, plaster
    const x0 = X(a), x1 = X(b), w = x1 - x0, s = out < 0 ? [x0, x0 + w * 0.26, x1 - w * 0.14, x1] : [x0, x0 + w * 0.14, x1 - w * 0.26, x1];
    for (const [p, q] of [[s[0], s[1]], [s[2], s[3]]]) { g.hatch(rect(p, Y(y0), q, Y(y1)), { ang: 45, d: 0.1, max: 3, ink: line, tone: () => 0.46, gap: 2 }); }
    for (const x of s) g.line([[x, Y(y0)], [x, Y(y1)]], x === x0 || x === x1 ? 0.95 : 0.5);
    insul(rect(s[1] + 0.03, Y(y0), s[2] - 0.03, Y(y1)), seed, true);
    // Lap siding.
    const e = out < 0 ? x0 : x1, n = Math.round((Y(y1) - Y(y0)) / 0.9);
    for (let i = 0; i < n; i++) { const y = mix(Y(y0), Y(y1), i / n); g.line([[e, y + 0.85], [e + out * 0.16, y], [e, y]], 0.6); }
    g.mask(box(a, y0, b, y1), 0.02);
  };
  {
    block(21.4, 22.5, -2.5, 4.3); block(66, 67.1, -2.5, 4.3);
    for (const [a, b] of [[20.7, 23.2], [65.3, 67.8]]) g.cut(box(a, -3.3, b, -2.5), { d: 0.11, tone: 0.42 });
    // Garage slab on gravel.
    g.cut(box(-0.4, 0.15, 21.4, 1), { d: 0.12, tone: 0.42 });
    // Sill and rim on the block walls.
    for (const [a, b] of [[66, 67.1], [21.5, 22.5]]) { g.board(X(a), Y(4.3), X(b), Y(4.62), { seed: 86 + a, edge: 0.7 }); g.cut(rect(X(a), Y(4.62), X(b), Y(6)), { ink: wood, d: 0.12, tone: 0.4, edge: 0.7 }); }
    // First floor: boards, subfloor, joists end-on.
    const j0 = Y(4.3), j1 = Y(5.55), f1 = Y(6);
    g.board(X(22.5), Y(5.78), X(66), f1, { d: 0.07, seed: 81, tone: 0.42, edge: 0.8 });
    g.cut(box(22.5, 5.55, 66, 5.78), { ink: wood, d: 0.12, tone: 0.42, edge: 0.6 });
    const step1 = tall ? 2.1 : 2.42;
    for (let x = X(22.7); x < X(65.8); x += step1) {
      const jb = rect(x, j0, x + 0.36, j1);
      g.loop(jb, 0.8, { ink: wood });
      // End grain: rings about a pith below the board.
      g.sweep(9, (t, u) => { const r = 0.4 + t * 1.5, px = mix(x + 0.02, x + 0.34, u), dy = r * r - (px - x - 0.18) ** 2 * 9; const y = j0 - 0.35 + Math.sqrt(Math.max(0, dy)); return y > j0 && y < j1 ? [px, y, 0.42] : null; }, { d: 0.12, ink: wood, max: 2, steps: 8 });
      g.mask(jb, 0.03);
      if (rnd(Math.round(x)) > 0.1) insul(rect(x + 0.42, j0 + 0.42, x + step1 - 0.06, j1 - 0.04), 82 + x, true, 0.16);
    }
    g.line([[X(22.5), j0], [X(66), j0]], 0.35, { ink: wood });
    // Upstairs floor: joists run with the pipes, so one long joist stands behind them.
    g.board(X(22), Y(24.76), X(67), Y(25), { d: 0.07, seed: 83, tone: 0.42, edge: 0.85 });
    g.cut(box(22, 24.5, 67, 24.76), { ink: wood, d: 0.12, tone: 0.42, edge: 0.6 });
    g.cut(box(23.5, 21.62, 66, 21.84), { d: 0.1, tone: 0.4, edge: 0.6 });
    const joist = box(23.5, 21.84, 66, 24.5);
    g.hatch(joist, { ang: 0, d: 0.15, max: 2, ink: far, wob: 0.14, freq: 0.22, gap: 0.5, seed: 84, tone: (x, y, i) => (noise(x * 0.12 + i * 4.3, 85) > 0.15 ? 0 : 0.5) });
    g.mask(joist, 0);
    // Walls.
    outside(66, 67, 6, 41, 91, 1);
    outside(22, 23.1, 30, 41, 92, -1);
    stud(21.7, 23.5, 6, 21.62, 93);
    outside(0, 1, 1, 22, 94, -1);
    stud(26, 27.6, 25, 41, 95);
    stud(38.6, 39.4, 6, 21.62, 96); stud(38.6, 39.4, 25, 41, 97);
    stud(49.35, 50.65, 6, 21.62, 98); stud(49.35, 50.65, 25, 41, 99);
    // Ceilings: plaster upstairs, joists and blown insulation over it.
    g.cut(box(23.1, 41, 66, 41.24), { d: 0.1, tone: 0.42, edge: 0.7 });
    g.cut(box(1, 22, 21.7, 22.24), { d: 0.1, tone: 0.42, edge: 0.7 });
  }
  // Roof: shingles over boards over rafters.
  const slope = (x0, y0, x1, y1, seed) => {
    const A = P(x0, y0), B = P(x1, y1), len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, s = ux > 0 ? 1 : -1, nx = -uy * s, ny = ux * s;
    const q = (a, h) => [A[0] + ux * a + nx * h, A[1] + uy * a + ny * h];
    const n = Math.round(len / 0.95);
    for (let i = 0; i < n; i++) { const a = (i / n) * len, b = ((i + 1.15) / n) * len; const sh = [q(a, 0.02), q(a, 0.24), q(b, 0.08), q(b, 0.02)]; g.line([q(a, 0.02), q(a, 0.24), q(b, 0.07)], 0.85); g.hatch(sh, { ang: 45, d: 0.07, max: 1, ink: line, tone: () => 0.5 }); }
    g.mask([q(-0.1, 0), q(-0.1, 0.28), q(len, 0.28), q(len, 0)], 0.02);
    const deck = [q(0, -0.2), q(0, 0), q(len, 0), q(len, -0.2)];
    g.loop(deck, 0.5, { ink: wood }); g.hatch(deck, { ang: 45, d: 0.12, max: 3, ink: wood, tone: () => 0.4 }); g.mask(deck, 0.01);
    const raf = [q(0.2, -0.95), q(0, -0.2), q(len, -0.2), q(len - 0.2, -0.95)];
    g.loop(raf, 0.6, { ink: wood });
    g.sweep(7, (t, u) => { const a = u * len; return noise(a * 0.3 + t * 41, seed) > 0.1 ? null : [...q(a, mix(-0.3, -0.88, t) + 0.05 * noise(a * 0.4 + t * 9, seed)), 0.42]; }, { d: 0.1, ink: wood, max: 2, steps: Math.round(len / 0.5) });
    g.mask(raf, 0.01);
  };
  {
    const [rx, ry] = P(44, 54);
    // Ridge.
    g.line([[rx - 0.7, ry - 0.12], [rx, ry + 0.42], [rx + 0.7, ry - 0.12]], 1);
    g.board(rx - 0.16, ry - 1.5, rx + 0.16, ry - 0.1, { seed: 101 });
    slope(20.9, 40.85, 44, 54, 102); slope(67.1, 40.85, 44, 54, 103);
    slope(-0.9, 22.6, 22, 30, 104);
    // Gutters.
    for (const [x, s] of [[X(20.9), -1], [X(67.1), 1]]) { const y = Y(40.85) - 0.1; const gut = [[x, y], [x, y - 0.7], [x + s * 0.5, y - 0.75], [x + s * 0.72, y - 0.45], [x + s * 0.72, y]]; g.loop(gut, 0.8, { ink: iron }); g.hatch(gut, { ang: 0, d: 0.08, max: 1, ink: iron, tone: () => 0.45 }); g.mask(gut); }
    // Downspout on the street side.
    g.pipe(trace([[X(67.1) + 0.3, Y(40.85) - 0.8], [X(67.1) + 0.3, Y(39.6), 0.3], [X(67) + 0.42, Y(38.8), 0.3], [X(67) + 0.42, 0.7, 0.4], [X(67) + 1.2, 0.35]], 0.4, 0.3), 0.2, { n: 5, ink: iron, dim: 0.6 });
    // Attic: king post, struts, joists, loose insulation.
    g.board(rx - 0.2, Y(42.2), rx + 0.2, ry - 1.4, { seed: 105 });
    for (const s of [-1, 1]) { const A = [rx + s * 0.2, Y(43)], B = [rx + s * (X(55) - X(44)), Y(54) - (Y(54) - Y(41.5)) * 0.5 - 0.9]; const w = 0.17, L2 = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [-(B[1] - A[1]) / L2 * w, (B[0] - A[0]) / L2 * w]; const st = [[A[0] + n[0], A[1] + n[1]], [B[0] + n[0], B[1] + n[1]], [B[0] - n[0], B[1] - n[1]], [A[0] - n[0], A[1] - n[1]]]; g.loop(st, 0.5, { ink: wood }); g.hatch(st, { ang: (Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI, d: 0.09, max: 1, ink: wood, tone: () => 0.35 }); g.mask(st); }
    g.board(X(23), Y(41.24), X(66), Y(41.24) + 0.62, { seed: 106, tone: 0.4 });
    const fluff = [[X(24.4), Y(41.24) + 0.62]];
    for (let x = X(24.4); x <= X(64.6); x += 0.35) fluff.push([x, Y(41.24) + 1.25 + 0.16 * noise(x * 1.4, 107)]);
    fluff.push([X(64.6), Y(41.24) + 0.62]);
    g.hatch(fluff, { ang: 90, d: 0.2, max: 1, ink: wood, wob: 0.3, freq: 2.6, gap: 0.09, seed: 108, tone: () => 0.42 });
    g.mask(fluff, 0);
    // Shadowed underside of the roof: lines fall away from the rafters.
    const attic = [P(23.4, 41.5), P(44, 53), P(64.6, 41.5)];
    g.hatch(attic, { ang: 90, d: 0.32, max: 1, ink: far, gap: 0.4, rag: 0.5, seed: 109, tone: (x, y) => { const roof = Y(54) - Math.abs(x - rx) * ((Y(54) - Y(41.5)) / (X(66) - X(44))); return 0.95 - (roof - y) * (tall ? 0.11 : 0.18); } });
    g.mask(attic, 0);
    const lean = [P(1, 22.3), P(1, 23), P(21.6, 29), P(21.6, 22.3)];
    g.hatch(lean, { ang: 90, d: 0.32, max: 1, ink: far, gap: 0.4, rag: 0.45, seed: 110, tone: (x, y) => 0.8 - (Y(23) + ((x - X(1)) / (X(21.6) - X(1))) * (Y(29) - Y(23)) - y) * 0.28 });
    g.mask(lean, 0);
  }

  // ───────── Rooms ─────────
  const windowAt = (cx, y0, w, h, seed) => {
    g.part(`window${seed}`, 0.72);
    const x0 = cx - w / 2, x1 = cx + w / 2, y1 = y0 + h;
    // Curtains hang in front.
    for (const s of [-1, 1]) {
      const e = s < 0 ? x0 - 0.5 : x1 + 0.5, m = s < 0 ? x0 + w * 0.2 : x1 - w * 0.2;
      g.sweep(9, (t, u) => { const f = Math.sin(t * 9.4), x = mix(e, m, t * mix(1, 0.62, step(0.2, 0.9, u))) + 0.05 * noise(u * 4 + t * 7, seed); return [x, mix(y1 + 0.35, y0 - 1.4, u), 0.22 + 0.42 * Math.max(0, f)]; }, { d: 0.16, ink: line, max: 3, steps: 14 });
      g.mask([[e, y1 + 0.35], [m, y1 + 0.35], [mix(e, m, 0.62), y0 - 1.4], [e, y0 - 1.4]], 0.05);
    }
    g.band([x0 - 0.9, y1 + 0.45], [x1 + 0.9, y1 + 0.45], 0.07, 0.07, { n: 2, ink: brass });
    for (const r of [rect(cx - 0.05, y0, cx + 0.05, y1), rect(x0, (y0 + y1) / 2 - 0.09, x1, (y0 + y1) / 2 + 0.09)]) { g.loop(r, 0.6); g.mask(r, 0.02); }
    g.loop(rect(x0, y0, x1, y1), 0.7); g.loop(rect(x0 - 0.2, y0 - 0.2, x1 + 0.2, y1 + 0.2), 0.7);
    g.cut(rect(x0 - 0.4, y0 - 0.42, x1 + 0.4, y0 - 0.2), { d: 0.1, tone: 0.4 });
    // Glass: evening light in slanted groups.
    g.hatch(rect(x0, y0, x1, y1), { ang: 52, d: 0.13, max: 2, ink: tone, seed, gap: 0.3, tone: (x, y) => 0.5 * step(0.05, 0.4, noise((x - y * 0.78) * 0.9, seed)) });
    g.mask(rect(x0 - 0.2, y0 - 0.2, x1 + 0.2, y1 + 0.2), 0.02);
    g.part();
  };
  const legs = (x0, x1, y0, y1, w = 0.2) => { for (const x of [x0, x1 - w]) g.board(x, y0, x + w, y1, { seed: x, edge: 0.55, d: 0.08 }); };
  const room = (a, b, y0, y1, seed, reach = 0.5) => { // back wall: upright lines let down from the ceiling
    const x0 = X(a), x1 = X(b), p = Y(y0), q = Y(y1);
    g.line([[x0, p + 0.55], [x1, p + 0.55]], 0.42, { ink: tone }); g.line([[x0, p + 0.42], [x1, p + 0.42]], 0.3, { ink: tone });
    g.hatch(rect(x0, p + 0.55, x1, q), { ang: 90, d: 0.2, max: 2, ink: far, gap: 0.5, seed, rag: 0.42, tone: (x, y) => { const side = 0.55 * Math.exp(-(x - x0) / 1.6); return 0.95 - (q - y) / ((q - p) * (reach + side * 0.7)) + 0.12 * noise(x * 0.4, seed); } });
  };
  {
    const f1 = Y(6), c1 = Y(21.62), hgt = c1 - f1, k = tall ? 0.72 : 1;
    // Sitting room: armchair, lamp, window, picture.
    {
      const cx = X(29.6), w = 2.3 * k + 0.4;
      g.part("chair", 0.72);
      // Chair: seat, arms, back, with lines following the padding.
      for (const s of [-1, 1]) { const arm = [...arc(cx + s * w, f1 + 2.75, 0.5, 0.42, 0, 1, 12), [cx + s * w - 0.45, f1 + 0.5], [cx + s * w + 0.45, f1 + 0.5]]; g.loop(arm, 0.8, { ink: wood }); g.sweep(12, (t, u) => { const y = mix(f1 + 3.05, f1 + 0.55, t), a = u * 2 - 1; return [cx + s * w + a * 0.44, y + 0.1 * (1 - a * a), 0.1 + 0.7 * Math.max(0, lit(a, 0.2) - 0.4) ** 1.3]; }, { d: 0.2, ink: wood, max: 2, steps: 10 }); g.mask(arm); }
      const seat = rect(cx - w + 0.45, f1 + 1.0, cx + w - 0.45, f1 + 2.1); g.loop(seat, 0.7, { ink: wood }); g.sweep(6, (t, u) => [mix(cx - w + 0.5, cx + w - 0.5, u), mix(f1 + 2.06, f1 + 1.05, t) + 0.12 * Math.sin(u * Math.PI), 0.65 - 0.5 * t - 0.2 * u], { d: 0.17, ink: wood, max: 1, steps: 12 }); g.mask(seat);
      const back = [[cx - w + 0.3, f1 + 2.0], [cx - w + 0.2, f1 + 5.2], ...arc(cx, f1 + 5.2, w - 0.2, 0.95, 1, 0, 14), [cx + w - 0.3, f1 + 2.0]]; g.loop(back, 0.8, { ink: wood }); g.sweep(13, (t, u) => { const a = t * 2 - 1, top = f1 + 5.2 + 0.95 * Math.sqrt(1 - a * a * 0.98); return [cx + a * (w - 0.25), mix(top, f1 + 2.15, u), 0.08 + 0.75 * Math.max(0, lit(a * 0.8, 0.3 - u * 0.3) - 0.42) ** 1.2]; }, { d: 0.3, ink: wood, max: 1, steps: 10 }); g.mask(back);
      const base2 = rect(cx - w - 0.4, f1 + 0.28, cx + w + 0.4, f1 + 0.55); g.loop(base2, 0.6, { ink: wood }); g.mask(base2);
      // Lamp.
      const lx = X(35.4);
      g.part("lamp", 0.7);
      const shade = [[lx - 0.55, f1 + 9.2], [lx + 0.55, f1 + 9.2], [lx + 1.15, f1 + 7.5], [lx - 1.15, f1 + 7.5]]; g.loop(shade, 0.9, { ink: warm }); g.sweep(12, (t, u) => [lx + mix(-1.12, 1.12, t) * mix(0.48, 1, u), mix(f1 + 9.16, f1 + 7.54, u), 0.55 + 0.4 * lit(t * 2 - 1, 0)], { d: 0.18, ink: warm, max: 1, steps: 6 }); g.mask(shade);
      g.band([lx, f1 + 0.2], [lx, f1 + 7.5], 0.08, 0.08, { n: 30, ink: brass }); g.band([lx, f1], [lx, f1 + 0.24], 0.8, 0.3, { n: 4, ink: brass });
      windowAt(X(28.4), f1 + 6.6, 3.4 * k, Math.min(6.4, hgt - 9.4), 121);
      room(23.5, 38.6, 6, 21.62, 123);
      g.mask(box(23.5, 6, 38.6, 21.62), 0);
    }
    // Hall: front door between the walls, console, coats.
    {
      const dx = X(44.6), dw = 2.15 * k + 0.15, dh = Math.min(13.2, hgt - 2.6);
      g.part("door", 0.66);
      g.loop(rect(dx - dw, f1, dx + dw, f1 + dh), 0.9, { ink: wood }); g.loop(rect(dx - dw - 0.35, f1, dx + dw + 0.35, f1 + dh + 0.35), 0.7, { ink: wood });
      for (const s of [-1, 1]) for (const [a, b] of [[0.06, 0.3], [0.36, 0.64]]) { const pn = rect(Math.min(dx + s * 0.28, dx + s * (dw - 0.35)), f1 + dh * a, Math.max(dx + s * 0.28, dx + s * (dw - 0.35)), f1 + dh * b); g.loop(pn, 0.65, { ink: wood }); g.hatch(pn, { ang: 90, d: 0.11, max: 2, ink: wood, wob: 0.06, freq: 0.5, seed: 131 + a * 9 + s, gap: 0.4, tone: (x, y, i) => (noise(y * 0.4 + i * 3.3, 132) > 0.2 ? 0 : 0.4) }); g.mask(pn, 0.02); }
      const light = [[dx - dw + 0.35, f1 + dh * 0.7], ...arc(dx, f1 + dh * 0.8, dw - 0.35, dh * 0.13, 1, 0, 16), [dx + dw - 0.35, f1 + dh * 0.7]]; g.loop(light, 0.8, { ink: warm });
      for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; g.line([[dx, f1 + dh * 0.7], [dx + Math.cos(a) * (dw - 0.4), f1 + dh * 0.8 + Math.sin(a) * dh * 0.125]], 0.7, { ink: warm }); }
      g.hatch(light, { ang: 90, d: 0.14, max: 1, ink: warm, tone: () => 0.35 }); g.mask(light);
      g.hatch(rect(dx - dw, f1, dx + dw, f1 + dh), { ang: 90, d: 0.15, max: 2, ink: wood, wob: 0.08, freq: 0.3, seed: 133, gap: 0.5, tone: (x, y, i) => (noise(y * 0.25 + i * 5.1, 134) > 0 ? 0 : 0.3) });
      g.loop(ellipse(dx + dw - 0.28, f1 + dh * 0.48, 0.12, 0.12, 12), 1, { ink: brass });
      g.mask(rect(dx - dw - 0.35, f1, dx + dw + 0.35, f1 + dh + 0.35));
      g.board(dx - dw - 0.9, f1, dx + dw + 0.9, f1 + 0.12, { seed: 135 });
      g.part();
      room(39.4, 49.35, 6, 21.62, 136); g.mask(box(39.4, 6, 49.35, 21.62), 0);
    }
    // Dining room: table, chairs, pendant, window.
    {
      const cx = X(58.3), w = (X(66) - X(50.65)) * 0.27, tt = f1 + 4.9;
      g.part("table", 0.68);
      const bowl = [...arc(cx, tt + 0.7, 0.85, 0.62, 1, 2, 14)]; g.loop(bowl, 0.8, { ink: china }); g.sweep(5, (t, u) => [cx + (u * 2 - 1) * 0.82 * Math.sqrt(1 - t * t * 0.9), tt + 0.66 - t * 0.5, 0.65 - 0.5 * u], { d: 0.1, ink: china, max: 1, steps: 10 }); g.mask(bowl);
      for (let i = 0; i < 4; i++) { const e = ellipse(cx - 0.5 + i * 0.34, tt + 0.82 + (i % 2) * 0.14, 0.24, 0.22, 14); g.loop(e, 0.7, { ink: warm }); g.hatch(e, { ang: 30, d: 0.07, max: 0, ink: warm, tone: (x) => 0.6 - (x - cx + 0.5 - i * 0.34) * 1.4 }); g.mask(e); }
      g.board(cx - w - 0.3, tt - 0.32, cx + w + 0.3, tt, { seed: 141, edge: 0.8, tone: 0.45 }); legs(cx - w + 0.1, cx + w - 0.1, f1, tt - 0.32, 0.28);
      for (const s of [-1, 1]) { const x = cx + s * (w + 0.55); g.board(x - 0.95, f1 + 3, x + 0.95, f1 + 3.25, { seed: 142 }); legs(x - 0.85, x + 0.85, f1, f1 + 3, 0.2); const b = x + s * 0.78; g.board(b - 0.12, f1 + 3.2, b + 0.12, f1 + 7.3, { seed: 143 }); for (const h of [4.4, 5.3, 6.2]) g.line([[b - 0.5, f1 + h], [b + 0.5, f1 + h]], 0.5, { ink: wood }); }
      windowAt(X(62.6), f1 + 6.4, 3.3 * k, Math.min(6.4, hgt - 9.4), 144);
      room(50.65, 66, 6, 21.62, 146); g.mask(box(50.65, 6, 66, 21.62), 0);
    }
    const f2 = Y(25), c2 = Y(41), h2 = c2 - f2;
    // Bathroom: tiles to shoulder height, curtain, mirror, towel.
    {
      const tile = (a, b, h, seed) => { const x0 = X(a), x1 = X(b), n = Math.round((x1 - x0) / 0.72), m = Math.round(h / 0.72); g.line([[x0, f2 + h], [x1, f2 + h]], 0.7, { ink: tone }); g.line([[x0, f2 + h + 0.16], [x1, f2 + h + 0.16]], 0.45, { ink: tone }); for (let i = 1; i < n; i++) { const x = mix(x0, x1, i / n); let run2 = []; for (let y = f2; y <= f2 + h; y += 0.36) { if (noise(y * 0.5 + i * 3.7, seed) < 0.28) run2.push([x, y, 0.36]); else { g.put(run2, { ink: tone, d: 0.72 }); run2 = []; } } g.put(run2, { ink: tone, d: 0.72 }); } for (let j = 1; j < m; j++) { let run2 = []; const y = f2 + (j / m) * h; for (let x = x0; x <= x1; x += 0.36) { if (noise(x * 0.4 + j * 5.7, seed + 1) < 0.28) run2.push([x, y, 0.4]); else { g.put(run2, { ink: tone, d: 0.72 }); run2 = []; } } g.put(run2, { ink: tone, d: 0.72 }); } };
      // Shower curtain gathered at the far end, on its rail.
      g.part("curtain", 0.85);
      const cx = X(36.3), rail = f2 + Math.min(13.2, h2 - 2.2), lo = rim - 0.7;
      g.band([X(27.6), rail], [X(38.4), rail], 0.09, 0.09, { n: 2, ink: brass, lip: false });
      g.sweep(20, (t, u) => { const f = Math.sin(t * 25 + 0.4 * Math.sin(u * 5)), x = mix(cx - 1.6, X(38.3), t) + 0.12 * Math.sin(u * 3 + t * 8) * u; return [x, mix(rail - 0.05, lo, u), 0.12 + 0.62 * Math.max(0, f)]; }, { d: 0.17, ink: china, max: 2, steps: 22 });
      g.mask([[cx - 1.6, rail], [X(38.4), rail], [X(38.4), lo], [cx - 1.55, lo]], 0.05);
      g.part("mirror", 0.85);
      const mx = X(41.3), my = f2 + 9.4, mw = 1.15, mh = 1.9; g.loop(ellipse(mx, my, mw, mh, 40), 0.8, { ink: brass }); g.loop(ellipse(mx, my, mw + 0.2, mh + 0.2, 40), 0.7, { ink: brass }); g.hatch(ellipse(mx, my, mw, mh, 40), { ang: 60, d: 0.11, max: 2, ink: tone, gap: 0.3, tone: (x, y) => 0.55 * step(0, 0.5, noise((x - y * 0.6) * 0.9, 151)) }); g.mask(ellipse(mx, my, mw + 0.2, mh + 0.2, 40));
      windowAt(X(45.6), f2 + 8.2, 2.5 * k + 0.3, Math.min(4.6, h2 - 10.5), 152);
      // Cabinet interior stays dark: only a few shelf lines.
      g.part("sink");
      g.hatch(g.cabinet, { ang: 0, d: 0.2, max: 1, ink: far, tone: () => 0.35 }); g.mask(g.cabinet, 0.02);
      g.part();
      tile(27.6, 38.6, h2 * 0.8, 153); tile(39.4, 49.35, 5.6, 154);
      room(27.6, 38.6, 25 + (tall ? 11 : 13), 41, 155, 0.8); room(39.4, 49.35, 25, 41, 156, 0.4);
      g.mask(box(27.6, 25, 49.35, 41), 0);
    }
    // Linen closet.
    { g.part("linen", 0.72); const x0 = X(23.1), x1 = X(26); for (let i = 0; i < 5; i++) { const y = f2 + 1.6 + i * ((h2 - 4) / 5); g.board(x0, y, x1, y + 0.2, { seed: 161 + i }); for (let j = 0; j < 4; j++) { const e = rect(x0 + 0.2, y + 0.22 + j * 0.34, x1 - 0.25 - 0.2 * rnd(i * 7 + j), y + 0.52 + j * 0.34); if (rnd(i * 5 + j) > 0.25 || !j) { g.loop(e, 0.45, { ink: china }); g.hatch(e, { ang: 0, d: 0.09, max: 1, ink: china, tone: (x) => 0.45 * (1 - (x - x0) / (x1 - x0)) }); g.mask(e, 0.02); } } } g.part(); room(23.1, 26, 25, 41, 166, 0.5); g.mask(box(23.1, 25, 26, 41), 0); }
    // Bedroom: bed end-on, lamp, window.
    {
      const x0 = X(53.4), x1 = X(65.4), bh = f2 + 2.6;
      g.part("bed", 0.8);
      const pil = [[x1 - 2.6, bh], ...arc(x1 - 1.6, bh + 0.35, 1.0, 0.5, 1, 0, 14), [x1 - 0.55, bh]]; g.loop(pil, 0.8, { ink: china }); g.sweep(7, (t, u) => [x1 - 1.6 + (u * 2 - 1) * 0.98, bh + 0.3 + (1 - t) * 0.5 * Math.sin(u * Math.PI) - 0.05, 0.7 - 0.6 * t], { d: 0.08, ink: china, max: 1, steps: 10 }); g.mask(pil);
      g.board(x1 - 0.42, f2, x1 - 0.05, bh + 2.7, { seed: 171, edge: 0.8 }); g.board(x0, f2, x0 + 0.34, bh + 0.9, { seed: 172, edge: 0.8 });
      const q = [[x0 + 0.34, bh - 1.4], [x0 + 0.34, bh], [x1 - 2.4, bh + 0.35], [x1 - 0.42, bh], [x1 - 0.42, bh - 1.4]]; g.loop(q, 0.7, { ink: china }); g.sweep(13, (t, u) => { const y = mix(bh - 1.35, bh + 0.05 + 0.28 * Math.sin(u * 2.6), 1 - t); return [mix(x0 + 0.38, x1 - 0.46, u), y + 0.06 * noise(u * 14 + t * 3, 173), 0.12 + 0.6 * (1 - t) * (0.6 + 0.6 * noise(u * 6, 174)) + 0.1]; }, { d: 0.13, ink: china, max: 2, steps: 30 }); g.mask(q);
      legs(x0 + 0.4, x1 - 0.5, f2, bh - 1.4, 0.2);
      windowAt(X(58.6), f2 + 7, 3.6 * k, Math.min(5.6, h2 - 9.4), 175);
      room(50.65, 66, 25, 41, 177); g.mask(box(50.65, 25, 66, 41), 0);
    }
    // Garage: bicycle on the wall side, shelf with cans, rake.
    {
      const s0 = Y(1), wr = tall ? 0.95 : 1.75, ax = X(4) - (tall ? 0.45 : 0.4), bx = ax + wr * 2.35, wy = s0 + wr;
      const by = tall ? null : 1;
      g.part("bike", 0.85);
      if (by) {
        const S1 = [ax + wr * 0.75, wy + wr * 1.35], Hd = [bx - wr * 0.35, wy + wr * 1.42], C = [ax + wr * 1.0, wy - 0.1];
        for (const [a, b] of [[S1, Hd], [S1, C], [C, Hd], [C, [ax, wy]], [S1, [ax, wy]], [Hd, [bx, wy]]]) { g.pipe(trace([a, b], 0.1, 0.4), 0.09, { n: 3, ink: copper, dim: 0.9 }); }
        g.line([[S1[0] - 0.45, S1[1] + 0.42], [S1[0] + 0.5, S1[1] + 0.36]], 1); g.line([[S1[0], S1[1]], [S1[0] - 0.04, S1[1] + 0.36]], 0.8); g.line([Hd, [Hd[0] - 0.12, Hd[1] + 0.55], [Hd[0] + 0.4, Hd[1] + 0.62], [Hd[0] + 0.55, Hd[1] + 0.35]], 1); g.loop(ellipse(C[0], C[1], 0.38, 0.38, 20), 0.7);
        for (const x of [ax, bx]) { g.loop(ellipse(x, wy, wr, wr, 48), 0.95); g.loop(ellipse(x, wy, wr - 0.16, wr - 0.16, 48), 0.5); for (let i = 0; i < 22; i++) { const a = (i / 22) * 2 * Math.PI; g.line([[x + 0.12 * Math.cos(a + 1), wy + 0.12 * Math.sin(a + 1)], [x + (wr - 0.18) * Math.cos(a), wy + (wr - 0.18) * Math.sin(a)]], 0.32, { ink: tone, d: i % 2 ? 0.25 : 0.5 }); } g.mask(ellipse(x, wy, wr, wr, 40), 0.02); }
      }
      // Shelf.
      g.part("shelf", 0.75);
      const sx0 = X(1.4), sx1 = X(9.4), sy = Y(12.4);
      for (let i = 0; i < 5; i++) { const w = 0.5 + 0.12 * rnd(i + 180), x = mix(sx0 + 0.6, sx1 - 0.6, i / 4), h = 0.8 + 0.5 * rnd(i + 185); if (w * 2 * 5 > sx1 - sx0 && i % 2) continue; g.band([x, sy], [x, sy + h], w, w, { n: 9, ink: i % 2 ? brass : iron, gain: 0.7 }); }
      g.board(sx0, sy - 0.2, sx1, sy, { seed: 189 }); for (const x of [sx0 + 0.5, sx1 - 0.6]) g.line([[x, sy - 0.2], [x, sy - 1.1], [x + 0.6, sy - 0.2]], 0.6, { ink: iron });
      g.part();
      room(1, 21.7, 1, 22, 190, 0.42); g.mask(box(1, 1, 21.7, 22), 0);
    }
    // Crawlspace: bare air with a vent and piers; damp earth below.
    {
      for (const x of tall ? [44] : [35.4, 45.2, 56]) { const w = 0.7, px = X(x); for (let i = 0; i < 4; i++) { const p = mix(Y(0.2), Y(4.3), i / 4), q = mix(Y(0.2), Y(4.3), (i + 1) / 4); g.loop(rect(px - w, p + 0.03, px + w, q - 0.03), 0.4, { ink: tone }); } g.hatch(rect(px - w, Y(0.2), px + w, Y(4.3)), { ang: 90, d: 0.13, max: 2, ink: far, tone: (xx) => 0.7 - (xx - px) * 0.4 }); g.mask(rect(px - w, Y(0.2), px + w, Y(4.3))); }
      g.hatch(box(22.5, 0.2, 66, 4.3), { ang: 90, d: 0.26, max: 1, ink: far, gap: 0.3, rag: 0.6, seed: 191, tone: (x, y) => 0.85 - (Y(4.3) - y) * 0.42 });
      const bed = []; for (let x = X(22.5); x <= X(66); x += 0.4) bed.push([x, Y(0.25) + 0.12 * noise(x * 0.7, 192), 0.6 + 0.3 * noise(x, 193)]); g.put(bed, { ink: earth });
      g.mask(box(22.5, 0.2, 66, 4.3), 0);
    }
  }

  // ───────── Outside: tree, road, ground, sky ─────────
  const scale = tall ? 0.62 : 1, top = tall ? 12.4 : 12, wide = tall ? 3.5 : 5.3, high = tall ? 4.9 : 4.6;
  {
    const bx = X(74.6), mid = bx + (tall ? 0.35 : 0);
    g.part("tree");
    // Tree: a round crown built of leaf clumps, the nearest ones low in the middle, on a trunk that
    // forks into it. Each clump has a rim that holds its shape at a distance and leaves for close by.
    const clumps = [[0.05, -0.34, 0.4], [-0.44, -0.4, 0.34], [0.5, -0.42, 0.33], [-0.24, 0.1, 0.4], [0.3, 0.08, 0.41], [-0.7, -0.12, 0.31], [0.74, -0.14, 0.29], [-0.56, 0.32, 0.33], [0.6, 0.34, 0.32], [0.04, 0.46, 0.38], [-0.28, 0.68, 0.29], [0.33, 0.7, 0.28]];
    for (const [n, [u, v, k]] of clumps.entries()) {
      const cx = mid + u * wide, cy = top + v * high, rx = k * wide, ry = k * high * 0.86, bump = (a) => 1 + 0.07 * Math.sin(a * 5 + n * 1.7) + 0.05 * noise(a * 2.2 + n * 3.1, 207), rim = [];
      const light = (x, y) => lit((x - mid) / wide * 0.75 + ((x - cx) / rx) * 0.5, (y - top) / high * 0.75 + ((y - cy) / ry) * 0.5);
      for (let q = 0; q <= 40; q++) { const a = (q / 40) * Math.PI * 2, x = cx + Math.cos(a) * rx * bump(a), y = cy + Math.sin(a) * ry * bump(a); rim.push([x, y, noise(a * 3.4 + n * 5.3, 208) > 0.42 ? 0 : 0.16 + 0.8 * light(x, y) * step(-1.6, 0.25, Math.sin(a))]); }
      g.put(rim, { ink: leaf });
      for (let q = 0; q < 90; q++) {
        const a = rnd(q + n * 71) * 6.28, d = Math.sqrt(rnd(q * 3 + n * 57)) * 0.9, x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, I = light(x, y);
        if (I < 0.12 && q % 2) continue;
        const far = q % 9 === 0, r = far ? 0.42 : 0.2 * (0.7 + 0.6 * rnd(q));
        g.put(arc(x, y, r, r * 0.6, 0.08 + 0.2 * rnd(q + 5), 0.92, 6).map(([m, o]) => [m, o, 0.2 + 0.62 * I]), { ink: leaf, d: far ? 1.1 : q % 4 === 0 ? 0.6 : q % 2 ? 0.24 : 0.36 });
      }
      g.mask(Array.from({ length: 24 }, (_, q) => { const a = (q / 24) * Math.PI * 2; return [cx + Math.cos(a) * rx * bump(a), cy + Math.sin(a) * ry * bump(a)]; }), 0);
    }
    const tw = tall ? 0.5 : 0.72, fork = top - high * 1.02, limb = (x0, y0, x1, y1, w) => { const e = [[x0 - w, y0], [x1 - w * 0.55, y1], [x1 + w * 0.55, y1], [x0 + w, y0]]; g.line(e.slice(0, 2), 0.75, { ink: wood }); g.line(e.slice(2), 0.45, { ink: wood }); g.mask(e); };
    const trunk = [[bx - tw * 2, 0], [bx - tw * 1.2, 0.7], [bx - tw, 2.2], [bx - tw * 0.86, fork], [bx + tw * 0.86, fork], [bx + tw, 2.2], [bx + tw * 1.25, 0.7], [bx + tw * 2.2, 0]];
    g.hatch(trunk, { ang: 90, d: 0.085, max: 2, ink: wood, wob: 0.14, freq: 0.9, gap: 0.24, seed: 201, tone: (x, y, i) => (noise(y * 0.9 + i * 4.7, 202) > 0.25 ? 0 : 0.15 + 0.75 * Math.max(0, lit((x - bx) / tw * 0.8, 0) - 0.3)) });
    g.line(trunk.slice(0, 4), 0.8, { ink: wood }); g.line(trunk.slice(4), 0.5, { ink: wood }); g.mask(trunk);
    limb(bx - tw * 0.4, fork - 0.1, mid - wide * 0.52, top - high * 0.5, tw * 0.46); limb(bx + tw * 0.45, fork - 0.1, mid + wide * 0.52, top - high * 0.48, tw * 0.44); limb(bx, fork - 0.1, mid + 0.1, top - high * 0.4, tw * 0.5);
    // Its roots, down past the water line to the sewer joint.
    g.part("roots");
    const [jx, jy] = l.point(S.root), root = (pts, w) => { const t2 = trace(pts, 0.8, 0.25); for (const o of [-1, -0.2, 0.55]) g.put(t2.map((q) => { const e = w * (1 - (q[4] / t2.len) * 0.75) * 0.5; return [q[0] + q[2] * o * e + 0.06 * noise(q[4] * 1.3 + o, 203), q[1] + q[3] * o * e, 0.85 - 0.4 * (o + 1) * 0.5]; }), { ink: leaf, d: o === -1 ? 99 : 0.5 }); };
    root([[bx - 0.2, 0], [bx - 0.7 * scale, Y(-2.2)], [bx + 0.3 * scale, Y(-4.7)], [jx + 0.05, jy + R.sewer + 0.05]], 0.5 * scale);
    root([[bx + 0.3, 0], [bx + 1.0 * scale, Y(-1.8)], [bx + 0.5 * scale, Y(-5.4)], [jx + 0.12, jy + R.sewer + 0.1]], 0.34 * scale);
    root([[bx - 0.5, 0], [bx - 1.5 * scale, Y(-1.1)], [bx - 1.9 * scale, Y(-2.6)]], 0.4 * scale); root([[bx + 0.6, 0], [bx + 1.7 * scale, Y(-0.9)], [bx + 2.2 * scale, Y(-2.3)]], 0.36 * scale);
    root([[bx + 0.1, 0], [bx + 0.1, Y(-3)], [bx - 1.1 * scale, Y(-5.6)]], 0.3 * scale);

    // Kerb, road, lamp.
    g.part();
    g.cut(box(84, -1, 84.6, 1).map(([x, y], i) => (i === 2 || i === 3 ? [x, Math.min(y, 0.55)] : [x, y])), { d: 0.09, tone: 0.45 });
    const road = box(84.6, -0.55, 112, 0);
    g.line([[X(84.6), 0], [X(112), 0]], 0.95); g.hatch(road, { ang: 20, d: 0.13, max: 2, ink: tone, gap: 0.12, seed: 211, tone: (x, y, i) => (noise(x * 2.7 + i * 5.3, 212) > -0.1 ? 0 : 0.6) }); g.mask(road, 0.02);
    const lx = X(86.6) + 0.2, lh = tall ? 20 : 15.5;
    // Lamp post stands beyond the road edge.
    g.part("streetlamp");
    const head = [[lx - 0.45, lh], [lx + 0.45, lh], [lx + 0.68, lh + 1.5], [lx - 0.68, lh + 1.5]]; g.loop(head, 0.9, { ink: warm }); g.hatch(head, { ang: 90, d: 0.13, max: 1, ink: warm, tone: () => 0.65 }); g.line([[lx - 0.85, lh + 1.5], [lx, lh + 2.3], [lx + 0.85, lh + 1.5], [lx - 0.85, lh + 1.5]], 0.8, { ink: iron }); g.mask([[lx - 0.45, lh], [lx + 0.45, lh], [lx + 0.85, lh + 1.5], [lx, lh + 2.3], [lx - 0.85, lh + 1.5]]);
    g.band([lx, 0], [lx, 1.6], 0.36, 0.2, { n: 10, ink: iron }); g.band([lx, 1.6], [lx, lh], 0.14, 0.11, { n: 70, ink: iron, bulge: 0.05 });
    // Mailbox by the kerb.
    g.part("mailbox");
    const mx = X(83.1); g.band([mx - 0.75, 3.1], [mx + 0.55, 3.1], 0.42, 0.42, { n: 9, ink: iron }); g.board(mx - 0.14, 0, mx + 0.14, 2.7, { seed: 213 }); g.line([[mx + 0.3, 3.5], [mx + 0.3, 4.2], [mx + 0.62, 4.1], [mx + 0.62, 3.9], [mx + 0.3, 3.9]], 0.9, { ink: warm });
    // Shrub against the house.
    g.part("shrub");
    for (let i = 0; i < 90; i++) { const x = X(69.6) + (rnd(i + 400) - 0.5) * 3.2 * scale, h = 2.2 * Math.sqrt(Math.max(0, 1 - ((x - X(69.6)) / (1.75 * scale)) ** 2)) * rnd(i + 420); g.put(arc(x, h, 0.17, 0.13, 0, 0.9, 5).map(([a, b]) => [a, b, 0.25 + 0.6 * rnd(i + 440)]), { ink: leaf, d: i % 3 ? 0.35 : 0.8 }); }
    // Grass line: tufts leaning with the light.
    g.part();
    const lawn = (a, b, seed) => { let edge = []; for (let x = X(a); x <= X(b); x += 0.3) edge.push([x, 0.03 * noise(x, seed), 0.75 + 0.25 * noise(x * 0.8, seed)]); g.put(edge, { ink: leaf }); let i = 0; for (let x = X(a); x < X(b); x += 0.13) { const h = 0.18 + 0.4 * rnd(i + seed) ** 2, e = (rnd(i + seed + 40) - 0.35) * 0.3; g.put([[x, 0, 0.8], [x + e * 0.4, h * 0.6, 0.6], [x + e, h, 0]], { ink: leaf, d: 0.13 * 2 ** rank(i, 4) }); i++; } };
    lawn(67.1, 84, 221); lawn(-12, -0.5, 222);
  }
  // Soil: slanting strokes with flecks, then level wavy beds, bare around every pipe.
  {
    const wet = (a, b, r) => g.maskTube(l.span(a, b), r, 0.2);
    wet(S.tap, S.riser, R.service); wet(S.out, S.city, R.sewer);
    for (const [c, r] of [[l.water, R.water], [l.city, R.city]]) g.mask(ellipse(...c, r + 0.22, r + 0.22, 40));
    for (const x of [72, 77]) g.mask(rect(X(x) - 0.9, Y(-8), X(x) + 0.9, 0));
    g.mask(rect(X(78.8) - 0.4, Y(-4) - 0.2, X(82.2) + 0.4, 0));
    // Stones in the deep beds: rounded, lit from the upper left, bare below.
    for (let i = 0; i < 26; i++) {
      const x = mix(X(56), X(106), (i + rnd(i + 800)) / 26), y = l.point(S.clean)[1] - mix(1.7, 4.4, rnd(i + 830)) - (x > X(80) ? 1.4 : 0), w = mix(0.3, 0.85, rnd(i + 860) ** 1.6), h = w * mix(0.55, 0.75, rnd(i + 890)), e = ellipse(x, y, w, h, 22).map(([a, b], k) => [a, b + 0.07 * w * noise(k * 0.9, i + 900)]);
      if (e.some(([a, b]) => g.hidden(a, b))) continue;
      g.sweep(Math.round(h / 0.05), (t, u) => { const v = 1 - t * 2, a = u * 2 - 1, q = Math.sqrt(1 - v * v) * 0.94, I = lit(a * q, v * 0.9); return [x + a * q * w, y + v * h * 0.94 + 0.05 * w * (1 - a * a), 0.95 * Math.max(0, (I - 0.42) / 0.58) ** 1.3 - 0.12 * rnd(Math.round(t * 40) + i)]; }, { d: 0.1, ink: earth, max: 2, steps: 14 });
      g.line(e.slice(1, 14), 0.55, { ink: earth }); g.mask(e, 0.09);
    }
    // Pebbles.
    const lo = Y(-12.4);
    for (let i = 0; i < (tall ? 70 : 110); i++) { const x = mix(X(-8), X(108), rnd(i + 500)), y = mix(Y(-1.2), lo + 1, rnd(i + 620)), r = 0.14 + 0.26 * rnd(i + 740) ** 2, e = ellipse(x, y, r * 1.35, r, 14); if (e.some(([a, b]) => g.hidden(a, b))) continue; g.line(arc(x, y, r * 1.35, r, 0.1, 1.15, 10).map((p, k) => [...p, 0.75 - k * 0.05]), 0.6, { ink: earth, d: 0.45 }); g.line(arc(x, y, r * 0.95, r * 0.65, 0.35, 0.9, 6), 0.45, { ink: earth, d: 0.16 }); g.mask(e, 0.05); }
    const edgeY = (x) => -1.05 + 0.18 * noise(x * 0.5, 230), bed = (x) => Y(-9.2) + 0.7 * noise(x * 0.16, 231) - 2.2 * step(X(79), X(90), x);
    const sides = (x) => step(X(-11), X(-3), x) * step(X(110), X(101), x), at2 = (x, y, i) => sides(x) - 0.25 * rnd(i);
    const under = [[X(-11), -0.05], [X(110), -0.05], [X(110), Y(-14)], [X(-11), Y(-14)]];
    // Turf layer.
    g.hatch([[X(-11), -0.04], [X(110), -0.04], [X(110), -1.4], [X(-11), -1.4]], { ang: 74, d: 0.085, max: 4, ink: earth, gap: 0.2, seed: 232, wob: 0.03, freq: 1, tone: (x, y, i) => (y < edgeY(x) + 0.25 * rnd(i) ? 0 : (0.62 + 0.4 * (y / 1.2)) * at2(x, y, i)) });
    // Subsoil: diagonals, broken, with dark flecks left between them.
    g.hatch(under, { ang: 52, d: 0.105, max: 4, ink: earth, gap: 0.3, seed: 233, wob: 0.05, freq: 0.7, tone: (x, y, i) => { if (y > edgeY(x) - 0.2 * rnd(i * 3) - 0.1 || y < bed(x) + 0.3 * rnd(i)) return 0; if (noise2(x * 0.75, y * 0.9 + i * 0.37, 234) > 0.3 || noise(x * 1.9 + i * 7.1, 235) > 0.62) return 0; return (0.5 + 0.12 * noise2(x * 0.2, y * 0.3, 236)) * at2(x, y, i); } });
    // Clay below: level beds, thinning to nothing.
    g.hatch(under, { ang: 0, d: 0.13, max: 3, ink: earth, gap: 0.4, seed: 237, wob: 0.16, freq: 0.24, tone: (x, y, i) => { const b = bed(x); if (y > b - 0.1) return 0; const dn = (b - y) / (b - Y(-13.6)); if (noise(x * 0.35 + i * 9.7, 238) > 0.55 - dn * 0.7) return 0; return (0.58 * (1 - dn) + 0.08) * at2(x, y, i); } });
    const lineOf = []; for (let x = X(-8); x < X(107); x += 0.4) lineOf.push([x, bed(x), 0.55 * sides(x) * (noise(x * 0.8, 239) > 0.4 ? 0 : 1)]); g.put(lineOf, { ink: earth });
    // Gravel seam in the clay, and a lens of finer sand.
    for (let i = 0; i < 230; i++) { const x = mix(X(-6), X(106), rnd(i + 1000)), y = bed(x) - 1.55 + 0.35 * noise(x * 0.3, 245) + 0.34 * (rnd(i + 1300) - 0.5), r = 0.05 + 0.07 * rnd(i + 1600); if (!g.hidden(x, y)) g.line(arc(x, y, r * 1.5, r, 0, 1.1, 6), 0.7 * sides(x), { ink: earth, d: i % 3 ? 0.13 : 0.3 }); }
    // Finer strokes round the water main, for the close view.
    g.hatch(ellipse(l.water[0] - 0.4, l.water[1] + 0.3, 5.2, 4.2, 40), { ang: 52, d: 0.035, max: 1, ink: earth, gap: 0.2, seed: 246, wob: 0.05, freq: 0.7, tone: (x, y, i) => { const e = Math.hypot((x - l.water[0] + 0.4) / 5.2, (y - l.water[1] - 0.3) / 4.2); if (y > edgeY(x) - 0.3 || y < bed(x) + 0.2 || e > 1 - 0.3 * rnd(i) || noise2(x * 0.9, y * 1.1 + i * 0.2, 247) > 0.1) return 0; return 0.46 * step(1, 0.55, e); } });
    // Evening sky: long level strokes parting around cloud.
    g.mask([[X(-12), -1], [X(112), -1], [X(112), 0.1], [X(-12), 0.1]], 0);
    g.part();
    const sky = [[X(-12), 1], [X(112), 1], [X(112), Y(57)], [X(-12), Y(57)]];
    // Leave air around the house and tree so their edges read.
    g.mask([P(-1.6, 0), P(-1.6, 23), P(20, 30.4), P(20, 41.4), P(44, 55.4), P(68, 41.4), P(68, 0)], 0.5); g.mask(ellipse(X(74.6) + (tall ? 0.35 : 0), top, wide * 1.02, high * 1.02, 24), 0.1);
    g.hatch(sky, { ang: 0, d: tall ? 0.36 : 0.22, max: 3, ink: far, gap: 0.8, seed: 240, wob: 0.12, freq: 0.1, tone: (x, y, i) => { const h = y / Y(57), c = noise2(x * 0.075 + 3, y * 0.17, 241) + 0.45 * noise2(x * 0.21, y * 0.4, 242), away = Math.max(X(-1.6) - x, x - X(68)), clear = y > Y(41) || away > 0.4 + 3.4 * rnd(i * 7 + 1) ? 1 : 0, gust = step(-0.5, 0.15, noise(x * 0.24 + i * 9.1, 249)), v = clear * gust * step(0.08, 0.72, c + 0.7 * (rnd(i * 5 + 3) - 0.5) + 0.25 * noise(x * 0.5 + i * 3.7, 248)) * step(0.06, 0.3, h) * step(1, 0.72, h) * sides(x); return 0.56 * v; } });
  }
  return g;
}
