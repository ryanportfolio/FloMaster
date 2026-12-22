// The live plate: one canvas pinned to the window, one program, one block of lines. Scrolling only
// says where the picture should go; it travels there at its own calm speed. A frame is drawn only
// while the page or the picture moves (or for a moment after, while the water settles).
import { layout } from "./plan.mjs";
import { labels } from "./labels.mjs";
import { plan } from "./trip.mjs";
import { drop } from "./drop.mjs";
import { FLOATS, pack, write } from "./pack.mjs";
import { FRAG, VERT } from "./shaders.mjs";
import { WATER_FLOATS, WATER_FRAG, WATER_VERT, ribbon } from "./water.mjs";

const NAMES = ["cam", "view", "drop", "path", "ink", "text", "calm", "lamp", "part", "show", "near"], WET = ["cam", "view", "run", "text", "lamp", "show", "near"];
const rgb = (h) => [16, 8, 0].map((k) => ((h >> k) & 255) / 255);
// Same order as INK in engrave.mjs, then the open water and its highlight.
const INKS = [0xd8cdb4, 0x8e9296, 0xf0a675, 0xd3cfc4, 0x6fb9e4, 0xf4fcff, 0x6d6c66, 0xffcb9c, 0xb89c78, 0xf3ecdb, 0x7fa08f, 0x4a6078, 0xe8c987, 0x8fd2f6, 0, 0].map(rgb);
const COOL = rgb(0xa9e2ff), HOT = rgb(0xffd3a0), WHITE = [1, 1, 1];
const LIVE = 9000;

const wait = () => new Promise((ok) => setTimeout(ok, 16));
async function build(gl, vert, frag) {
  const program = gl.createProgram(), parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(program);
  if (parallel) while (!gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await wait();
  else {
    // Firefox blocks on the first question about a link, so wait for the GPU to get there first.
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 120 && !gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await wait();
    gl.deleteSync(fence);
  }
  if (gl.isContextLost() || !gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || "lines did not link");
  return program;
}

// The lines are cut in a worker (this same file, loaded a second time), so the page stays free.
if (typeof document === "undefined") self.onmessage = ({ data }) => {
  const sheet = pack(data);
  self.postMessage(sheet, [sheet.data]);
};
const cut = (tall, signal) => new Promise((ok, no) => {
  const w = new Worker(import.meta.url, { type: "module" });
  signal.addEventListener("abort", () => { w.terminate(); no(Error("plate no longer needed")); }, { once: true });
  w.onmessage = ({ data }) => { w.terminate(); ok(data); };
  w.onerror = () => { w.terminate(); no(Error("plate worker failed")); };
  w.postMessage(tall);
});

export async function pressPlate(root, spring, fallback) {
  const canvas = root.querySelector("canvas"), reduce = matchMedia("(prefers-reduced-motion: reduce)"), forced = matchMedia("(forced-colors: active)");
  if (!spring || !canvas || reduce.matches || forced.matches || typeof Worker !== "function") return fallback(root);
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "default" });
  if (!gl) return fallback(root);
  const stop = new AbortController(), on = { signal: stop.signal };
  let phone = innerWidth < 851, program, water, sheet, running = false, job = new AbortController();
  // A context lost while the lines are still being cut must end in the still drawings too.
  const end = () => {
    if (stop.signal.aborted) return;
    stop.abort();
    job.abort();
    if (running) close();
    fallback(root);
    // Hand the graphics memory back; nothing draws here again.
    if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  canvas.addEventListener("webglcontextlost", end, { ...on, once: true });
  // The reader can also ask for less motion while the plate is still loading.
  for (const q of [reduce, forced]) q.addEventListener("change", () => { if (q.matches) end(); }, on);
  try {
    [program, water, sheet] = await Promise.all([build(gl, VERT, FRAG).then(async (p) => [p, await build(gl, WATER_VERT, WATER_FRAG)]), cut(phone, job.signal)]).then(([p, s]) => [...p, s]);
  } catch (e) {
    if (!stop.signal.aborted) console.warn("Plate: still drawing kept.", e);
    return end();
  }
  if (gl.isContextLost()) end();
  if (stop.signal.aborted) return;
  const u = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(program, n)])), wu = Object.fromEntries(WET.map((n) => [n, gl.getUniformLocation(water, n)]));
  const lines = gl.createBuffer(), moving = gl.createBuffer(), live = new Float32Array(LIVE * FLOATS), bytes = new Uint8Array(live.buffer);
  gl.bindBuffer(gl.ARRAY_BUFFER, lines);
  gl.bufferData(gl.ARRAY_BUFFER, sheet.data, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, moving);
  gl.bufferData(gl.ARRAY_BUFFER, live.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // The water's ribbon keeps its own set of inputs.
  const bed = gl.createVertexArray(), banks = gl.createBuffer();
  let stream;
  gl.bindVertexArray(bed);
  gl.bindBuffer(gl.ARRAY_BUFFER, banks);
  [4, 4, 3].forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, WATER_FLOATS * 4, i * 16); });
  gl.bindVertexArray(null);
  const lay = () => { stream = ribbon(l); gl.bindBuffer(gl.ARRAY_BUFFER, banks); gl.bufferData(gl.ARRAY_BUFFER, stream.data, gl.STATIC_DRAW); };
  const from = (start) => {
    const o = start * FLOATS * 4, st = FLOATS * 4;
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, st, o);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, st, o + 16);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, st, o + 20);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, st, o + 28);
    gl.vertexAttribPointer(4, 3, gl.FLOAT, false, st, o + 44);
  };

  let l = layout(phone), w = 0, h = 0, ratio = 1, top = 0, extent = 0, trip = null, blocks = [], names = [], head = 0, weights = new Float32Array(48);
  let scroll = -spring.y.get(), reveal = 0, stir = 0, flow = 0, idle = 0, clock = 0, raf = 0, last = 0, ticked = -1, seen = true, drawn = false, spot = { x: 0, y: 0, p: 0, place: "street" };
  // The picture's own journey, in px of picture travel: where it is, its speed, the resting place it
  // is heading for, since when, and whether it is being lifted off to be set down nearer the reader.
  let c = -1, speed = 0, stop1 = -1, turned = 0, way = 1, chapter = 0, met = 0, since = 0, lift = false;
  const api = (window.oneDrop = { frames: 0, at: () => ({ ...spot, c, speed, busy: lift || speed !== 0 }) });
  // The resting place for a page height: the next one as soon as the reader sets off for it, in
  // either direction. A move back counts from 24 px, so a small one does not turn the picture round.
  function aim(y, now) {
    const s = trip.stops, last = s.length - 1;
    let i = 0;
    while (i < last - 1 && y >= s[i + 1].y) i++;
    if ((y - turned) * way > 0) turned = y;
    else if (Math.abs(y - turned) > 24) { way = -way; turned = y; }
    stop1 = i + ((y - s[i].y) / (s[i + 1].y - s[i].y) > (c < 0 ? 0.5 : way > 0 ? (phone ? 0.3 : 0.2) : phone ? 0.7 : 0.8) ? 1 : 0);
    const part = trip.chapters.findLastIndex((k) => y >= k.y);
    if (part !== chapter) { chapter = part; met = 0; since = now; }
  }
  // Where the picture is heading. After it met the reader at a chapter it does not turn back for the
  // few steps the reader still has to go.
  const goalNow = () => (met > 0 ? Math.max(trip.stops[stop1].c, trip.chapters[chapter].c) : trip.stops[stop1].c);
  // One step of the journey: up to the calm speed, along at it, and down again before the stop.
  function advance(dt, now) {
    const { stops, chapters, pace } = trip, goal = goalNow(), left = goal - c, gain = pace / 0.8;
    // The reader is in another chapter and too far ahead to follow on foot: the lines lift off and
    // are set down just before that chapter's picture, and the last stretch runs at the same speed.
    // Rushing past a chapter does not count.
    if (Math.abs(left) > pace * 4.5 && !met && now - since > 220 && chapters.findLastIndex((k, i) => !i || c >= k.c - pace) !== chapter) lift = true;
    if (lift) {
      reveal = Math.max(0, reveal - dt / 0.45);
      if (!reveal) {
        const side = Math.sign(left), scene = chapters[chapter].c;
        lift = false;
        // The reader may have come back in the meantime; then the picture stays where it is.
        if (Math.abs(left) > pace * 1.4) {
          met = side;
          speed = side * pace;
          c = (side > 0 ? scene : Math.max(goal, scene)) - speed * 1.1;
        }
      }
    } else reveal = Math.min(1, reveal + dt / 0.75);
    const want = Math.sign(left) * Math.min(pace, Math.sqrt(1.6 * gain * Math.abs(left)));
    speed += Math.max(-gain * dt, Math.min(gain * dt, want - speed));
    if (Math.abs(left) < 0.4 && Math.abs(speed) < pace * 0.08) { c = goal; speed = 0; } else c += speed * dt;
    c = Math.min(stops.at(-1).c, Math.max(0, c));
    stir = Math.max(stir, Math.abs(speed) / pace);
  }
  const plaque = root.querySelector(".plate-names");
  const tag = () => {
    plaque.replaceChildren();
    names = labels(l).map(([text, x, y, side, part, from = phone ? 24 : 40]) => { const e = document.createElement("span"); e.textContent = text; e.dataset.side = side; plaque.append(e); return { e, x, y, side, from, part: sheet.parts.findIndex((p) => p.name === part), on: false, w: 0 }; });
    for (const n of names) n.w = n.e.offsetWidth;
  };

  function measure() {
    const box = root.getBoundingClientRect(), off = box.top;
    // A minimised window has no size to plan for.
    if (box.width < 1 || innerHeight < 1) return;
    const rel = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top - off, bottom: r.bottom - off }; };
    top = off - spring.y.get();
    extent = box.height;
    w = box.width;
    h = innerHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); canvas.style.height = `${h}px`; }
    head = document.querySelector(".site-header")?.offsetHeight || 0;
    const bar = document.querySelector(".sticky-bar"), foot = h - (bar && getComputedStyle(bar).display !== "none" ? bar.offsetHeight : 0);
    const copy = rel(root.querySelector(".mouth-copy")), acts = rel(root.querySelector(".mouth-actions")), fee = rel(root.querySelector(".estimate")), order = rel(root.querySelector(".order-lines"));
    const start = rel(root.querySelector(".last-order .register")), title = root.querySelector(".last-order h2 .cut-letter"), rows = [...title.getClientRects()], half = title.getBoundingClientRect();
    order.top = start.top;
    order.bottom = rel(root.querySelector(".order-foot")).bottom;
    // The last heading's first line is short; on a phone the picture may stand beside it.
    order.free = phone && rows.length > 1 ? (half.top + half.bottom) / 2 - off - 4 : order.top;
    const short = Math.max(start.left + 190, rows[0].right) + 6;
    const services = [...root.querySelectorAll("[data-service]")].map((a) => { const r = rel(a.querySelector(".account-head")), b = rel(a.querySelector(".account-body")), left = Math.min(r.left, b.left), right = Math.max(r.right, b.right); return { left, right, top: r.top, bottom: b.bottom, side: phone || left + right < w ? -1 : 1 }; });
    const was = trip?.marks;
    trip = plan(l, { w, h, lead: top, head, foot, blocks: { actions: acts.bottom, fee, services, order } });
    // Same place in the new trip; a phone's address bar coming and going must not move the picture.
    // Both trips have the same views in the same order, so it keeps its place between the same two.
    if (was && c >= 0) {
      const i = Math.min(was.length - 2, Math.max(0, was.findLastIndex((m) => m <= c + 1e-6))), part = (c - was[i]) / (was[i + 1] - was[i] || 1);
      c = trip.marks[i] + part * (trip.marks[i + 1] - trip.marks[i]);
    } else c = -1;
    stop1 = Math.min(stop1, trip.stops.length - 1);
    speed = Math.min(trip.pace, Math.max(-trip.pace, speed));
    // Quiet fields: each block of words, out to the nearer edge of the sheet.
    // The first screen's words are two fields: the wide headline and the shorter lines under it.
    const line = rel(root.querySelector(".mouth h1")), under = Math.max(acts.left + 1, ...[...root.querySelectorAll(".mouth-actions a, .mouth-sub")].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; })) + 8;
    blocks = [{ ...copy, bottom: line.bottom }, { top: line.bottom, bottom: copy.bottom, right: under }, fee, ...services, ...(order.free > order.top ? [{ top: order.top, bottom: order.free, right: short }] : []), { ...order, top: order.free }].map((b) => ((b.side ?? -1) < 0 ? [-1e4, b.top, b.right, b.bottom] : [b.left, b.top, 1e4, b.bottom]));
  }

  // Room around the front of the water: 1 clear of the words, 0 behind them, where it is left out.
  const room = (x, y, r, hold) => blocks.reduce((a, b) => { const d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - hold - y, 0, y - b[3] + hold)), t = Math.min(1, Math.max(0, (d / r - 0.15) / 0.6)); return Math.min(a, t * t * (3 - 2 * t)); }, 1);

  function frame(now) {
    if (stop.signal.aborted || !trip || document.hidden || !seen || gl.isContextLost()) return;
    const y = scroll - top, hold = Math.min(Math.max(0, y), Math.max(0, extent - h));
    aim(hold, now);
    if (c < 0) c = trip.stops[stop1].c;
    const v = trip.pose(trip.at(c), hold);
    canvas.style.transform = plaque.style.transform = `translate3d(0,${hold}px,0)`;
    // Whole objects only: one that the words (or the edge of a picture) would cut into is left out.
    const shown = v.show, keep = (name) => shown.reduce((a, o) => (o.keep.includes(name) ? Math.max(a, o.on) : a), 0);
    sheet.parts.forEach(({ name, box }, i) => {
      if (i < 2) { weights[i] = 1; return; }
      const X0 = w / 2 + (box[0] - v.cx) * v.z, X1 = w / 2 + (box[2] - v.cx) * v.z, Y0 = h / 2 - (box[3] - v.cy) * v.z, Y1 = h / 2 - (box[1] - v.cy) * v.z, all = (X1 - X0) * (Y1 - Y0) || 1;
      const part = (a, b, c, d) => (Math.max(0, Math.min(X1, c) - Math.max(X0, a)) * Math.max(0, Math.min(Y1, d) - Math.max(Y0, b))) / all;
      let hid = 0;
      for (const b of blocks) hid += part(b[0] - 14, b[1] - hold - 14, b[2] + 14, b[3] - hold + 14);
      if (phone) hid = Math.max(hid, 1 - shown.reduce((a, o) => Math.max(a, part(-1e4, o.top, 1e4, o.bottom)), 0));
      // A phone picture has one subject; the rest of the furniture belongs to the whole house.
      const others = phone ? 1 - Math.min(1, Math.max(0, (v.z - 12) / 8)) : 1;
      weights[i] = Math.max(others * (1 - Math.min(1, Math.max(0, (hid - 0.08) / 0.14))), keep(name));
    });
    // The strap never hangs there without its tank.
    const no = (name) => sheet.parts.findIndex((p) => p.name === name);
    weights[no("strap")] = Math.min(weights[no("strap")], weights[no("expansion")]);
    // The stream, the splash and the plume.
    let n = 0;
    const o = { d: 99, flag: 4, hash: 0, ink: 0, r: 1, id: 0 };
    const strokes = [], d = drop(l, v, (pts, ink) => strokes.push([pts, ink]), clock, stir), clear = room(v.x, v.y, Math.max(8, d.r * v.z), hold), tone = clear * Math.min(1, reveal * 2) * weights[no("tub")];
    for (const [pts, ink] of strokes) { o.ink = ink; for (let i = 1; i < pts.length && n < LIVE; i++) write(live, bytes, n++, [pts[i - 1][0], pts[i - 1][1], pts[i - 1][2] * tone], [pts[i][0], pts[i][1], pts[i][2] * tone], o); }
    const heat = l.heat(v.s), ink = INKS.flat();
    for (let i = 0; i < 3; i++) { ink[42 + i] = COOL[i] + (HOT[i] - COOL[i]) * heat; ink[45 + i] = WHITE[i]; }
    gl.useProgram(program);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pitch = phone ? 3.5 : 3.9, near = Math.min(1, Math.max(0, (v.z - 14) / 26));
    gl.uniform4f(u.cam, v.cx, v.cy, v.z, (phone ? 2.1 : 2.7) * (1 + 0.28 * Math.min(1, Math.max(0, v.z - 100) / 60)));
    gl.uniform4f(u.view, w, h, ratio, pitch);
    gl.uniform4f(u.drop, v.at[0], v.at[1], 0.001, 1);
    gl.uniform4f(u.path, v.s, d.r * 2.5, 0, reveal);
    gl.uniform3fv(u.ink, ink);
    gl.uniform1fv(u.part, weights);
    const open = [0, 1].flatMap((i) => (shown[i] ? [shown[i].top, shown[i].bottom, shown[i].on, 0] : [0, 0, 0, 0]));
    gl.uniform4fv(u.show, open);
    gl.uniform1f(u.near, phone ? 112 : 1e5);
    const quiet = [...blocks].map((b) => [b[0], b[1] - hold, b[2], b[3] - hold]).sort((a, b) => Math.max(a[1] - h / 2, h / 2 - a[3]) - Math.max(b[1] - h / 2, h / 2 - b[3])).slice(0, 5).flat();
    gl.uniform4fv(u.text, quiet);
    if (phone) gl.uniform4f(u.calm, 5, 13, 9, 1 - 0.14 * near); else gl.uniform4f(u.calm, 7 + 5 * near, 12 + 52 * near, 14 + 16 * near, 1 - 0.3 * near);
    gl.uniform4f(u.lamp, v.x, v.y, 0.01, Math.min(w, h) * (phone ? 0.75 : 0.62));
    // The water goes down first; the lines are printed over it.
    gl.useProgram(water);
    gl.uniform4f(wu.cam, v.cx, v.cy, v.z, 0);
    gl.uniform4f(wu.view, w, h, ratio, 0);
    gl.uniform4f(wu.run, v.s, clock, Math.min(1, reveal * 1.4), weights[no("tub")]);
    gl.uniform4fv(wu.text, quiet);
    gl.uniform4f(wu.lamp, v.x, v.y, 0, 0);
    gl.uniform4fv(wu.show, open);
    gl.uniform1f(wu.near, phone ? 112 : 1e5);
    gl.bindVertexArray(bed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, stream.count);
    gl.drawArrays(gl.TRIANGLE_STRIP, stream.count, stream.pool);
    gl.bindVertexArray(null);
    gl.useProgram(program);
    const x0 = v.cx - w / 2 / v.z, x1 = v.cx + w / 2 / v.z, y0 = v.cy - h / 2 / v.z, y1 = v.cy + h / 2 / v.z, need = (pitch * 0.76) / v.z;
    gl.bindBuffer(gl.ARRAY_BUFFER, lines);
    for (const t of sheet.index) {
      if (t.box[0] > x1 || t.box[2] < x0 || t.box[1] > y1 || t.box[3] < y0) continue;
      let count = 0;
      for (const [size, upTo] of t.cuts) { if (size < need) break; count = upTo; }
      if (!count) continue;
      from(t.start);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    if (n) {
      gl.bindBuffer(gl.ARRAY_BUFFER, moving);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, live, 0, n * FLOATS);
      from(0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    // Part names: only at reading distance and only on bare sheet.
    for (const a of names) {
      const px = w / 2 + (a.x - v.cx) * v.z, py = h / 2 - (a.y - v.cy) * v.z, left = a.side === "l" ? px - a.w - 8 : a.side === "r" ? px + 8 : px - a.w / 2, topY = a.side === "t" ? py - 24 : a.side === "b" ? py + 4 : py - 10;
      const free = (x0, y0, x1, y1) => !blocks.some((b) => x0 < b[2] && x1 > b[0] && y0 < b[3] - hold && y1 > b[1] - hold), seenPart = a.part < 0 || weights[a.part] > 0.9;
      const framed = !phone || shown.some((o) => o.on > 0.9 && topY > o.top + 4 && topY + 20 < o.bottom - 4 && py > o.top && py < o.bottom);
      const show = v.z > a.from && seenPart && framed && px > 20 && px < w - 20 && left > 6 && left + a.w < w - 6 && topY > head + 6 && topY < h - 30 && Math.hypot(Math.max(left - v.x, 0, v.x - left - a.w), py - v.y) > d.r * v.z * 1.8 + 12 && free(left - 20, topY - 10, left + a.w + 20, topY + 30) && free(px - 40, py - 26, px + 40, py + 26);
      if (show !== a.on) { a.on = show; a.e.className = show ? "on" : ""; }
      if (show) a.e.style.transform = `translate(${left.toFixed(1)}px,${topY.toFixed(1)}px)`;
    }
    spot = { x: v.x, y: v.y + hold - y, p: v.s / l.S.end, place: l.place(v.s), clear };
    api.frames++;
    if (!drawn) { drawn = true; root.classList.add("impressed"); }
  }

  // Opening: the lines are cut in over a second. After a move the water settles, then rest.
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    ticked = now;
    stir *= Math.exp(-dt / 0.4);
    if (stir < 0.04) stir = 0;
    if (trip && stop1 >= 0) advance(dt, now);
    // The water runs on for a few seconds after the picture has arrived, then comes to rest.
    idle = speed || reveal < 1 ? 0 : idle + dt;
    flow = Math.max(0, Math.min(1, flow + (idle > 3 ? -dt / 1.2 : dt / 0.6)));
    clock += dt * flow;
    frame(now);
    wake();
  }
  function wake() { if (!raf && !stop.signal.aborted && !document.hidden && seen && (reveal < 1 || stir > 0 || flow > 0 || idle < 3 || (trip && stop1 >= 0 && c !== goalNow()))) raf = requestAnimationFrame(tick); else if (!raf) last = 0; }
  const off = spring.y.on("change", (y) => {
    // The spring creeps through its last half pixel for a second or two. Go straight to where it
    // will rest, so the plate comes to rest too.
    const goal = spring.targetY.get(), next = Math.abs(goal - y) < 0.6 ? -goal : -y;
    if (Math.abs(scroll - next) < 0.01) return;
    scroll = next;
    idle = 0;
    // One drawing per frame: when the picture is travelling too, its step comes after this one and
    // draws both. If it came first this time, draw again and let it follow from now on.
    if (raf && Math.abs(document.timeline.currentTime - ticked) > 1.5) return;
    if (raf) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    frame(performance.now());
    wake();
  });

  function close() {
    cancelAnimationFrame(raf);
    off();
    watch.disconnect();
    sight.disconnect();
    plaque.replaceChildren();
    delete window.oneDrop;
  }
  let shape = 0;
  let fresh = true;
  const resize = async () => {
    // The observer's first call only reports the size that was just measured.
    const same = fresh && w === root.getBoundingClientRect().width && extent === root.getBoundingClientRect().height && h === innerHeight;
    fresh = false;
    if (same) return;
    const narrow = innerWidth < 851, turn = ++shape;
    job.abort();
    job = new AbortController();
    if (narrow !== phone) {
      // The old drawing does not fit the new layout: clear it until the new lines are cut.
      trip = null;
      c = -1;
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const a of names) { a.on = false; a.e.className = ""; }
      try { const next = await cut(narrow, job.signal); if (stop.signal.aborted || turn !== shape) return; sheet = next; } catch { if (turn === shape) end(); return; }
      phone = narrow;
      l = layout(phone);
      lay();
      gl.bindBuffer(gl.ARRAY_BUFFER, lines);
      gl.bufferData(gl.ARRAY_BUFFER, sheet.data, gl.STATIC_DRAW);
      // A new drawing starts at rest where the reader is.
      speed = met = 0;
      lift = false;
      reveal = way = 1;
      turned = scroll - top;
      tag();
    }
    measure();
    frame(performance.now());
    // The new layout can have moved the resting place: go there.
    wake();
  };
  const watch = new ResizeObserver(resize), sight = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { frame(performance.now()); wake(); } });
  running = true;
  // A scroll sets the page's spring going in this same frame. Step behind it, so both are drawn once.
  addEventListener("scroll", () => { if (raf) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } }, { ...on, passive: true });
  addEventListener("resize", () => { if (h !== innerHeight || ratio !== Math.min(devicePixelRatio || 1, 2)) resize(); }, on);
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    raf = last = 0;
    frame(performance.now());
    wake();
  }, on);
  lay();
  tag();
  measure();
  if (scroll > innerHeight * 0.4) reveal = 1;
  watch.observe(root);
  sight.observe(root);
  frame(performance.now());
  wake();
}
