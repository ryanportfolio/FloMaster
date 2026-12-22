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
  const maxLen = Math.max(gw, gh), row = new Float32Array(maxLen), w = new Uint8Array(maxLen);
  for (let pass = 0; pass < 2; pass++) {
    // Horizontal pass
    for (let j = 0; j < gh; j++) {
      const o = j * gw;
      for (let i = 0; i < gw; i++) { row[i] = v[o + i]; w[i] = on[o + i]; }
      let sum = 0, cnt = 0;
      for (let i = -r; i < gw; i++) {
        const a = i + r, z = i - r - 1;
        if (a < gw && w[a]) { sum += row[a]; cnt++; }
        if (z >= 0 && w[z]) { sum -= row[z]; cnt--; }
        if (i >= 0 && cnt) v[o + i] = sum / cnt;
      }
    }
    // Vertical pass
    for (let j = 0; j < gw; j++) {
      for (let i = 0; i < gh; i++) { const idx = i * gw + j; row[i] = v[idx]; w[i] = on[idx]; }
      let sum = 0, cnt = 0;
      for (let i = -r; i < gh; i++) {
        const a = i + r, z = i - r - 1;
        if (a < gh && w[a]) { sum += row[a]; cnt++; }
        if (z >= 0 && w[z]) { sum -= row[z]; cnt--; }
        if (i >= 0 && cnt) v[i * gw + j] = sum / cnt;
      }
    }
  }
}

// Carries values a few cells onto the land, so reading between cells at the shore stays true.
function spread(v: Float32Array, on: Uint8Array, gw: number, gh: number, times: number) {
  const size = gw * gh;
  let curIdx = new Int32Array(size), nxtIdx = new Int32Array(size);
  const addVal = new Float32Array(size), queued = new Uint8Array(size);
  let len = 0;
  // Pass 1: find all land pixels adjacent to water.
  for (let y = 1; y < gh - 1; y++) {
    const row = y * gw;
    for (let x = 1; x < gw - 1; x++) {
      const i = row + x;
      if (on[i]) continue;
      let s = 0, c = 0;
      let k = i - 1; if (on[k]) { s += v[k]; c++; }
      k = i + 1; if (on[k]) { s += v[k]; c++; }
      k = i - gw; if (on[k]) { s += v[k]; c++; }
      k = i + gw; if (on[k]) { s += v[k]; c++; }
      k = i - gw - 1; if (on[k]) { s += v[k]; c++; }
      k = i - gw + 1; if (on[k]) { s += v[k]; c++; }
      k = i + gw - 1; if (on[k]) { s += v[k]; c++; }
      k = i + gw + 1; if (on[k]) { s += v[k]; c++; }
      if (c) { curIdx[len] = i; addVal[len++] = s / c; }
    }
  }
  for (let k = 0; k < len; k++) { const idx = curIdx[k]; v[idx] = addVal[k]; on[idx] = 1; }
  // Subsequent passes: only neighbors of pixels added in the previous pass can become eligible.
  for (let n = 1; n < times && len > 0; n++) {
    let candLen = 0;
    for (let k = 0; k < len; k++) {
      const i = curIdx[k];
      const n0 = i - 1, n1 = i + 1, n2 = i - gw, n3 = i + gw, n4 = i - gw - 1, n5 = i - gw + 1, n6 = i + gw - 1, n7 = i + gw + 1;
      if (!on[n0] && !queued[n0]) { queued[n0] = 1; nxtIdx[candLen++] = n0; }
      if (!on[n1] && !queued[n1]) { queued[n1] = 1; nxtIdx[candLen++] = n1; }
      if (!on[n2] && !queued[n2]) { queued[n2] = 1; nxtIdx[candLen++] = n2; }
      if (!on[n3] && !queued[n3]) { queued[n3] = 1; nxtIdx[candLen++] = n3; }
      if (!on[n4] && !queued[n4]) { queued[n4] = 1; nxtIdx[candLen++] = n4; }
      if (!on[n5] && !queued[n5]) { queued[n5] = 1; nxtIdx[candLen++] = n5; }
      if (!on[n6] && !queued[n6]) { queued[n6] = 1; nxtIdx[candLen++] = n6; }
      if (!on[n7] && !queued[n7]) { queued[n7] = 1; nxtIdx[candLen++] = n7; }
    }
    let nextLen = 0;
    for (let m = 0; m < candLen; m++) {
      const i = nxtIdx[m];
      queued[i] = 0;
      const y = (i / gw) | 0, x = i - y * gw;
      if (x <= 0 || x >= gw - 1 || y <= 0 || y >= gh - 1) continue;
      let s = 0, c = 0;
      let k = i - 1; if (on[k]) { s += v[k]; c++; }
      k = i + 1; if (on[k]) { s += v[k]; c++; }
      k = i - gw; if (on[k]) { s += v[k]; c++; }
      k = i + gw; if (on[k]) { s += v[k]; c++; }
      k = i - gw - 1; if (on[k]) { s += v[k]; c++; }
      k = i - gw + 1; if (on[k]) { s += v[k]; c++; }
      k = i + gw - 1; if (on[k]) { s += v[k]; c++; }
      k = i + gw + 1; if (on[k]) { s += v[k]; c++; }
      if (c) { curIdx[nextLen] = i; addVal[nextLen++] = s / c; }
    }
    for (let k = 0; k < nextLen; k++) { const idx = curIdx[k]; v[idx] = addVal[k]; on[idx] = 1; }
    len = nextLen;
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
  const NEAR2 = NEAR * NEAR, FAR2 = FAR * FAR;
  const near = new Float32Array(fw * fh).fill(NEAR2), far = new Float32Array(CW * CH).fill(FAR2), who = new Uint8Array(CW * CH);
  const segCount = own.length;
  // Precompute segment geometry into flat typed arrays + 32-unit spatial grid for exact far distance.
  const segInvL = new Float32Array(segCount);
  const GCELL = 16, GW = Math.ceil(W / GCELL) + 1, GH = Math.ceil(H / GCELL) + 1;
  const buckets: number[][] = Array.from({ length: GW * GH }, () => []);
  for (let s = 0; s < segCount; s++) {
    const ax = segs[s * 4], ay = segs[s * 4 + 1], bx = segs[s * 4 + 2], by = segs[s * 4 + 3];
    const dx = bx - ax, dy = by - ay, invL = dx * dx + dy * dy ? 1 / (dx * dx + dy * dy) : 0;
    segInvL[s] = invL;
    const minX = ax < bx ? ax : bx, maxX = ax > bx ? ax : bx, minY = ay < by ? ay : by, maxY = ay > by ? ay : by;
    // Register segment in every 32-unit grid cell its AABB overlaps.
    const gx0 = Math.max(0, Math.min(GW - 1, (minX / GCELL) | 0)), gx1 = Math.max(0, Math.min(GW - 1, (maxX / GCELL) | 0));
    const gy0 = Math.max(0, Math.min(GH - 1, (minY / GCELL) | 0)), gy1 = Math.max(0, Math.min(GH - 1, (maxY / GCELL) | 0));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) buckets[gy * GW + gx].push(s);
    // Fine grid (near, reach = 12)
    const x0 = Math.max(0, Math.ceil((minX - NEAR) * FINE)), x1 = Math.min(fw - 1, Math.floor((maxX + NEAR) * FINE));
    const y0 = Math.max(0, Math.ceil((minY - NEAR) * FINE)), y1 = Math.min(fh - 1, Math.floor((maxY + NEAR) * FINE));
    for (let y = y0; y <= y1; y++) {
      const wy = y * 0.5, dy0 = wy < minY ? minY - wy : wy > maxY ? wy - maxY : 0, dy02 = dy0 * dy0;
      if (dy02 >= NEAR2) continue;
      const row = y * fw;
      for (let x = x0, i = row + x0; x <= x1; x++, i++) {
        const cur = near[i];
        if (dy02 >= cur) continue;
        const wx = x * 0.5, rx = wx - ax, ry = wy - ay;
        let t = (rx * dx + ry * dy) * invL;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const px = rx - t * dx, py = ry - t * dy, d = px * px + py * py;
        if (d < cur) near[i] = d;
      }
    }
  }
  // Exact far distance + owner via expanding spatial-grid rings (stops as soon as ring lower bound >= best).
  const maxRing = Math.ceil(FAR / GCELL);
  for (let y = 0; y < CH; y++) {
    const wy = y * 2 + 1, cy = (wy / GCELL) | 0, row = y * CW;
    for (let x = 0; x < CW; x++) {
      const wx = x * 2 + 1, cx = (wx / GCELL) | 0;
      let best = FAR2, bestIdx = 1e9, bestOwn = 0;
      for (let r = 0; r <= maxRing; r++) {
        if (r > 0) {
          const minDist = (r - 1) * GCELL;
          if (minDist * minDist >= best) break;
        }
        const gx0 = Math.max(0, cx - r), gx1 = Math.min(GW - 1, cx + r);
        const gy0 = Math.max(0, cy - r), gy1 = Math.min(GH - 1, cy + r);
        for (let gy = gy0; gy <= gy1; gy++) {
          const by0 = gy * GCELL, by1 = by0 + GCELL;
          const dyB = wy < by0 ? by0 - wy : wy > by1 ? wy - by1 : 0, dyB2 = dyB * dyB;
          if (dyB2 >= best) continue;
          const isEdgeY = gy === cy - r || gy === cy + r;
          for (let gx = gx0; gx <= gx1; gx++) {
            if (!isEdgeY && gx !== cx - r && gx !== cx + r) continue;
            const list = buckets[gy * GW + gx];
            if (!list.length) continue;
            const bx0 = gx * GCELL, bx1 = bx0 + GCELL;
            const dxB = wx < bx0 ? bx0 - wx : wx > bx1 ? wx - bx1 : 0;
            if (dxB * dxB + dyB2 >= best) continue;
            for (let k = 0; k < list.length; k++) {
              const s = list[k];
              const o = s * 4, ax = segs[o], ay = segs[o + 1], dx = segs[o + 2] - ax, dy = segs[o + 3] - ay;
              const rx = wx - ax, ry = wy - ay;
              let t = (rx * dx + ry * dy) * segInvL[s];
              if (t < 0) t = 0; else if (t > 1) t = 1;
              const px = rx - t * dx, py = ry - t * dy, d = px * px + py * py;
              const df = Math.fround(d);
              if (df < best || (df === best && s < bestIdx)) { best = df; bestIdx = s; bestOwn = own[s]; }
            }
          }
        }
      }
      const i = row + x;
      far[i] = best;
      if (best < FAR2) who[i] = bestOwn;
    }
  }
  const fine = new Uint16Array(fw * fh);
  const HALF_POS_NEAR = half(NEAR), HALF_NEG_NEAR = half(-NEAR);
  for (let i = 0; i < near.length; i++) {
    const v = near[i];
    if (v === NEAR2) {
      if (land[i]) { near[i] = -NEAR; fine[i] = HALF_NEG_NEAR; }
      else { near[i] = NEAR; fine[i] = HALF_POS_NEAR; }
    } else {
      const d = land[i] ? -Math.sqrt(v) : Math.sqrt(v);
      near[i] = d;
      fine[i] = half(d);
    }
  }

  // What the tide reaches, from the open ocean inward.
  const salt = new Uint8Array(fw * fh), todo = new Int32Array(fw * fh);
  let top = 0;
  const startIdx = 300 * fw + fw - 1;
  salt[startIdx] = 1;
  todo[top++] = startIdx;
  const SOUND_ROW = 1465 * fw; // sound() is only true when y >= 732.5 (i.e. fy >= 1465)
  while (top > 0) {
    const i = todo[--top];
    if (i < SOUND_ROW) {
      const y = (i / fw) | 0, x = i - y * fw;
      if (x > 0 && !salt[i - 1] && !land[i - 1]) { salt[i - 1] = 1; todo[top++] = i - 1; }
      if (x < fw - 1 && !salt[i + 1] && !land[i + 1]) { salt[i + 1] = 1; todo[top++] = i + 1; }
      if (y > 0 && !salt[i - fw] && !land[i - fw]) { salt[i - fw] = 1; todo[top++] = i - fw; }
      if (y < fh - 1 && !salt[i + fw] && !land[i + fw]) {
        if (y + 1 < 1465 || !sound(x * 0.5, (y + 1) * 0.5)) { salt[i + fw] = 1; todo[top++] = i + fw; }
      }
    } else {
      const y = (i / fw) | 0, x = i - y * fw;
      if (x > 0 && !salt[i - 1] && !land[i - 1] && !sound((x - 1) * 0.5, y * 0.5)) { salt[i - 1] = 1; todo[top++] = i - 1; }
      if (x < fw - 1 && !salt[i + 1] && !land[i + 1] && !sound((x + 1) * 0.5, y * 0.5)) { salt[i + 1] = 1; todo[top++] = i + 1; }
      if (y > 0 && !salt[i - fw] && !land[i - fw] && !sound(x * 0.5, (y - 1) * 0.5)) { salt[i - fw] = 1; todo[top++] = i - fw; }
      if (y < fh - 1 && !salt[i + fw] && !land[i + fw] && !sound(x * 0.5, (y + 1) * 0.5)) { salt[i + fw] = 1; todo[top++] = i + fw; }
    }
  }

  // Which coarse cells hold water: any sample inside will do, so narrow rivers stay joined up.
  const wet = new Uint8Array(CW * CH), tidal = new Float32Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    far[i] = Math.sqrt(far[i]);
    if (land[Math.min(fh - 1, y * 4 + 2) * fw + x * 4 + 2]) far[i] = -far[i];
    const yEnd = Math.min(fh - 1, y * 4 + 4);
    let isWet = 0, isTidal = 0;
    for (let fy = y * 4; fy <= yEnd; fy++) {
      const base = fy * fw + x * 4;
      for (let u = 0; u <= 4; u++) {
        const k = base + u;
        if (near[k] > 0.15) isWet = 1;
        if (salt[k]) isTidal = 1;
      }
      if (isWet && isTidal) break;
    }
    wet[i] = isWet;
    if (isTidal) tidal[i] = 1;
  }

  // Half-width of the water around each point: climb straight away from the shore until the climb
  // flattens out, which is the middle of this water, and take the distance there.
  const rw = W, rh = H, deep = new Float32Array(rw * rh), wide = new Float32Array(rw * rh), sea = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    const fy = (y * 2 + 1) * fw, rRow = y * rw;
    for (let x = 0; x < rw; x++) {
      // Cell centres sit on every other fine sample.
      const i = rRow + x, n = near[fy + x * 2 + 1];
      if (n >= NEAR - 0.1) {
        const px = x > 0 ? (x - 0.5) * 0.5 : 0, py = y > 0 ? (y - 0.5) * 0.5 : 0;
        const a = Math.min(CW - 2, px | 0), b = Math.min(CH - 2, py | 0), u = px - a, v = py - b, k = b * CW + a;
        const interp = (far[k] * (1 - u) + far[k + 1] * u) * (1 - v) + (far[k + CW] * (1 - u) + far[k + CW + 1] * u) * v;
        deep[i] = interp > NEAR ? interp : NEAR;
      } else deep[i] = n;
      if (n > 0) sea[i] = 1;
    }
  }
  const INV_SQRT2 = Math.SQRT1_2;
  const trail = new Int32Array(4096);
  const maxInner = rw * (rh - 1);
  for (let s = 0; s < deep.length; s++) if (sea[s] && !wide[s]) {
    let i = s, tLen = 0;
    for (;;) {
      trail[tLen++] = i;
      let to = -1, best = 0.62;
      const x = i % rw;
      if (x > 0 && x < rw - 1 && i >= rw && i < maxInner) {
        const di = deep[i];
        let g = deep[i + 1] - di; if (g > best) { best = g; to = i + 1; }
        g = deep[i - 1] - di; if (g > best) { best = g; to = i - 1; }
        g = deep[i + rw] - di; if (g > best) { best = g; to = i + rw; }
        g = deep[i - rw] - di; if (g > best) { best = g; to = i - rw; }
        g = (deep[i + rw + 1] - di) * INV_SQRT2; if (g > best) { best = g; to = i + rw + 1; }
        g = (deep[i + rw - 1] - di) * INV_SQRT2; if (g > best) { best = g; to = i + rw - 1; }
        g = (deep[i - rw + 1] - di) * INV_SQRT2; if (g > best) { best = g; to = i - rw + 1; }
        g = (deep[i - rw - 1] - di) * INV_SQRT2; if (g > best) { best = g; to = i - rw - 1; }
      }
      if (to < 0) { wide[i] = deep[i] > 0.3 ? deep[i] : 0.3; break; }
      i = to;
      if (wide[i]) break;
    }
    const wv = wide[i];
    for (let k = 0; k < tLen; k++) wide[trail[k]] = wv;
  }

  soften(wide, sea, 1, rw, rh); spread(wide, sea, rw, rh, 4);
  // A creek keeps its way out across the beach: from its mouth a channel follows the deepening water.
  const DIRS = [1, -1, rw, -rw, rw + 1, rw - 1, 1 - rw, -1 - rw].map((o, k) => [o, k < 4 ? 1 : Math.SQRT2]);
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
  // Apply STEEP bank attenuation only within each circle's non-zero radius (exp(-16) < 1.2e-7).
  for (const [sx, sy, r, k] of STEEP) {
    const lim = Math.ceil(r * 4), invR2 = 1 / (r * r);
    const x0 = Math.max(0, Math.floor(sx - lim)), x1 = Math.min(rw - 1, Math.ceil(sx + lim));
    const y0 = Math.max(0, Math.floor(sy - lim)), y1 = Math.min(rh - 1, Math.ceil(sy + lim));
    for (let y = y0; y <= y1; y++) {
      const dy2 = (y - sy) * (y - sy), row = y * rw;
      for (let x = x0; x <= x1; x++) {
        const d2 = (x - sx) * (x - sx) + dy2;
        if (d2 * invR2 < 16) mouth[row + x] *= 1 - k * Math.exp(-d2 * invR2);
      }
    }
  }
  const room = new Uint8Array(rw * rh * 2);
  const inv64 = 1 / 64;
  for (let i = 0; i < rw * rh; i++) {
    const wv = Math.sqrt(wide[i] * inv64) * 255;
    room[i * 2] = wv > 255 ? 255 : wv;
    room[i * 2 + 1] = mouth[i] * 255;
  }

  // Depth in feet: a bed that falls away from the shore, with the channels cut into it.
  const depth = new Float32Array(CW * CH), home = new Float32Array(CW * CH);
  for (let i = 0; i < depth.length; i++) { const d = far[i] > 0 ? far[i] : 0; depth[i] = 3 + 13 * (1 - Math.exp(-d / 12)) + 9 * (1 - Math.exp(-d / 60)); home[i] = 1 - who[i]; }
  for (const [deep, halfW, pts] of CHANNELS) {
    const reach = halfW * 4, invH2 = 1 / (halfW * halfW);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let k = 0; k < pts.length; k += 2) {
      if (pts[k] < minX) minX = pts[k]; if (pts[k] > maxX) maxX = pts[k];
      if (pts[k + 1] < minY) minY = pts[k + 1]; if (pts[k + 1] > maxY) maxY = pts[k + 1];
    }
    const x0 = Math.max(0, Math.floor((minX - reach - 1) * 0.5)), x1 = Math.min(CW - 1, Math.ceil((maxX + reach - 1) * 0.5));
    const y0 = Math.max(0, Math.floor((minY - reach - 1) * 0.5)), y1 = Math.min(CH - 1, Math.ceil((maxY + reach - 1) * 0.5));
    for (let y = y0; y <= y1; y++) {
      const wy = y * 2 + 1, row = y * CW;
      for (let x = x0; x <= x1; x++) {
        const i = row + x;
        if (!wet[i]) continue;
        const wx = x * 2 + 1;
        let c = 1e9;
        for (let k = 0; k + 3 < pts.length; k += 2) {
          const d = toSeg(wx, wy, pts[k], pts[k + 1], pts[k + 2], pts[k + 3]);
          if (d < c) c = d;
        }
        if (c * invH2 < 16) depth[i] += Math.max(0, deep - depth[i]) * Math.exp(-c * invH2);
      }
    }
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
