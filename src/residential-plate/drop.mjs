// The drop, cut in the same lines as the plate: a body of close bright strokes that bends with the
// pipe, a lit rim, a highlight and a short broken wake. It is redrawn for every view.
import { clamp, lit, mix, noise, step } from "./engrave.mjs";

const BODY = 14, SHINE = 15;
// `add` takes one stroke: points [x, y, tone] and an ink.
export function drop(l, pose, add, time, stir) {
  // The route, carried straight on past both of its ends.
  const on = (v) => { const e = Math.min(l.S.end, Math.max(0, v)), q = l.point(e), o = v - e; if (o) { q[0] += q[3] * o; q[1] -= q[2] * o; } return q; };
  const { s, z } = pose, { S } = l, pipe = l.radius(s), phone = l.tall;
  // In the city main it is a large body of water; the tap squeezes it into the service pipe.
  const early = step(S.tap + 1.6, S.tap - 0.4, s), wide = clamp((z - 9) / 60);
  let r = clamp((pipe || 0.24) * z * 0.7, phone ? 7.5 : 10, phone ? 24 : 32) / z;
  if (s > S.spout && s < S.drain) r = clamp(0.24 * z, phone ? 8 : 11, 22) / z;
  if (s > S.out) r = Math.min(r, Math.max(0.36, (phone ? 7.5 : 9) / z));
  r = mix(r, clamp(0.5 * z, 7.5, 96) / z, early);
  const falling = step(S.spout - 0.3, S.spout + 0.3, s) * step(S.splash + 0.05, S.splash - 0.35, s);
  // Under water in the tub it comes apart into a plume, and gathers again at the drain.
  const loose = step(S.splash - 0.02, S.splash + 0.3, s) * step(S.drain + 0.25, S.drain - 0.25, s), whole = 1 - loose;
  const long = 1.55 + falling * 0.5 - early * 0.3, tail = 2.5 + falling * 1.1 - early * (0.8 - 0.1 * wide);
  const at = (u, a, t) => {
    const e = u > 0 ? Math.sqrt(Math.max(0, 1 - u * u)) : Math.max(0, 1 - (-u / tail) ** 1.6) ** 0.9;
    const q = on(s + u * r * long);
    // In a level drain the water keeps to the bottom of the pipe.
    const rest = -l.low(s) * q[3] * Math.max(0, pipe * 0.84 - r);
    const wob = stir * 0.09 * Math.sin(time * 5.2 + u * 2.6);
    const v = a * r * e * (1 + wob) + rest;
    return [q[0] + q[2] * v, q[1] + q[3] * v, t * whole, q[2], q[3], e];
  };
  // Wake: a few long broken strokes, longest in the middle.
  if (early < 0.5 && whole > 0.5) for (let i = -2; i <= 2; i++) {
    const a = i / 2.6, len = (5.4 - Math.abs(i) * 1.1) * (pipe * z < 8 && !falling ? 0.7 : 1);
    let run = [];
    for (let k = 0; k <= 18; k++) {
      const u = -tail * 0.72 - (k / 18) * len, q = on(s + u * r * long), v = a * r * 0.86, t = 0.8 * (1 - k / 18);
      const rest = at(0, 0, 0), base = l.point(s), off = (rest[0] - base[0]) * base[2] + (rest[1] - base[1]) * base[3];
      if (noise(k * 0.5 + i * 7.7 + s * 0.6, 4) > 0.28 || s + u * r * long < S.tap + 0.35) { if (run.length > 1) add(run, BODY); run = []; } else run.push([q[0] + q[2] * (v + off), q[1] + q[3] * (v + off), t]);
    }
    if (run.length > 1) add(run, BODY);
  }
  // Body: strokes from tail to nose, widest where the light falls.
  // A large drop gets wider set lines, never touching.
  const big = step(24, 70, r * z), pitch = mix(3.1, 5.4, big), n = Math.max(5, Math.round((2 * r * z) / pitch));
  if (whole > 0.02) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 2 - 1, pts = [], cut = -tail * mix(0.98, 0.55, Math.abs(a)), top = Math.sqrt(1 - a * a * 0.82) * 0.97;
    for (let k = 0; k <= 20; k++) {
      const u = mix(cut, top, k / 20), p = at(u, a, 0), I = lit(p[3] * a * 0.95, p[4] * a * 0.95);
      p[2] = whole * (0.62 + 0.6 * I * I) * step(cut, cut + 0.9, u) * (0.75 + 0.25 * step(-0.9, 0.3, u)) * mix(1, mix(0.35, 1, step(0, 0.75, p[5])) * step(top + 0.02, top - 0.3, u), 0.35 + 0.65 * big);
      pts.push(p);
    }
    add(pts, BODY);
  }
  // Rim, heavier on the lit side.
  if (whole > 0.02) for (const side of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= 26; k++) { const u = mix(-tail * 0.86, 1, 1 - (1 - k / 26) ** 2), p = at(u, side * 1.04, 0), nose = step(0.4, 1, u), I = mix(lit(p[3] * side, p[4] * side), 0.6, nose); p[2] = whole * (0.18 + 0.95 * I * I) * step(-tail * 0.8, -0.2, u); pts.push(p); }
    add(pts, SHINE);
  }
  // Highlight: two short strokes on the lit shoulder.
  const h = at(0, 1, 0), lead = lit(h[3], h[4]) >= lit(-h[3], -h[4]) ? 1 : -1;
  for (const [a, u0, u1, t] of [[0.5, -0.55, 0.45, 1.25], [0.28, -0.2, 0.2, 0.9]]) { const pts = []; for (let k = 0; k <= 8; k++) { const p = at(mix(u0, u1, k / 8), a * lead, 0); p[2] = whole * t * Math.sin((k / 8) * Math.PI); pts.push(p); } add(pts, SHINE); }

  if (loose > 0.02) {
    // Strands curling down from where it went in, open at both ends, and a few bubbles.
    const [qx, qy] = l.point(s), [bx, by] = l.point(S.splash), deep = Math.max(0.25, by - qy), pull = step(S.drain - 0.8, S.drain, s);
    const few = z < 45 ? 7 : 13;
    for (let i = 0; i < few; i++) {
      const e = (i / (few - 1)) * 2 - 1, reach = (0.62 + 0.5 * noise(i * 3.3, 31)) * mix(1, 0.35, pull), side = e * mix(0.62, 0.16, pull), pts = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, y = mix(by - 0.04, qy - 0.16 * (1 - e * e) - 0.1 * reach, t * mix(1, 0.8, e * e)), x = mix(bx, qx, t) + side * Math.sin(t * 1.9) * (0.5 + 0.8 * t) + 0.1 * noise(t * 3.2 + i * 5.7 + s * 1.3 + stir * 0.3 * Math.sin(time * 2), 32);
        if (noise(t * 4.4 + i * 9.1 + s * 0.8, 33) > 0.34) { if (pts.length > 1) add(pts.splice(0), i % 3 ? BODY : SHINE); pts.length = 0; continue; }
        pts.push([x, y, loose * mix(0.62, 1, step(30, 60, z)) * (0.95 - 0.35 * Math.abs(e)) * Math.sin((0.08 + 0.92 * t) * Math.PI) ** 0.6]);
      }
      if (pts.length > 1) add(pts, i % 3 ? BODY : SHINE);
    }
    // Curled front of the plume: three open strokes, never a closed rim.
    for (const [a0, a1, k0] of [[-0.95, -0.55, 0.46], [-0.42, 0.12, 0.34], [-0.36, -0.02, 0.5]]) { const pts = []; for (let k = 0; k <= 10; k++) { const a = mix(a0, a1, k / 10) * Math.PI; pts.push([qx + k0 * mix(1, 0.4, pull) * Math.cos(a), qy + 0.05 + 0.6 * k0 * Math.sin(a), loose * 1.1 * Math.sin((k / 10) * Math.PI)]); } add(pts, SHINE); }
    for (let i = 0; i < 7; i++) { const x = bx + (noise(i * 7.7, 34)) * 0.85, up = ((s - S.splash) * 0.7 + i * 0.37) % 1, y = mix(qy + 0.1, by - 0.1, up), b = 0.035 + 0.03 * noise(i * 3.1, 35), pts = []; if (deep < 0.3) continue; for (let k = 0; k <= 8; k++) { const a = mix(0.1, 1.55, k / 8) * Math.PI; pts.push([x + b * Math.cos(a), y + b * Math.sin(a), loose * 0.7]); } add(pts, SHINE); }
  }

  // Out of the spout: the stream it falls with, open at the edges and bright in the middle.
  if (s > S.spout - 0.2 && s < S.drain) {
    const a = l.point(S.spout), b = l.point(S.splash), thin = 1 - step(S.splash, S.splash + 0.9, s);
    if (thin > 0.02) for (let i = -2; i <= 2; i++) { const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12, y = mix(a[1] - 0.05, b[1], t); if (noise(t * 5 + i * 5.1 + s * 2, 9) > 0.35 && i) { if (pts.length > 1) add(pts.splice(0), BODY); pts.length = 0; continue; } pts.push([mix(a[0], b[0], t) + i * mix(0.1, 0.055, t), y, thin * (i ? 0.45 : 0.85) * step(s + 0.3, s - 0.2, S.spout + t * (S.splash - S.spout))]); } if (pts.length > 1) add(pts, BODY); }
    // Rings, spreading as it sinks.
    const go = s - S.splash;
    if (go > -0.05) for (let i = 0; i < 4; i++) {
      const R = go * 1.5 - i * 0.42 + 0.15;
      if (R < 0.06 || R > 3) continue;
      const pts = []; for (let k = 0; k <= 40; k++) { const t = (k / 40) * Math.PI * 2, x = b[0] + R * Math.cos(t); if (x < b[0] - 0.55) { if (pts.length > 1) add(pts.splice(0), SHINE); pts.length = 0; continue; } pts.push([x, b[1] + 0.02 + R * 0.13 * Math.sin(t), 0.95 * (1 - R / 3)]); } if (pts.length > 1) add(pts, SHINE);
    }
    // Crown at the moment it lands.
    const c = step(-0.1, 0.12, go) * step(0.7, 0.2, go) * mix(0.6, 1, step(30, 60, z));
    if (c > 0.02) for (let i = 0; i < 9; i++) { const e = i / 8 - 0.5; add([[b[0] + e * 0.34, b[1], 0.9 * c], [b[0] + e * 0.75, b[1] + 0.42 * c * (1 - e * e * 2.4), 0.7 * c], [b[0] + e * 1.15, b[1] + 0.5 * c * (1 - e * e * 3), 0]], SHINE); }
  }
  return { r, early, wide, loose };
}
