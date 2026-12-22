// The chart's water, measured from the same Census paths the land is drawn from. Runs in a worker,
// so none of it holds the page. It answers, for every point of the chart: how far is the shore, how
// wide is this water, how deep, does it have a tide, and whose shore is it. water.ts draws from that;
// scripts/build-tide-current.mjs uses the same answers to work out the paths of the current.
//
// Three grids over the chart's 1000 x 827 units: `fine` (half a unit) holds the signed distance close
// to shore; `slow` (two units) the distance far out, the depth, where there is a tide, and how near
// the seven cities are; `room` (one unit) the half-width of the water and the steep, dredged banks.

export interface Field { fine: Uint16Array<ArrayBuffer>; fw: number; fh: number; slow: Uint16Array<ArrayBuffer>; cw: number; ch: number; room: Uint8Array<ArrayBuffer>; rw: number; rh: number }

const W = 1000, H = 827;
const FINE = 2, NEAR = 12; // samples per unit; how far the fine distance reaches
const CW = W / 2, CH = Math.ceil(H / 2), FAR = 130;

// Back Bay, the North Landing River and Currituck Sound meet the ocean only south of the map and have
// no real tide. Lakes and reservoirs meet nothing. So the tide is what the ocean reaches, short of here.
const sound = (x: number, y: number) => y >= 732.5 && x < 887 + (y - 733) * 0.2;
// Where the deep water runs, placed by eye from NOAA's chart. It shows where the channels are; it is
// not a survey. [depth in feet, half width in units, points]
const CHANNELS: [number, number, number[]][] = [
  [50, 15, [1000, 352, 880, 352, 772, 351, 743, 343, 714, 332, 670, 320, 630, 309, 600, 306, 578, 312, 562, 323, 541, 339]], // Thimble Shoal, the Roads
  [44, 12, [562, 323, 535, 341, 510, 350, 486, 356, 463, 347, 446, 322, 428, 302, 402, 284, 374, 264, 345, 243, 322, 222, 309, 200, 305, 172, 296, 146, 274, 128, 244, 122, 212, 126, 190, 114, 160, 104, 128, 106, 104, 100, 80, 85, 55, 80]], // the James
  [46, 9, [541, 339, 536, 368, 535, 392, 537, 412, 541, 432, 553, 442, 563, 452, 570, 464, 572, 480, 566, 500, 562, 530]], // the Elizabeth
  [50, 26, [1000, 336, 900, 318, 820, 280, 752, 224, 706, 160, 676, 90, 660, 0]], // Chesapeake Channel
  [36, 15, [740, 210, 680, 160, 610, 124, 552, 96, 508, 66, 490, 30, 470, 0]], // the York
  [22, 6, [474, 368, 452, 378, 434, 390, 424, 408, 404, 432, 388, 456, 372, 474]], // the Nansemond
];
// Quays and scoured banks, dredged to the wall: hardly any sand shows there. [x, y, radius, how steep]
const STEEP: number[][] = [[543, 375, 30, 0.8], [482, 338, 24, 0.75], [512, 386, 24, 0.55], [562, 306, 14, 0.6], [548, 346, 14, 0.6]];

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v: number) => {
  f32[0] = v;
  const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112;
  return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | ((x >>> 13) & 1023);
};

// "M654 384l1-8-4 0...z": absolute move, relative lines.
function rings(d: string): number[][] {
  return d.split("M").slice(1).map((part) => {
    const n = part.match(/-?\d*\.?\d+/g)!.map(Number), out = [n[0], n[1]];
    for (let i = 2; i + 1 < n.length; i += 2) out.push(out[i - 2] + n[i], out[i - 1] + n[i + 1]);
    return out;
  });
}
const toSeg = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x - ax - t * dx, py = y - ay - t * dy;
  return px * px + py * py;
};
// Averages over a square, twice, counting only the cells that hold water.
function soften(v: Float32Array, on: Uint8Array, r: number, gw: number, gh: number) {
  for (let pass = 0; pass < 2; pass++) for (const [n, m, step, line] of [[gh, gw, 1, gw], [gw, gh, gw, 1]]) for (let j = 0; j < n; j++) {
    const o = j * line, row = new Float32Array(m), w = new Uint8Array(m);
    for (let i = 0; i < m; i++) { row[i] = v[o + i * step]; w[i] = on[o + i * step]; }
    let sum = 0, cnt = 0;
    for (let i = -r; i < m; i++) {
      const a = i + r, z = i - r - 1;
      if (a < m && w[a]) { sum += row[a]; cnt++; }
      if (z >= 0 && w[z]) { sum -= row[z]; cnt--; }
      if (i >= 0 && cnt) v[o + i * step] = sum / cnt;
    }
  }
}

// Carries values a few cells onto the land, so reading between cells at the shore stays true.
function spread(v: Float32Array, on: Uint8Array, gw: number, gh: number, times: number) {
  for (let n = 0; n < times; n++) {
    const add: number[] = [];
    for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
      const i = y * gw + x;
      if (on[i]) continue;
      let s = 0, c = 0;
      for (const k of [i - 1, i + 1, i - gw, i + gw, i - gw - 1, i - gw + 1, i + gw - 1, i + gw + 1]) if (on[k]) { s += v[k]; c++; }
      if (c) add.push(i, s / c);
    }
    for (let k = 0; k < add.length; k += 2) { v[add[k]] = add[k + 1]; on[add[k]] = 1; }
  }
}

export function measure(paths: string[], neighbours: number): Field {
  const fw = W * FINE + 1, fh = H * FINE + 1, land = new Uint8Array(fw * fh);
  const segs: number[] = [], own: number[] = [];
  paths.forEach((d, who) => {
    // Non-zero winding, the rule the browser fills the paths with.
    const cross: [number, number][][] = Array.from({ length: fh }, () => []);
    for (const r of rings(d)) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], ay = r[j + 1], bx = r[i], by = r[i + 1];
      if (ax === bx && ay === by) continue;
      segs.push(ax, ay, bx, by); own.push(who === neighbours ? 1 : 0);
      if (ay === by) continue;
      const up = ay > by, y0 = Math.ceil(Math.min(ay, by) * FINE), y1 = Math.ceil(Math.max(ay, by) * FINE) - 1;
      for (let y = Math.max(0, y0); y <= Math.min(fh - 1, y1); y++) cross[y].push([ax + ((y / FINE - ay) / (by - ay)) * (bx - ax), up ? 1 : -1]);
    }
    cross.forEach((c, y) => {
      c.sort((p, q) => p[0] - q[0]);
      let w = 0;
      for (let k = 0; k + 1 < c.length; k++) {
        w += c[k][1];
        if (w) for (let x = Math.max(0, Math.ceil(c[k][0] * FINE)); x <= Math.min(fw - 1, c[k + 1][0] * FINE); x++) land[y * fw + x] = 1;
      }
    });
  });

  // Distance to the nearest shore: every piece of shoreline writes the ground close to it.
  const near = new Float32Array(fw * fh).fill(NEAR * NEAR), far = new Float32Array(CW * CH).fill(FAR * FAR), who = new Uint8Array(CW * CH);
  for (let s = 0; s < own.length; s++) {
    const ax = segs[s * 4], ay = segs[s * 4 + 1], bx = segs[s * 4 + 2], by = segs[s * 4 + 3];
    for (const [g, sc, off, w, h, reach] of [[near, FINE, 0, fw, fh, NEAR], [far, 0.5, 1, CW, CH, FAR]] as [Float32Array, number, number, number, number, number][]) {
      const x0 = Math.max(0, Math.ceil((Math.min(ax, bx) - reach - off) * sc)), x1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + reach - off) * sc));
      const y0 = Math.max(0, Math.ceil((Math.min(ay, by) - reach - off) * sc)), y1 = Math.min(h - 1, Math.floor((Math.max(ay, by) + reach - off) * sc));
      for (let y = y0; y <= y1; y++) for (let x = x0, i = y * w + x0; x <= x1; x++, i++) {
        const d = toSeg(x / sc + off, y / sc + off, ax, ay, bx, by);
        if (d < g[i]) { g[i] = d; if (g === far) who[i] = own[s]; }
      }
    }
  }
  const fine = new Uint16Array(fw * fh);
  for (let i = 0; i < near.length; i++) { near[i] = land[i] ? -Math.sqrt(near[i]) : Math.sqrt(near[i]); fine[i] = half(near[i]); }

  // What the tide reaches, from the open ocean inward.
  const salt = new Uint8Array(fw * fh), todo = [300 * fw + fw - 1];
  salt[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop()!, x = i % fw, y = (i / fw) | 0;
    for (const j of [x ? i - 1 : i, x < fw - 1 ? i + 1 : i, y ? i - fw : i, y < fh - 1 ? i + fw : i])
      if (!salt[j] && !land[j] && !sound((j % fw) / FINE, ((j / fw) | 0) / FINE)) { salt[j] = 1; todo.push(j); }
  }

  // Which coarse cells hold water: any sample inside will do, so narrow rivers stay joined up.
  const wet = new Uint8Array(CW * CH), tidal = new Float32Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    far[i] = Math.sqrt(far[i]);
    if (land[Math.min(fh - 1, y * 4 + 2) * fw + x * 4 + 2]) far[i] = -far[i];
    for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) { const k = Math.min(fh - 1, y * 4 + v) * fw + x * 4 + u; if (near[k] > 0.15) wet[i] = 1; if (salt[k]) tidal[i] = 1; }
  }

  // Half-width of the water around each point: climb straight away from the shore until the climb
  // flattens out, which is the middle of this water, and take the distance there.
  const rw = W, rh = H, deep = new Float32Array(rw * rh), wide = new Float32Array(rw * rh), sea = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    // Cell centres sit on every other fine sample.
    const i = y * rw + x, n = near[(y * 2 + 1) * fw + x * 2 + 1];
    if (n >= NEAR - 0.1) {
      const px = Math.max(0, (x - 0.5) / 2), py = Math.max(0, (y - 0.5) / 2), a = Math.min(CW - 2, px | 0), b = Math.min(CH - 2, py | 0), u = px - a, v = py - b, k = b * CW + a;
      deep[i] = Math.max(NEAR, (far[k] * (1 - u) + far[k + 1] * u) * (1 - v) + (far[k + CW] * (1 - u) + far[k + CW + 1] * u) * v);
    } else deep[i] = n;
    if (n > 0) sea[i] = 1;
  }
  const DIRS = [1, -1, rw, -rw, rw + 1, rw - 1, 1 - rw, -1 - rw].map((o, k) => [o, k < 4 ? 1 : Math.SQRT2]);
  const trail: number[] = [];
  for (let s = 0; s < deep.length; s++) if (sea[s] && !wide[s]) {
    let i = s;
    trail.length = 0;
    for (;;) {
      trail.push(i);
      let to = -1, best = 0.62;
      const x = i % rw;
      if (x > 0 && x < rw - 1 && i >= rw && i < rw * (rh - 1)) for (const [o, l] of DIRS) { const g = (deep[i + o] - deep[i]) / l; if (g > best) { best = g; to = i + o; } }
      if (to < 0) { wide[i] = Math.max(0.3, deep[i]); break; }
      i = to;
      if (wide[i]) break;
    }
    for (const t of trail) wide[t] = wide[i];
  }

  soften(wide, sea, 1, rw, rh); spread(wide, sea, rw, rh, 4);
  // A creek keeps its way out across the beach: from its mouth a channel follows the deepening water.
  const mouth = new Float32Array(rw * rh).fill(1);
  for (let y = 9; y < rh - 9; y++) for (let x = 9; x < rw - 9; x++) {
    const s = y * rw + x;
    if (deep[s] <= 0 || wide[s] > 5) continue;
    for (const o of [3, -3, 3 * rw, -3 * rw]) if (deep[s + o / 3] > 0 && deep[s + (2 * o) / 3] > 0 && deep[s + o] > 0 && wide[s + o] > Math.max(6, 2 * wide[s])) for (let i = s + o, n = 0; n < 18; n++) {
      if (i < 5 * rw || i > rw * (rh - 5) || mouth[i] < 0.04) break;
      for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) mouth[i + b * rw + a] = Math.min(mouth[i + b * rw + a], 1 - 0.97 * Math.exp(-(a * a + b * b) / 7));
      i += DIRS.reduce((to, [d, l]) => ((deep[i + d] - deep[i]) / l > (to ? deep[i + to] - deep[i] : 0) ? d : to), 0);
    }
  }
  const room = new Uint8Array(rw * rh * 2);
  for (let y = 0, i = 0; y < rh; y++) for (let x = 0; x < rw; x++, i++) {
    let flat = mouth[i];
    for (const [sx, sy, r, k] of STEEP) flat *= 1 - k * Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / (r * r));
    room[i * 2] = Math.min(255, Math.sqrt(wide[i] / 64) * 255); room[i * 2 + 1] = flat * 255;
  }

  // Depth in feet: a bed that falls away from the shore, with the channels cut into it.
  const depth = new Float32Array(CW * CH), home = new Float32Array(CW * CH);
  for (let i = 0; i < depth.length; i++) { const d = Math.max(0, far[i]); depth[i] = 3 + 13 * (1 - Math.exp(-d / 12)) + 9 * (1 - Math.exp(-d / 60)); home[i] = 1 - who[i]; }
  for (const [deep, half, pts] of CHANNELS) for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    if (!wet[i]) continue;
    let c = 1e9;
    for (let k = 0; k + 3 < pts.length; k += 2) c = Math.min(c, toSeg(x * 2 + 1, y * 2 + 1, pts[k], pts[k + 1], pts[k + 2], pts[k + 3]));
    depth[i] += Math.max(0, deep - depth[i]) * Math.exp(-c / (half * half));
  }
  soften(depth, wet, 2, CW, CH); soften(home, wet, 4, CW, CH);
  for (const v of [depth, home, tidal]) spread(v, wet.slice(), CW, CH, 4);

  const slow = new Uint16Array(CW * CH * 4);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    slow[i * 4] = half(far[i]); slow[i * 4 + 1] = half(depth[i]);
    slow[i * 4 + 2] = half(tidal[i]); slow[i * 4 + 3] = half(home[i]);
  }
  return { fine, fw, fh, slow, cw: CW, ch: CH, room, rw, rh };
}

if ("WorkerGlobalScope" in globalThis) onmessage = (e: MessageEvent<{ paths: string[]; neighbours: number }>) => {
  // Starting the graphics driver holds up whoever asks first. Ask here, where nobody is waiting,
  // and the page's own request a moment later is quick.
  try { new OffscreenCanvas(1, 1).getContext("webgl2")?.flush(); } catch { /* the page will find out */ }
  const f = measure(e.data.paths, e.data.neighbours);
  (postMessage as (m: unknown, t: Transferable[]) => void)(f, [f.fine.buffer, f.slow.buffer, f.room.buffer]);
};
