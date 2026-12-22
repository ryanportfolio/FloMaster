// Turns the plate's strokes into one block of line segments for the GPU, sorted into square tiles
// and, within a tile, from coarse line sets to fine ones. A view then draws only the tiles it
// touches, and of each only the lines it has room for.
import { AFTER } from "./engrave.mjs";
import { layout } from "./plan.mjs";
import { draw } from "./house.mjs";
import { FLOATS, write } from "./segment.mjs";

export { FLOATS, write };
export const TILE = 7;

export function pack(tall) {
  const { strokes, names } = draw(layout(tall)), tiles = new Map(), parts = names.map((name) => ({ name, box: [1e9, 1e9, -1e9, -1e9] }));
  let count = 0;
  const inv2T = 0.5 / TILE;
  for (let si = 0; si < strokes.length; si++) {
    const s = strokes[si], pts = s.p, plen = pts.length, b = parts[s.id].box;
    for (let i = 0; i < plen; i++) {
      const x = pts[i][0], y = pts[i][1];
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    const top = s.flag === AFTER ? 1 : 0;
    for (let i = 1; i < plen; i++) {
      const p = pts[i - 1], q = pts[i];
      const tx = Math.floor((p[0] + q[0]) * inv2T), ty = Math.floor((p[1] + q[1]) * inv2T);
      const id = (top << 20) | ((tx + 512) << 10) | (ty + 512);
      let t = tiles.get(id);
      if (!t) tiles.set(id, (t = { top, box: [1e9, 1e9, -1e9, -1e9], list: [] }));
      const tb = t.box;
      if (p[0] < tb[0]) tb[0] = p[0]; if (q[0] < tb[0]) tb[0] = q[0];
      if (p[1] < tb[1]) tb[1] = p[1]; if (q[1] < tb[1]) tb[1] = q[1];
      if (p[0] > tb[2]) tb[2] = p[0]; if (q[0] > tb[2]) tb[2] = q[0];
      if (p[1] > tb[3]) tb[3] = p[1]; if (q[1] > tb[3]) tb[3] = q[1];
      t.list.push([p, q, s]); count++;
    }
  }
  const f = new Float32Array(count * FLOATS), b = new Uint8Array(f.buffer), index = [];
  let i = 0;
  for (const t of [...tiles.values()].sort((m, n) => m.top - n.top)) {
    t.list.sort((m, n) => n[2].d - m[2].d);
    const start = i, cuts = [];
    for (let j = 0; j < t.list.length; j++) {
      const item = t.list[j], sd = item[2].d;
      if (!cuts.length || cuts[cuts.length - 1][0] !== sd) cuts.push([sd, 0]);
      write(f, b, i++, item[0], item[1], item[2]);
      cuts[cuts.length - 1][1] = i - start;
    }
    index.push({ box: t.box, start, cuts });
  }
  return { data: f.buffer, index, parts };
}
