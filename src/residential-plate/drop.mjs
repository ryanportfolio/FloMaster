// The drop, cut in the same lines as the plate: always upright, a point above a round belly, with a
// lit rim and a highlight. It has no tail and no wake. It is redrawn for every view.
import { clamp, lit, mix, noise, step } from "./engrave.mjs";

const BODY = 14, SHINE = 15;
// `add` takes one stroke: points [x, y, tone] and an ink.
export function drop(l, pose, add, time, stir) {
  const { s, z } = pose, { S } = l, pipe = l.radius(s), phone = l.tall;
  // In the city main it is a large body of water; the tap squeezes it into the service pipe.
  const early = step(S.tap + 1.6, S.tap - 0.4, s), wide = clamp((z - 9) / 60);
  let r = clamp((pipe || 0.24) * z * 0.66, phone ? 7.5 : 12, phone ? 24 : 32) / z;
  if (s > S.spout && s < S.drain) r = clamp(0.24 * z, phone ? 8 : 11, 22) / z;
  if (s > S.out) r = Math.min(r, Math.max(0.36, (phone ? 7.5 : 9) / z));
  r = mix(r, clamp(0.5 * z, 7.5, 96) / z, early);
  const falling = step(S.spout - 0.3, S.spout + 0.3, s) * step(S.splash + 0.05, S.splash - 0.35, s);
  // Under water in the tub it comes apart into a plume, and gathers again at the drain.
  const loose = step(S.splash - 0.02, S.splash + 0.3, s) * step(S.drain + 0.25, S.drain - 0.25, s), whole = 1 - loose;
  // The outline, from the point (0) round the belly to the bottom (1), widest at the route.
  const q = l.point(s), sink = l.low(s) * Math.max(0, pipe * 0.86 - r * 0.9), wob = stir * 0.05 * Math.sin(time * 4.4);
  const wide1 = r * (1 + wob) * (1 - 0.1 * falling), tall = r * 1.3 * (1 - wob) * (1 + 0.2 * falling), tip = (pose.lean || 0) * 0.3, cos = Math.cos(tip), sin = Math.sin(tip);
  // k: 0 along the middle, -1 and 1 on the two edges.
  const at = (t, k, tone) => {
    const o = t * Math.PI, x = (k * wide1 * Math.sin(o) * Math.sin(o / 2) ** 1.5) / 0.702, y = tall * (Math.cos(o) + 0.38);
    return [q[0] + x * cos - y * sin, q[1] - sink + x * sin + y * cos, tone * whole];
  };
  // Which way the surface faces there, for the light.
  const light = (t, k) => { const o = t * Math.PI, nx = k * 0.95, ny = Math.cos(Math.max(o, 0.9)) * 0.9; return lit(nx, ny); };
  if (whole > 0.02) {
    // Body: strokes from the point to the bottom, set wider on a large drop and never touching.
    const big = step(24, 70, r * z), pitch = mix(3.3, 5.6, big), n = Math.max(4, Math.round((2 * r * z) / pitch));
    for (let i = 0; i < n; i++) {
      const k = (((i + 0.5) / n) * 2 - 1) * 0.94, pts = [], t0 = mix(0.2, 0.34, noise(i * 3.7, 5) * 0.5 + 0.5) + (i % 2 ? 0.1 : 0), t1 = 0.93 - 0.05 * Math.abs(k);
      for (let j = 0; j <= 18; j++) { const t = mix(t0, t1, j / 18), I = light(t, k); pts.push(at(t, k, (0.36 + 0.8 * I * I) * step(t0 - 0.02, t0 + 0.2, t) * step(t1 + 0.02, t1 - 0.14, t))); }
      add(pts, BODY);
    }
    // Rim: both sides meet in the point and under the belly.
    for (const side of [-1, 1]) { const pts = []; for (let j = 0; j <= 30; j++) { const t = j / 30, I = light(t, side); pts.push(at(t, side * 1.05, 0.62 + 0.6 * I * I)); } add(pts, SHINE); }
    // Highlight: a crescent on the lit shoulder and a short answer to it low on the other side.
    const lead = light(0.6, 1) >= light(0.6, -1) ? 1 : -1;
    for (const [k, t0, t1, tone] of [[0.62, 0.42, 0.72, 1.5], [0.4, 0.5, 0.62, 1], [-0.66, 0.7, 0.84, 0.8]]) { const pts = []; for (let j = 0; j <= 10; j++) pts.push(at(mix(t0, t1, j / 10), k * lead, tone * Math.sin((j / 10) * Math.PI))); add(pts, SHINE); }
  }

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
