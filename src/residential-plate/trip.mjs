// The trip: which stretch of the route, which view of the sheet and which spot on the screen
// belong to each scroll position. "The drop" below is the front of the water. Everything is
// measured from the real text blocks, so it stays clear of the words at any width. `film` then measures the trip by how far the picture really
// moves, so it can be played at one calm speed whatever the hand on the wheel does.
import { clamp, mix } from "./engrave.mjs";

const ease = (t) => t * t * (3 - 2 * t);
// Monotone cubic through (x, y): smooth, never overshoots a key.
function curve(xs, ys) {
  const n = xs.length, m = new Array(n).fill(0), dl = [];
  for (let i = 0; i < n - 1; i++) dl.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i < n - 1; i++) {
    if (dl[i - 1] * dl[i] <= 0) continue;
    const a = xs[i + 1] - xs[i], b = xs[i] - xs[i - 1], w1 = 2 * a + b, w2 = a + 2 * b;
    m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i]);
  }
  return (x, i) => {
    const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h), u = 1 - t;
    return ys[i] * u * u * (1 + 2 * t) + m[i] * h * t * u * u + ys[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u;
  };
}

// All { top, bottom } are page px from the top of the sheet. blocks: actions (bottom of the first
// screen's buttons), fee, services (5, with side: -1 text on the left, 1 on the right), order.
export function plan(l, { w, h, lead, head, foot, blocks }) {
  const { S, P } = l, phone = l.tall, u = phone ? clamp(w / 390, 0.8, 1.7) : Math.min(w / 1440, h / 860), keys = [], windows = [];
  const { fee, services, order, actions } = blocks, [leaks, heater, tub, drains, sewer] = services;
  // Scroll position that puts page height `at` at fraction f of the visible screen.
  const hi = phone ? head : 0, lo = phone ? foot : h, edge = phone ? Math.min(0.45, 48 / Math.max(1, lo - hi)) : 0, A = (at, f) => at - mix(hi, lo, clamp(f, edge, 1 - edge));

  // A key is a scroll position, a place on the route, a scale and a spot for the drop:
  //   { x, f }      stands at that spot of the screen (fractions of it)
  //   { x, page }   rides with that height of the page
  //   { F, x, f | page }   the drawing is held so that sheet point F stands there
  const key = (y, s, z, spot) => {
    const last = keys.at(-1);
    keys.push({ y: last ? Math.max(y, last.y + 4) : y, s: last ? Math.max(s, last.s + 0.05) : s, z, spot });
  };
  // On the way the scale stays near one middle value: leaning in and out is what makes a trip restless.
  const calm = (z) => (phone ? 27 * (z / 27) ** 0.35 : 44 * (z / 44) ** 0.45);
  const box = phone ? [-1, -23.2, 53.6, 76] : [-1.2, -12.4, 98.6, 55.2];
  const fit = (x0, y0, x1, y1, ax, page) => {
    const z = Math.max(0.5, Math.min((x1 - x0) / (box[2] - box[0]), (y1 - y0) / (box[3] - box[1]))), bw = (box[2] - box[0]) * z, mid = (y0 + y1) / 2;
    return { z, spot: { F: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], x: (mix(x0, x1 - bw, ax) + bw / 2) / w, ...(page ? { page: mid } : { f: mid / h }) } };
  };
  const at = (s, dx = 0, dy = 0) => { const q = l.point(s); return [q[0] + dx, q[1] + dy]; };
  const L = phone ? (w - Math.max(26, w * 0.072)) / w : 0.752, G = 0.24;

  if (phone) {
    // Words fill a phone, so the pictures stand in the clear gaps above each service's heading, one
    // subject to a gap. Beside the words there is only the pipe with the drop in it.
    const wide = w > h, gap = (a, b) => ({ top: a, bottom: b, mid: (a + b) / 2, tall: b - a });
    const g = [gap(fee.bottom, leaks.top), gap(leaks.bottom, heater.top), gap(heater.bottom, tub.top), gap(tub.bottom, drains.top), gap(drains.bottom, sewer.top), gap(sewer.bottom, order.top)];
    const first = wide ? fit(w * 0.5, 4, w - 12, h - lead - 4, 0.6, true) : fit(8, actions + 14, w - 8, Math.max(h - lead - 4, actions + 174), 0.74, true);
    // The last picture reaches down beside the short first lines of the last heading.
    const house = { top: g[5].top + 6, bottom: order.free - 2 }, last = fit(6, house.top, w - 4, house.bottom, 1, true);
    const hero = wide ? (h - lead) / 2 : (actions + fee.top) / 2, strip = (f) => ({ x: L, f }), ride = (i) => ({ x: L, page: g[i].mid });
    const main = { F: [l.water[0] - 0.12, l.water[1] + 0.7], x: wide ? 0.74 : 0.5, page: hero }, zm = Math.min(72 * u, (fee.top - actions) / 4, (w * (wide ? 0.5 : 1)) / 3.75);
    const open = (top, bottom, y0, y1, keep = []) => windows.push({ top, bottom, y0, y1, keep });

    key(0, 0, first.z, first.spot);
    key(h * 0.05, 0.1, first.z, first.spot);
    key(A(hero, 0.45), S.tap * 0.35, zm, main);
    key(A(hero, 0.33), S.tap + 0.2, zm, main);
    open(wide ? -1e3 : actions, wide || fee.top - actions > 90 ? fee.top : actions, -1e4, A(hero, 0.1), ["main"]);
    // Meter.
    const m = { F: at(S.meter, 0.25, -0.75), x: 0.5, page: g[0].mid }, zg = (n, i = n) => Math.min(g[i].tall / 5, w / 7.6) * 1;
    key(A(hero, 0.2), S.tap + 2.6, calm(80) * u, { x: L, page: hero });
    key(mix(A(hero, 0.2), A(g[0].mid, 0.7), 0.5), S.kerb - 0.6, calm(56) * u, strip(0.45));
    key(A(g[0].mid, 0.7), S.meter - 3, zg(0), ride(0));
    key(A(g[0].mid, 0.56), S.meter - 1.2, zg(0), m);
    key(A(g[0].mid, 0.3), S.meter + 3.6, zg(0), m);
    open(g[0].top, g[0].bottom, -1e4, A(g[0].mid, 0.24), ["box", "main"]);
    // Between two pictures the drop keeps one even speed along the pipe.
    const even = (y0, s0, y1, s1, stops) => stops.forEach(([y, z, spot]) => key(y, mix(s0, s1, (y - y0) / (y1 - y0)), calm(z) * u, spot));
    // Riser and shut-off beside the prices, then the crawlspace trunk across the next gap.
    const a0 = A(g[0].mid, 0.3), a2 = A(g[1].mid, 0.4);
    even(a0, S.meter + 3.6, a2, S.cold + 0.6, [
      [A(g[0].mid, 0.14), 48, ride(0)], [mix(a0, A(g[1].mid, 0.9), 0.4), 50, strip(0.4)], [mix(a0, A(g[1].mid, 0.9), 0.7), 56, strip(0.52)],
      [A(g[1].mid, 0.88), 36, { x: L, page: g[1].mid - 0.16 * g[1].tall }], [A(g[1].mid, 0.7), 32, { x: 0.46, page: g[1].mid - 0.08 * g[1].tall }],
    ]);
    // Heater.
    const zh = Math.min(g[1].tall / 8, w / 10.8), tank = { F: [l.X(14) + 1.35, l.Y(12.5) - 1.7], x: 0.5, page: g[1].mid };
    key(a2, S.cold + 0.6, zh, tank);
    key(A(g[1].mid, 0.2), S.warm + 3, zh, tank);
    open(g[1].top, g[1].bottom, A(g[1].mid, 0.96), A(g[1].mid, 0.1), ["heater", "expansion", "strap"]);
    // Hot riser in the strip, then the bathroom.
    const b0 = A(g[1].mid, 0.2), b1 = A(g[2].mid, 0.52), zb = Math.min(w / 15.9, g[2].tall / 9.6), room = { F: [(l.X(26.4) + l.X(45.5) + 1.8) / 2, l.Y(25) + 1.75], x: 0.5, page: g[2].mid };
    even(b0, S.warm + 3, b1, S.wall + 0.4, [[A(g[1].mid, 0.06), 36, ride(1)], [mix(b0, b1, 0.5), 34, strip(0.45)], [A(g[2].mid, 0.88), 30, ride(2)]]);
    key(b1, S.wall + 0.4, zb, room);
    key(A(g[2].mid, 0.3), S.splash - 0.1, zb, room);
    key(A(g[2].mid, 0.17), S.drain - 0.2, zb, room);
    key(A(g[2].mid, 0.06), S.drain + 0.4, zb, ride(2));
    open(g[2].top, g[2].bottom, A(g[2].mid, 0.8), A(g[2].mid, 0.09), ["tub", "sink", "toilet"]);
    // Trap, then along the branch.
    const c0 = A(g[2].mid, 0.06), zt = Math.min(g[3].tall / 3.7, w / 7.6), trap = { F: at(S.trap, 1.25, 0.95), x: 0.5, page: g[3].mid };
    key(mix(c0, A(g[3].mid, 0.92), 0.5), S.drain + 0.8, calm(44) * u, strip(0.5));
    key(A(g[3].mid, 0.92), S.drain + 1.2, zt, ride(3));
    key(A(g[3].mid, 0.8), S.trap - 3.2, zt, trap);
    key(A(g[3].mid, 0.58), S.arm + 1.4, zt, trap);
    open(g[3].top, g[3].bottom, A(g[3].mid, 0.96), A(g[3].mid, 0.26), []);
    // The stack falls down the strip; the building drain and the drop under the footing follow.
    const d0 = A(g[3].mid, 0.58), d1 = A(g[4].mid, 0.2);
    even(d0, S.arm + 1.4, d1, S.root - 1.8, [
      [A(g[3].mid, 0.36), 40, { x: L - 0.06, page: g[3].mid }], [mix(d0, d1, 0.42), 28, strip(0.4)], [mix(d0, d1, 0.62), 25, strip(0.56)], [A(g[4].mid, 0.44), 34, ride(4)],
    ]);
    // Camera and roots.
    const zr = Math.min(g[4].tall / 4.6, w / 7.8), roots = { F: at(S.root, -0.45, 0.35), x: 0.52, page: g[4].mid };
    key(d1, S.root - 1.8, zr, roots);
    key(A(g[4].mid, 0.03), S.root + 1.6, zr, roots);
    open(g[4].top, g[4].bottom, A(g[4].mid, 0.44), A(g[4].mid, 0) + 40, ["camera", "roots", "cleanout"]);
    // The whole house, with the way of the water lit.
    const e1 = Math.max(A(g[5].mid, 0.58), house.bottom - foot + 36);
    key(mix(A(g[4].mid, 0.03), e1, 0.14), S.root + 2, calm(32) * u, strip(0.17));
    key(mix(A(g[4].mid, 0.03), e1, 0.45), S.line + 1.8, calm(30) * u, strip(0.5));
    key(e1, S.city - 2.4, last.z, last.spot);
    key(A(order.top, 0.06), S.end, last.z, last.spot);
    open(house.top, order.free + 40, A(g[5].mid, 0.8), 1e6, ["tub"]);
  } else {
    // Words on one side, the drop on the other; it crosses in the gaps, riding with them.
    const mid = (p, q) => (p.bottom + q.top) / 2, g1 = mid(leaks, heater), g2 = mid(heater, tub), g3 = mid(tub, drains), g4 = mid(drains, sewer);
    const first = fit(w * 0.362, 14 + (h - lead - 22) * 0.12, w - 4, h - lead - 4, 1), last = fit(order.right + 26, head + 18, w - 6, h - 26, 1);
    const side = (x, f) => ({ x, f }), cross = (at, x0, x1, ...stops) => stops.forEach(([s, z], i) => { const e = mix(0.68, 0.34, i / 2); key(A(at, e), s, calm(z) * u, side(mix(x0, x1, i / 2), e)); });
    const between = (y0, y1, stops) => stops.forEach(([t, s, z, spot]) => key(mix(y0, y1, t), s, (spot.F ? z : calm(z)) * u, spot));
    windows.push({ top: -1e4, bottom: 1e6, y0: -1e5, y1: 1e6, keep: ["main"] }, { top: -1e4, bottom: 1e6, y0: A(g1, 0.3), y1: A(g2, 0.58), keep: ["heater"] }, { top: -1e4, bottom: 1e6, y0: A(g2, 0.42), y1: A(g3, 0.6), keep: ["tub", "sink", "toilet"] });

    key(0, 0, first.z, first.spot);
    key(h * 0.05, 0.1, first.z, first.spot);
    // Down into the street, right up to the main, and off with the drop.
    const main = { F: [l.water[0] - 0.5, l.water[1] + 0.35], x: 0.755, f: 0.52 };
    key(h * 0.42, S.tap * 0.35, 88 * u, main);
    key(h * 0.56, S.tap, 84 * u, main);
    between(h * 0.56, A(g1, 0.68), [[0.13, S.tap + 4.4, 84, side(L, 0.5)], [0.3, S.meter - 0.6, 64, side(L, 0.46)], [0.46, S.yard - 1, 54, side(L, 0.5)], [0.63, S.riser - 0.6, 80, side(L, 0.54)], [0.8, S.shut + 3.4, 88, side(L, 0.46)]]);
    cross(g1, L, G, [S.prv + 9.4, 56], [S.cross + 18, 36], [S.trunk + 9.6, 37]);
    // Up to the heater and through it.
    between(A(g1, 0.34), A(g2, 0.68), [[0.2, S.over - 0.8, 48, side(G, 0.4)], [0.38, S.cold + 1.2, 64, side(G, 0.42)], [0.57, S.dip + 1.6, 66, side(G, 0.6)], [0.75, S.hot, 62, side(G, 0.5)]]);
    // The heater leaves by the left edge before the next heading rises there.
    key(A(g2, 0.68), S.hall - 3.2, calm(58) * u, side(0.245, 0.45));
    key(A(g2, 0.52), S.hall + 1, calm(54) * u, side(0.285, 0.42));
    key(A(g2, 0.27), S.wall - 2, calm(40) * u, side(0.66, 0.35));
    // The bathroom, held still while its prices are read: tub, sink and toilet together.
    const x0 = tub.right + 34, room = { F: [(l.X(26) + l.X(47.6)) / 2, l.Y(25) + 2.7], x: (x0 + w - 14) / 2 / w, f: 0.5 }, zb = Math.min((w - 14 - x0) / 21.9, 42 * u) / u;
    between(A(g2, 0.34), A(g3, 0.68), [[0.2, S.valve - 1.6, zb, room], [0.5, S.spout - 0.2, zb, room], [0.7, S.splash + 0.25, zb, room], [0.9, S.drain + 0.1, zb * 1.03, room]]);
    cross(g3, 0.6, G, [S.drain + 1.5, 74], [S.trap - 1.2, 108], [S.trap + 0.6, 112]);
    between(A(g3, 0.34), A(g4, 0.68), [[0.3, S.arm + 0.8, 92, side(G, 0.42)], [0.62, S.vent - 1, 50, side(G + 0.02, 0.5)]]);
    cross(g4, G + 0.04, L, [S.vent + 8, 42], [S.stack + 8, 32], [S.foot - 1, 34]);
    between(A(g4, 0.34), A(sewer.bottom, 0.3), [[0.24, S.out + 0.4, 44, side(L, 0.44)], [0.46, S.lateral + 3, 54, side(L, 0.6)], [0.64, S.clean + 0.4, 62, side(L, 0.65)], [0.84, S.root + 0.4, 66, side(L, 0.65)], [1, S.line + 3.4, 54, side(L, 0.64)]]);
    key(A(order.top, 0.46), S.end - 0.3, last.z, last.spot);
    key(A(order.top, 0.26), S.end, last.z, last.spot);
  }

  // The view follows a softened copy of the route, so the sheet glides through corners while the
  // drop itself keeps to the pipe. `lean` limits how far the drop may stray from its spot.
  const sig = phone ? 0.9 : 1.5, lean = phone ? 9 : 64, pull = (v) => (v * lean) / (lean + Math.abs(v)), ease2 = (v) => (v * 110) / (110 + Math.abs(v));
  const soft = (s) => { let a = 0, b = 0, t = 0; for (let i = -6; i <= 6; i++) { const q = l.point(clamp(s + i * sig * 0.4, 0, S.end)), g = Math.exp(-((i * 0.4) ** 2) / 2); a += q[0] * g; b += q[1] * g; t += g; } return [a / t, b / t]; };
  // Where key k puts the drop, now at q, with the page at y.
  const place = (k, q, m, z, y) => {
    const { F, x, f, page } = k.spot, top = page === undefined ? f * h : page - y;
    return F ? [x * w + (q[0] - F[0]) * k.z, top + (F[1] - q[1]) * k.z] : [x * w + pull((q[0] - m[0]) * z), top + pull((m[1] - q[1]) * z)];
  };
  const ys = keys.map((k) => k.y), sAt = curve(ys, keys.map((k) => k.s)), zAt = curve(ys, keys.map((k) => Math.log(k.z)));
  const spots = keys.map((k) => place(k, l.point(k.s), soft(k.s), k.z, k.y)), base = [0, 1].map((c) => curve(ys, spots.map((p) => p[c])));
  // v is the place in the trip; page is where the page really is. A picture that rides with the page
  // keeps to its gap between the words while the trip catches up.
  const pose = (y, page = y) => {
    const v = clamp(y, ys[0], ys.at(-1));
    let i = 0;
    while (i < ys.length - 2 && v > ys[i + 1]) i++;
    const t = ease(clamp((v - ys[i]) / (ys[i + 1] - ys[i]))), s = sAt(v, i), z = Math.exp(zAt(v, i)), q = l.point(s), m = soft(s), a = place(keys[i], q, m, z, y), b = place(keys[i + 1], q, m, z, y);
    const still = keys[i].spot === keys[i + 1].spot, at = [0, 1].map((c) => { const p = spots[i][c], r = spots[i + 1][c]; return still ? mix(a[c], b[c], t) : base[c](v, i) + mix(ease2(a[c] - p), ease2(b[c] - r), t); });
    const ride = mix(keys[i].spot.page === undefined ? 0 : 1, keys[i + 1].spot.page === undefined ? 0 : 1, t);
    at[1] += (y - page) * ride;
    const cx = q[0] + (w / 2 - at[0]) / z, cy = q[1] - (h / 2 - at[1]) / z;
    // Open pictures: how far each is drawn.
    const span = 0.1 * h, show = windows.map((o) => ({ top: o.top - page, bottom: o.bottom - page, keep: o.keep, on: ease(clamp((y - o.y0) / span)) * ease(clamp((o.y1 - y) / span)) })).filter((o) => o.on > 0).sort((p, r) => r.on - p.on).slice(0, 3);
    return { s, z, cx, cy, x: at[0], y: at[1], at: q, ride, show };
  };

  // How far the picture travels on the screen between two places while the page stands still: the
  // sheet sliding, the drop running along its pipe and the change of scale, in px.
  const moved = (a, b) => { const z = Math.sqrt(a.z * b.z), rode = ((b.v - a.v) * (a.ride + b.ride)) / 2; return Math.hypot((b.cx - a.cx) * z, (b.cy - a.cy) * z - rode, (b.s - a.s) * z * 0.6, Math.log(b.z / a.z) * Math.min(w, h) * 0.3); };
  const look = (v) => Object.assign(pose(v), { v }), film = [[ys[0], 0]];
  const walk = (a, b, deep) => {
    const d = moved(a, b);
    if (d > 24 && deep < 9) { const m = look((a.v + b.v) / 2); walk(a, m, deep + 1); walk(m, b, deep + 1); } else film.push([b.v, film.at(-1)[1] + d]);
  };
  for (let i = 1, a = look(ys[0]); i < ys.length; i++) for (let j = 1, n = Math.ceil((ys[i] - ys[i - 1]) / 60); j <= n; j++) { const b = look(mix(ys[i - 1], ys[i], j / n)); walk(a, b, 0); a = b; }
  const read = (v, from, to) => { let lo = 0, hi = film.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (film[m][from] <= v) lo = m; else hi = m; } const a = film[lo], b = film[hi]; return mix(a[to], b[to], clamp((v - a[from]) / (b[from] - a[from] || 1))); };
  const pace = (phone ? 220 : 330) * u, stops = [{ y: ys[0], c: 0 }];
  // Resting places: views from the list above, each a second or two from the last.
  for (const y of ys) { const c = read(y, 0, 1); if (c - stops.at(-1).c > pace * 1.5) stops.push({ y, c }); }
  const end = { y: ys.at(-1), c: film.at(-1)[1] };
  if (end.c - stops.at(-1).c < pace * 0.8 && stops.length > 1) stops.pop();
  stops.push(end);
  // Chapters: from which page height each service is being read, and where in the trip its own
  // picture is. A reader far ahead of the picture is met there.
  const opens = phone ? [fee, leaks, heater, tub, drains, sewer].map((b) => A(b.bottom, 0.8)) : [leaks, heater, tub, drains, sewer, order].map((b) => A(b.top, 0.74));
  const scenes = phone ? [S.meter - 1.2, S.cold + 0.6, S.wall + 0.4, S.trap - 3.2, S.root - 1.8] : [S.riser - 0.6, S.cold + 1.2, S.valve - 1.6, S.trap - 1.2, S.lateral + 3];
  const chapters = [{ y: -1e9, c: 0 }, ...opens.map((y, i) => ({ y, c: i < 5 ? read((keys.find((k) => k.s >= scenes[i] - 0.01) ?? keys.at(-1)).y, 0, 1) : end.c }))];
  // A phone's pictures: each gap keeps its own view for as long as it is on the screen, wherever the
  // trip is. from and to are the stretch of the trip spent in it, a and b the first and last of the
  // water's way that it shows.
  const runs = [];
  if (phone) keys.forEach((k, i) => { if (!k.spot.F) return; if (runs.at(-1)?.[1] === i - 1) runs.at(-1)[1] = i; else runs.push([i, i]); });
  const pictures = runs.map(([i, j], n) => {
    const { top, bottom, keep } = windows[n], v = pose(ys[j], 0);
    let a = S.end, b = 0;
    for (let s = 0; s <= S.end; s += 0.5) { const q = l.point(s), x = w / 2 + (q[0] - v.cx) * v.z, y = h / 2 - (q[1] - v.cy) * v.z; if (x > -10 && x < w + 10 && y > top - 10 && y < bottom + 10) { a = Math.min(a, s); b = Math.max(b, s); } }
    return { top, bottom, keep, on: 1, from: ys[i], to: ys[j], a: Math.min(a, b), b: b + 1.5 };
  }).filter((o) => o.bottom - o.top > 20);
  return { pose, keys, pictures, marks: ys.map((y) => read(y, 0, 1)), pace, stops, chapters, to: (y) => read(y, 0, 1), at: (c) => read(c, 1, 0) };
}
