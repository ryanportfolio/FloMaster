// Turns the plate's strokes into one block of line segments for the GPU, sorted into square tiles
// and, within a tile, from coarse line sets to fine ones. A view then draws only the tiles it
// touches, and of each only the lines it has room for.
import { AFTER } from "./engrave.mjs";
import { layout } from "./plan.mjs";
import { draw } from "./house.mjs";

export const FLOATS = 14, TILE = 7;

export function write(f, b, i, p, q, s) {
  const o = i * FLOATS, k = o * 4;
  f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = q[0]; f[o + 3] = q[1];
  b[k + 16] = Math.min(255, p[2] * 170); b[k + 17] = Math.min(255, q[2] * 170); b[k + 18] = s.hash * 255; b[k + 19] = s.ink;
  f[o + 5] = s.d; f[o + 6] = s.flag + 8 * s.id;
  if (p.length > 5 && p[6] >= 0) { f[o + 7] = p[3] * s.r; f[o + 8] = p[4] * s.r; f[o + 9] = q[3] * s.r; f[o + 10] = q[4] * s.r; f[o + 11] = p[5] / s.r; f[o + 12] = p[6]; f[o + 13] = q[6]; } else { f[o + 7] = f[o + 8] = f[o + 9] = f[o + 10] = f[o + 11] = 0; f[o + 12] = f[o + 13] = -1; }
}

export function pack(tall) {
  const { strokes, names } = draw(layout(tall)), tiles = new Map(), parts = names.map((name) => ({ name, box: [1e9, 1e9, -1e9, -1e9] }));
  let count = 0;
  for (const s of strokes) {
    const b = parts[s.id].box;
    for (const [x, y] of s.p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    for (let i = 1; i < s.p.length; i++) {
    const p = s.p[i - 1], q = s.p[i], top = s.flag === AFTER ? 1 : 0, x = Math.floor((p[0] + q[0]) / 2 / TILE), y = Math.floor((p[1] + q[1]) / 2 / TILE), id = `${top},${x},${y}`;
    let t = tiles.get(id);
    if (!t) tiles.set(id, (t = { top, box: [1e9, 1e9, -1e9, -1e9], list: [] }));
    t.box[0] = Math.min(t.box[0], p[0], q[0]); t.box[1] = Math.min(t.box[1], p[1], q[1]); t.box[2] = Math.max(t.box[2], p[0], q[0]); t.box[3] = Math.max(t.box[3], p[1], q[1]);
    t.list.push([p, q, s]); count++;
    }
  }
  const f = new Float32Array(count * FLOATS), b = new Uint8Array(f.buffer), index = [];
  let i = 0;
  for (const t of [...tiles.values()].sort((m, n) => m.top - n.top)) {
    t.list.sort((m, n) => n[2].d - m[2].d);
    const start = i, cuts = [];
    for (const [p, q, s] of t.list) { if (!cuts.length || cuts.at(-1)[0] !== s.d) cuts.push([s.d, 0]); write(f, b, i++, p, q, s); cuts.at(-1)[1] = i - start; }
    index.push({ box: t.box, start, cuts });
  }
  return { data: f.buffer, index, parts };
}
