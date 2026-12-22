// The engraver's tools. Everything on the plate is a stroke: a polyline whose width swells and
// thins ("tone", 0 to about 1). Things are cut from the front of the scene to the back. Each
// finished thing leaves a mask, and later strokes stop short of it, so near forms interrupt far
// ones and no fill is ever needed.
//
// Units are plate units (see plan.mjs), y up. Every stroke carries `d`, the spacing of the set it
// belongs to. The printer shows a stroke only while that spacing is wide enough on screen, so
// closer views hold more lines at the same pitch.

export const INK = { line: 0, tone: 1, copper: 2, iron: 3, water: 4, glint: 5, earth: 6, warm: 7, wood: 8, china: 9, leaf: 10, far: 11, brass: 12, thread: 13 };

// Behaviour flags read by the shader.
export const FLUID = 1; // opens behind the front of the water
export const AFTER = 2; // appears only once the water has come
export const FIXED = 3; // part of the route, but never opens

export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const rnd = (n) => {
  let x = Math.imul((n | 0) ^ 0x5bd1e995, 0x27d4eb2d);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
};
export const noise = (x, seed = 0) => {
  const i = Math.floor(x), f = x - i;
  return mix(rnd(i + seed * 7919), rnd(i + 1 + seed * 7919), f * f * (3 - 2 * f)) * 2 - 1;
};
export const noise2 = (x, y, seed = 0) => {
  const j = Math.floor(y), f = y - j;
  return mix(noise(x, seed + j * 131), noise(x, seed + (j + 1) * 131), f * f * (3 - 2 * f));
};
// How many times line i can be halved away: the coarse lines of a set survive at a distance.
export const rank = (i, max) => {
  if (i === 0) return max;
  let t = 0;
  while (!(i & 1) && t < max) { i >>= 1; t++; }
  return t;
};
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const ellipse = (cx, cy, rx, ry, n = 40) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);

// Light falls from the upper left, towards the sheet.
const L = [-0.42, 0.56, 0.71];
export const lit = (nx, ny) => {
  const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  return Math.max(0, nx * L[0] + ny * L[1] + z * L[2]);
};

// A path with rounded corners, sampled evenly: x, y, unit normal (left of travel), distance.
export function trace(points, radius, gap = 0.2) {
  const legs = [];
  let from = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i], q = points[i + 1];
    if (!q) { legs.push([from, p]); break; }
    const a = Math.hypot(p[0] - from[0], p[1] - from[1]), b = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const ux = (p[0] - from[0]) / a, uy = (p[1] - from[1]) / a, wx = (q[0] - p[0]) / b, wy = (q[1] - p[1]) / b;
    const turn = Math.acos(clamp(ux * wx + uy * wy, -1, 1));
    if (turn < 0.01) { legs.push([from, p]); from = p; continue; }
    const r = p[2] ?? radius;
    const cut = Math.min(r * Math.tan(turn / 2), a * 0.98, b * (i + 2 < points.length ? 0.5 : 0.98));
    const s = [p[0] - ux * cut, p[1] - uy * cut], e = [p[0] + wx * cut, p[1] + wy * cut];
    legs.push([from, s]);
    const rr = cut / Math.tan(turn / 2), side = Math.sign(ux * wy - uy * wx), cx = s[0] - uy * rr * side, cy = s[1] + ux * rr * side;
    const a0 = Math.atan2(s[1] - cy, s[0] - cx), n = Math.max(3, Math.ceil(turn / 0.14));
    let last = s;
    for (let k = 1; k <= n; k++) {
      const t = a0 + (side * turn * k) / n, w = k === n ? e : [cx + rr * Math.cos(t), cy + rr * Math.sin(t)];
      legs.push([last, w]);
      last = w;
    }
    from = e;
  }
  const out = [];
  let s = 0;
  const raw = [];
  for (const [p, q] of legs) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1e-5) continue;
    raw.push([p, q, l, -(q[1] - p[1]) / l, (q[0] - p[0]) / l]);
  }
  raw.forEach(([p, q, l, nx, ny], i) => {
    const before = raw[i - 1], n = Math.max(1, Math.ceil(l / gap));
    for (let k = 0; k < n; k++) {
      let mx = nx, my = ny;
      if (k === 0 && before) { mx += before[3]; my += before[4]; const m = Math.hypot(mx, my) || 1; mx /= m; my /= m; }
      out.push([mix(p[0], q[0], k / n), mix(p[1], q[1], k / n), mx, my, s + (l * k) / n]);
    }
    s += l;
    if (i === raw.length - 1) out.push([q[0], q[1], nx, ny, s]);
  });
  out.len = s;
  return out;
}

const CELL = 2;
// Flat grid covering plate coordinates [-16..112] x [-32..96] (64x64 cells); overflow falls back to Map.
const GX0 = -8, GY0 = -16, GN = 64;
export class Plate {
  strokes = [];
  cells = new Array(GN * GN);
  grid = new Map();
  seed = 1;
  // What is being cut: 0 the drop's own pipe and its fittings, 1 the building and the ground, from
  // 2 on single objects, which the live plate shows whole or not at all.
  id = 1;
  names = ["route", "sheet"];
  gain = 1;
  clip = null;
  part(name = "sheet", gain = 1) {
    let i = this.names.indexOf(name);
    if (i < 0) i = this.names.push(name) - 1;
    this.id = i;
    this.gain = gain;
  }

  cellAt(gx, gy) {
    const ix = gx - GX0, iy = gy - GY0;
    if ((ix | iy) >= 0 && ix < GN && iy < GN) return this.cells[ix * GN + iy];
    return this.grid.get(gx * 4096 + gy);
  }

  hasMaskInBox(ax, ay, bx, by) {
    const x0 = Math.floor((ax < bx ? ax : bx) / CELL), x1 = Math.floor((ax > bx ? ax : bx) / CELL);
    const y0 = Math.floor((ay < by ? ay : by) / CELL), y1 = Math.floor((ay > by ? ay : by) / CELL);
    for (let i = x0; i <= x1; i++) {
      const ix = i - GX0;
      if (ix >= 0 && ix < GN) {
        const base = ix * GN;
        for (let j = y0; j <= y1; j++) {
          const iy = j - GY0;
          if (iy >= 0 && iy < GN) { if (this.cells[base + iy]) return true; }
          else if (this.grid.has(i * 4096 + j)) return true;
        }
      } else {
        for (let j = y0; j <= y1; j++) if (this.grid.has(i * 4096 + j)) return true;
      }
    }
    return false;
  }

  // A stroke: points are [x, y, tone] or [x, y, tone, nx, ny, v, s] on the route.
  put(points, { ink = INK.line, d = 99, flag = 0, hash = rnd(this.seed++), r = 0 } = {}) {
    const plen = points.length;
    if (plen < 2) return;
    const { id, gain, clip } = this;
    if (gain !== 1) points = points.map((p) => { const q = p.slice(); q[2] *= gain; return q; });
    let run = [];
    const flush = () => { if (run.length > 1) this.strokes.push({ p: run, ink, d, flag, hash, r, id }); run = []; };
    let prevHid = false;
    for (let i = 0; i < plen; i++) {
      const b = points[i], hid = this.hidden(b[0], b[1]);
      if (i > 0) {
        const a = points[i - 1], ax = a[0], ay = a[1], bx = b[0], by = b[1];
        if (clip || prevHid || hid || this.hasMaskInBox(ax, ay, bx, by)) {
          const dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy), n = Math.ceil(l / 0.16);
          let prevT = 0, prevH = prevHid;
          for (let k = 1; k <= n; k++) {
            const t = k / n, h = k === n ? hid : this.hidden(ax + dx * t, ay + dy * t);
            if (h !== prevH) {
              let lo = prevT, hi = t;
              for (let j = 0; j < 5; j++) { const m = (lo + hi) * 0.5; if (this.hidden(ax + dx * m, ay + dy * m) === prevH) lo = m; else hi = m; }
              const c = a.length === 3
                ? [ax + dx * lo, ay + dy * lo, a[2] + (b[2] - a[2]) * lo]
                : a.map((v, q) => v + (b[q] - v) * lo);
              run.push(c);
              if (h) flush(); else run = [c];
              prevH = h;
            }
            prevT = t;
          }
        }
      }
      if (!hid) run.push(b);
      prevHid = hid;
    }
    flush();
  }

  hidden(x, y) {
    if (this.clip?.(x, y)) return true;
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    const list = this.cellAt(gx, gy);
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (x > m.x0 && x < m.x1 && y > m.y0 && y < m.y1 && m.in(x, y)) return true;
      }
    }
    return false;
  }

  // Keep later strokes out of a polygon.
  mask(poly, gap = 0.05) {
    const n = poly.length;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const x = poly[i][0], y = poly[i][1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const gap2 = gap * gap;
    // Fast path for axis-aligned rectangles (the majority of structural masks).
    if (n === 4 && poly[0][1] === poly[1][1] && poly[1][0] === poly[2][0] && poly[2][1] === poly[3][1] && poly[3][0] === poly[0][0]) {
      this.addMask({
        x0: x0 - gap, y0: y0 - gap, x1: x1 + gap, y1: y1 + gap,
        in: gap
          ? (x, y) => {
            if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
            const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
            const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
            return dx * dx + dy * dy < gap2;
          }
          : (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1,
      });
      return;
    }
    // Precompute edge geometry in flat Float64Arrays for fast point-in-polygon + squared distance.
    const axA = new Float64Array(n), ayA = new Float64Array(n), bxA = new Float64Array(n), byA = new Float64Array(n);
    const exA = new Float64Array(n), eyA = new Float64Array(n), invL2 = new Float64Array(n), slope = new Float64Array(n);
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = poly[i][0], ay = poly[i][1], bx = poly[j][0], by = poly[j][1];
      const ex = bx - ax, ey = by - ay;
      axA[i] = ax; ayA[i] = ay; bxA[i] = bx; byA[i] = by;
      exA[i] = ex; eyA[i] = ey;
      invL2[i] = 1 / (ex * ex + ey * ey || 1);
      slope[i] = ey ? ex / ey : 0;
    }
    const inside = (x, y) => {
      let odd = false;
      for (let i = 0; i < n; i++) {
        const ay = ayA[i], by = byA[i];
        if ((ay > y) !== (by > y) && x < slope[i] * (y - ay) + axA[i]) odd = !odd;
      }
      if (odd) return true;
      if (!gap) return false;
      for (let i = 0; i < n; i++) {
        const rx = x - axA[i], ry = y - ayA[i], ex = exA[i], ey = eyA[i];
        let t = (rx * ex + ry * ey) * invL2[i];
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = rx - ex * t, dy = ry - ey * t;
        if (dx * dx + dy * dy < gap2) return true;
      }
      return false;
    };
    this.addMask({ x0: x0 - gap, y0: y0 - gap, x1: x1 + gap, y1: y1 + gap, in: inside });
  }

  // Keep later strokes out of a tube drawn along a trace.
  maskTube(tr, r, gap = 0.07) {
    const R = r + gap, R2 = R * R;
    for (let i = 0; i < tr.length - 1; ) {
      // Merge straight runs into one capsule.
      let j = i + 1;
      while (j < tr.length - 1 && Math.abs((tr[j + 1][0] - tr[i][0]) * (tr[j][1] - tr[i][1]) - (tr[j + 1][1] - tr[i][1]) * (tr[j][0] - tr[i][0])) < 1e-4) j++;
      const ax = tr[i][0], ay = tr[i][1], ex = tr[j][0] - ax, ey = tr[j][1] - ay, invQ = 1 / (ex * ex + ey * ey || 1), first = i === 0, last = j === tr.length - 1;
      this.addMask({
        x0: Math.min(ax, ax + ex) - R, x1: Math.max(ax, ax + ex) + R, y0: Math.min(ay, ay + ey) - R, y1: Math.max(ay, ay + ey) + R,
        in: (x, y) => {
          const rx = x - ax, ry = y - ay, u = (rx * ex + ry * ey) * invQ;
          if ((u < 0 && first) || (u > 1 && last)) return false;
          const t = u < 0 ? 0 : u > 1 ? 1 : u;
          const dx = rx - ex * t, dy = ry - ey * t;
          return dx * dx + dy * dy < R2;
        },
      });
      i = j;
    }
  }

  addMask(m) {
    const x0 = Math.floor(m.x0 / CELL), x1 = Math.floor(m.x1 / CELL);
    const y0 = Math.floor(m.y0 / CELL), y1 = Math.floor(m.y1 / CELL);
    for (let i = x0; i <= x1; i++) {
      const ix = i - GX0;
      for (let j = y0; j <= y1; j++) {
        const iy = j - GY0;
        if ((ix | iy) >= 0 && ix < GN && iy < GN) {
          const idx = ix * GN + iy, l = this.cells[idx];
          if (l) l.push(m); else this.cells[idx] = [m];
        } else {
          const k = i * 4096 + j, l = this.grid.get(k);
          if (l) l.push(m); else this.grid.set(k, [m]);
        }
      }
    }
  }

  // Outline along points.
  line(points, w = 0.5, o = {}) {
    const p = [];
    for (let i = 0; i < points.length; i++) p.push([points[i][0], points[i][1], points[i][2] ?? w]);
    this.put(p, o);
  }
  loop(points, w, o) { this.line([...points, points[0]], w, o); }

  // Parallel lines over a polygon. tone(x, y, i) sets the width; below zero the line stops, and
  // `rag` staggers those ends from line to line.
  hatch(poly, { ang = 45, d = 0.1, max = 5, ink = INK.tone, tone = () => 0.4, wob = 0, freq = 0.4, rag = 0, gap = 0.5, flag = 0, seed = 1 }) {
    const a = (ang * Math.PI) / 180, cx = Math.cos(a), cy = Math.sin(a), nx = -cy, ny = cx;
    let lo = 1e9, hi = -1e9;
    const uv = poly.map(([x, y]) => { const v = x * nx + y * ny; lo = Math.min(lo, v); hi = Math.max(hi, v); return [x * cx + y * cy, v]; });
    for (let i = Math.ceil(lo / d); i <= Math.floor(hi / d); i++) {
      const v = i * d + d * 0.013, cuts = [];
      for (let k = 0, j = uv.length - 1; k < uv.length; j = k++) if (uv[k][1] > v !== uv[j][1] > v) cuts.push(uv[k][0] + ((v - uv[k][1]) * (uv[j][0] - uv[k][0])) / (uv[j][1] - uv[k][1]));
      cuts.sort((p, q) => p - q);
      const h = rnd(i + seed * 977), o = { ink, d: d * 2 ** rank(i, max), flag, hash: h };
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const n = Math.max(1, Math.ceil((cuts[k + 1] - cuts[k]) / gap));
        let run = [];
        for (let m = 0; m <= n; m++) {
          const u = mix(cuts[k], cuts[k + 1], m / n), w = wob ? wob * noise2(u * freq, v * freq * 0.5, seed) : 0;
          const x = u * cx + (v + w) * nx, y = u * cy + (v + w) * ny, t = tone(x, y, i) - rag * h;
          if (t > 0.02) run.push([x, y, t]);
          else { if (run.length) { run.push([x, y, 0]); this.put(run, o); } run = []; }
        }
        this.put(run, o);
      }
    }
  }

  // Lines over any curved form: at(i / n, u) gives [x, y, tone].
  sweep(n, at, { d, ink = INK.tone, max = 5, steps = 24, flag = 0, u0 = 0, u1 = 1 }) {
    for (let i = 0; i <= n; i++) {
      const o = { ink, d: d * 2 ** rank(i, max), flag };
      let run = [];
      for (let k = 0; k <= steps; k++) {
        const p = at(i / n, mix(u0, u1, k / steps), i);
        if (p && p[2] > 0.02) run.push(p);
        else { this.put(run, o); run = []; }
      }
      this.put(run, o);
    }
  }

  // A round pipe: lines run along it, widest on the lit strip, breaking up on the shaded side.
  // `route` is the distance along the water's route at the pipe's start; the shader then opens the
  // pipe behind the front of the water.
  pipe(tr, R, { ink = INK.copper, n = 16, route = null, dim = 1, mask = true, seed = 3, edge = 0.42, low = 0, trail } = {}) {
    const d = (2 * R) / n, way = typeof route === "function" ? route : route === null ? () => -1 : (s) => route + s, pale = typeof dim === "function" ? dim : () => dim;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 - 1, v = a * R, h = rnd(i * 31 + seed * 97), o = { ink, d: d * 2 ** rank(i + 1, 3), r: R, hash: h };
      let run = [];
      const flush = () => { this.put(run, o); run = []; };
      for (const [x, y, nx, ny, s] of tr) {
        const I = lit(nx * a, ny * a);
        let t = 0.09 + 0.86 * Math.max(0, (I - 0.3) / 0.7) ** 2.1;
        t *= 0.9 + 0.16 * noise(s * 0.45 + i * 3.1, seed);
        if (I < 0.46 && noise(s * (0.9 + h) + i * 17.3, seed + 5) > -0.05 + (I - 0.2) * 2.6) { flush(); continue; }
        run.push([x + nx * v, y + ny * v, t * pale(s), nx, ny, v, way(s)]);
      }
      flush();
    }
    for (const side of [-1, 1]) {
      this.put(tr.map(([x, y, nx, ny, s]) => { const I = lit(nx * side * 0.9, ny * side * 0.9); return [x + nx * R * side, y + ny * R * side, (edge * 0.6 + 0.5 * I) * pale(s), nx, ny, R * side, way(s)]; }), { ink, r: R });
    }
    if (route !== null) this.thread(tr, R, way, low, trail);
    if (mask) this.maskTube(tr, R);
  }

  // The thread of light in a pipe the water has reached.
  thread(tr, R, way, low = 0, ink = INK.thread) {
    for (const [i, a] of [0, -0.13, 0.13].entries()) {
      let run = [];
      const o = { ink, flag: AFTER, r: R, d: i ? R * 0.5 : 99, hash: 0.2 };
      for (const [x, y, nx, ny, s] of tr) {
        if (way(s) < 0 || (i && noise(s * 0.7 + i * 13.1, 12) > 0.25)) { this.put(run, o); run = []; continue; }
        const v = a * R * (1 + low * 1.4) - low * ny * R * 0.72;
        run.push([x + nx * v, y + ny * v, i ? 0.55 : 0.95, nx, ny, v, way(s)]);
      }
      this.put(run, o);
    }
  }

  // A pipe cut open along its length: hatched wall, bare bore.
  cutPipe(tr, R, wall, { ink = INK.iron, route = null, mask = true, bore = 0.16, low = 0, trail } = {}) {
    const span = tr, way = (s) => (route === null ? -1 : route + s), at = (q, v, t) => [q[0] + q[2] * v, q[1] + q[3] * v, t, q[2], q[3], v, way(q[4])];
    const r = R - wall;
    for (const side of [-1, 1]) {
      this.put(span.map((q) => at(q, side * R, 0.7)), { ink, r: R, flag: FIXED });
      this.put(span.map((q) => at(q, side * r, 0.5)), { ink, r: R, flag: FIXED });
      // Short slanted cuts across the wall, all at one angle.
      const e = Math.max(0.03, wall * 0.34), len = span.at(-1)[4] - span[0][4];
      let k = 0;
      for (let i = 0; i * e < len - wall; i++) {
        const s0 = span[0][4] + i * e, s1 = s0 + wall * 0.8;
        while (k < span.length - 2 && span[k + 1][4] < s0) k++;
        let m = k;
        while (m < span.length - 2 && span[m + 1][4] < s1) m++;
        const p = span[k], q = span[m], f = clamp((s0 - p[4]) / (span[k + 1][4] - p[4])), g = clamp((s1 - q[4]) / (span[m + 1][4] - q[4]));
        const pa = p.map((x, j) => mix(x, span[k + 1][j], f)), pb = q.map((x, j) => mix(x, span[m + 1][j], g));
        this.put([at(pa, side * r, 0.34), at(pb, side * R, 0.34)], { ink, r: R, flag: FIXED, d: e * 2 ** rank(i, 4) });
      }
    }
    // The far wall of the bore, seen past the water: a few long broken lines.
    for (let i = 1; i < 8; i++) {
      const v = (i / 8) * 2 * r - r;
      let run = [];
      for (const q of span) {
        const t = bore * (0.6 + 0.7 * lit(-q[2] * (v / r), -q[3] * (v / r)));
        if (noise(q[4] * 0.8 + i * 9.7, 8) > 0.12) { this.put(run, { ink, d: (r / 4) * 2 ** rank(i, 2), r, flag: FIXED }); run = []; } else run.push(at(q, v, t));
      }
      this.put(run, { ink, d: (r / 4) * 2 ** rank(i, 2), r, flag: FIXED });
    }
    if (route !== null) this.thread(span, r, way, low, trail);
    if (mask) this.maskTube(span, R);
  }

  // A band around a pipe at distance s along its trace: lines go around, not along.
  collar(tr, s, len, R, { ink = INK.copper, n = 8, lip = true, bulge = 0.16, gain = 1 } = {}) {
    let k = 0;
    while (k < tr.length - 2 && tr[k + 1][4] < s) k++;
    const [x, y, nx, ny] = tr[k], f = s - tr[k][4], tx = ny, ty = -nx, cx = x + tx * f, cy = y + ty * f;
    this.band([cx - tx * len * 0.5, cy - ty * len * 0.5], [cx + tx * len * 0.5, cy + ty * len * 0.5], R, R, { ink, n, lip, bulge, gain });
  }

  // A turned form between two points, radius Ra to Rb (or a function of 0..1), shaded by rings.
  band(A, B, Ra, Rb = Ra, { ink = INK.copper, n = 12, lip = true, bulge = 0.16, gain = 1, mask = true, d } = {}) {
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / l, ty = (B[1] - A[1]) / l, nx = -ty, ny = tx;
    const rad = typeof Ra === "function" ? Ra : (t) => mix(Ra, Rb, t), sag = (t) => bulge * rad(t);
    const pt = (t, a) => { const r = rad(t), q = l * t + sag(t) * Math.sqrt(1 - a * a) - sag(t) * 0.5; return [A[0] + tx * q + nx * a * r, A[1] + ty * q + ny * a * r]; };
    this.sweep(n, (t, u, i) => {
      const a = Math.sin((u * 2 - 1) * 1.57), I = lit(nx * a, ny * a), p = pt(t, a);
      return [p[0], p[1], gain * (0.07 + 0.8 * Math.max(0, (I - 0.32) / 0.68) ** 1.8) * (I < 0.4 && rnd(i * 13 + Math.floor(u * 9)) > 0.5 ? 0 : 1)];
    }, { d: d ?? l / n, ink, max: 3, steps: 18 });
    const rim = [];
    const N = 26;
    for (let i = 0; i <= N; i++) rim.push(pt(i / N, -1));
    for (let i = 0; i <= 10; i++) rim.push(pt(1, Math.sin((i / 10 - 0.5) * Math.PI)));
    for (let i = N; i >= 0; i--) rim.push(pt(i / N, 1));
    const all = rim.map(([x, y]) => [x, y, 0.5 * gain]);
    this.put(all, { ink });
    if (lip) for (const t of [0, 1]) this.put(Array.from({ length: 13 }, (_, i) => { const a = Math.sin((i / 12 - 0.5) * Math.PI), p = pt(t, a); return [p[0], p[1], gain * (0.4 + 0.5 * lit(nx * a, ny * a))]; }), { ink });
    if (mask) this.mask([...rim, ...Array.from({ length: 7 }, (_, i) => pt(0, 1 - (i / 6) * 2))], 0.05);
  }

  // A flat cut face: one even 45 degree tint between firm lines.
  cut(poly, { ink = INK.line, d = 0.16, tone = 0.34, ang = 45, edge = 0.62, mask = true, max = 4 } = {}) {
    this.loop(poly, edge, { ink });
    this.hatch(poly, { ang, d, ink, max, tone: () => tone, gap: 3 });
    if (mask) this.mask(poly, 0.02);
  }

  // A board or post: outline, long broken grain.
  board(x0, y0, x1, y1, { ink = INK.wood, d = 0.11, tone = 0.3, edge = 0.5, seed = 1, mask = true } = {}) {
    this.loop(rect(x0, y0, x1, y1), edge, { ink });
    const flat = x1 - x0 > y1 - y0;
    this.hatch(rect(x0, y0, x1, y1), {
      ang: flat ? 0 : 90, d, ink, max: 3, seed, wob: 0.05, freq: 0.35, rag: 0.1, gap: 0.6,
      tone: (x, y, i) => (noise((flat ? x : y) * 0.33 + i * 5.7, seed) > 0.1 ? 0 : tone * (0.7 + 0.5 * rnd(i + seed))),
    });
    if (mask) this.mask(rect(x0, y0, x1, y1), 0.02);
  }
}
