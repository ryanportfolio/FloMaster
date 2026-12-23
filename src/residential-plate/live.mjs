// The live plate: one canvas pinned to the window, one program, one block of lines.
// Scrolling says where the picture should go; it travels there at its own slow speed. From
// the first scroll on the drawing also drifts a little. The water has its own clock: it runs from the
// start, scrolling or not, and its front runs on through the pipes while the picture rests. The reader
// can pause both.
import { layout } from "./plan.mjs";
import { plan } from "./trip.mjs";
import { drop } from "./drop.mjs";
import { FLOATS, write } from "./segment.mjs";
import { FRAG, VERT } from "./shaders.mjs";
import { WATER_FLOATS, WATER_FRAG, WATER_VERT, ribbon } from "./water.mjs";

const NAMES = ["cam", "view", "drop", "path", "ink", "text", "calm", "lamp", "part", "show", "near", "fade"], WET = ["cam", "view", "run", "text", "calm", "lamp", "show", "near", "fade"];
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

// The lines are cut in a dedicated worker chunk, so the main thread never downloads or parses
// the house geometry generator.
const cut = (workerUrl, tall, signal) => new Promise((ok, no) => {
  const w = new Worker(workerUrl, { type: "module" });
  signal.addEventListener("abort", () => { w.terminate(); no(Error("plate no longer needed")); }, { once: true });
  w.onmessage = ({ data }) => { w.terminate(); ok(data); };
  w.onerror = () => { w.terminate(); no(Error("plate worker failed")); };
  w.postMessage(tall);
});

export async function pressPlate(root, spring, fallback) {
  const canvas = root.querySelector("canvas"), workerUrl = root.dataset.worker, reduce = matchMedia("(prefers-reduced-motion: reduce)"), forced = matchMedia("(forced-colors: active)");
  if (!spring || !canvas || !workerUrl || reduce.matches || forced.matches || typeof Worker !== "function") return fallback(root);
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
    [program, water, sheet] = await Promise.all([build(gl, VERT, FRAG).then(async (p) => [p, await build(gl, WATER_VERT, WATER_FRAG)]), cut(workerUrl, phone, job.signal)]).then(([p, s]) => [...p, s]);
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

  let l = layout(phone), w = 0, h = 0, ratio = 1, top = 0, extent = 0, trip = null, blocks = [], head = 0, weights = new Float32Array(48);
  let scroll = -spring.y.get(), reveal = 0, born = 0, fronts = [], views = [], filling = false, front = 0, flow = 0, paused = false, clock = 0, sway = 0, drift = 0, raf = 0, last = 0, ticked = -1, seen = true, drawn = false, spot = { x: 0, y: 0, p: 0, place: "street" };
  // The picture's own journey, in px of picture travel: where it is, its speed, the resting place it
  // is heading for and since when. old: the view it is melting away from, k from 0 to 1.
  let c = -1, speed = 0, stop1 = -1, turned = 0, way = 1, chapter = 0, met = 0, since = 0, old = null, begun = false;
  const api = (window.oneDrop = { frames: 0, at: () => ({ ...spot, c, speed, busy: !!old || filling || speed !== 0 }) });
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
    const { stops, chapters, pace } = trip, goal = goalNow(), left = goal - c, gain = pace / 1.4;
    // The reader is in another chapter and too far ahead to follow on foot: the picture melts into the
    // view just before that chapter's own, and the last stretch runs at the same slow speed. Rushing
    // past a chapter does not count.
    if (old) {
      old.c = Math.min(stops.at(-1).c, Math.max(0, old.c + old.speed * dt));
      old.k += dt / 2.4;
      if (old.k >= 1) old = null;
    } else if (Math.abs(left) > pace * 5.5 && !met && now - since > 300 && chapters.findLastIndex((k, i) => !i || c >= k.c - pace) !== chapter) {
      const side = Math.sign(left), scene = chapters[chapter].c;
      old = { c, speed, k: 0 };
      met = side;
      speed = side * pace * 0.7;
      c = (side > 0 ? scene : Math.max(goal, scene)) - side * pace * 1.6;
    }
    reveal = Math.min(1, reveal + dt / 0.9);
    const rest = goal - c, want = Math.sign(rest) * Math.min(pace, Math.sqrt(1.6 * gain * Math.abs(rest)));
    speed += Math.max(-gain * dt, Math.min(gain * dt, want - speed));
    if (Math.abs(goal - c) < 0.4 && Math.abs(speed) < pace * 0.08) { c = goal; speed = 0; } else c += speed * dt;
    c = Math.min(stops.at(-1).c, Math.max(0, c));
  }
  const pause = root.querySelector(".plate-pause");
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.setAttribute("aria-pressed", String(paused));
    wake();
  }, on);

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
    pause.style.top = `${foot - 56}px`;
    const copy = rel(root.querySelector(".mouth-copy")), acts = rel(root.querySelector(".mouth-actions")), fee = rel(root.querySelector(".estimate")), order = rel(root.querySelector(".order-lines"));
    const title = root.querySelector(".last-order h2 .cut-letter"), rows = [...title.getClientRects()], half = title.getBoundingClientRect();
    order.top = half.top - off;
    order.bottom = rel(root.querySelector(".order-foot")).bottom;
    // The last heading's first line is short; on a phone the picture may stand beside it.
    order.free = phone && rows.length > 1 ? (half.top + half.bottom) / 2 - off - 4 : order.top;
    const short = rows[0].right + 6;
    const services = [...root.querySelectorAll("[data-service]")].map((a) => { const r = rel(a.querySelector(".account-head")), b = rel(a.querySelector(".account-body")), left = Math.min(r.left, b.left), right = Math.max(r.right, b.right); return { left, right, top: r.top, bottom: b.bottom, side: phone || left + right < w ? -1 : 1 }; });
    const was = trip?.marks;
    trip = plan(l, { w, h, lead: top, head, foot, blocks: { actions: acts.bottom, fee, services, order } });
    // Same place in the new trip; a phone's address bar coming and going must not move the picture.
    // Both trips have the same views in the same order, so it keeps its place between the same two.
    if (was && c >= 0) {
      const same = (c) => { const i = Math.min(was.length - 2, Math.max(0, was.findLastIndex((m) => m <= c + 1e-6))), part = (c - was[i]) / (was[i + 1] - was[i] || 1); return trip.marks[i] + part * (trip.marks[i + 1] - trip.marks[i]); };
      c = same(c);
      for (const e of [...views, old]) if (e) e.c = same(e.c);
    } else c = -1;
    stop1 = Math.min(stop1, trip.stops.length - 1);
    speed = Math.min(trip.pace, Math.max(-trip.pace, speed));
    // Quiet fields: each block of words, out to the nearer edge of the sheet.
    // The first screen's words are two fields: the wide headline and the shorter lines under it. They
    // overlap, so the drawing cannot rise along the line where they meet.
    const line = rel(root.querySelector(".mouth h1")), under = Math.max(acts.left + 1, ...[...root.querySelectorAll(".mouth-actions a, .mouth-sub")].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; })) + 8;
    blocks = [{ ...copy, bottom: line.bottom }, { top: copy.top, bottom: copy.bottom, right: Math.min(under, copy.right) }, fee, ...services, ...(order.free > order.top ? [{ top: order.top, bottom: order.bottom, right: Math.min(short, order.right) }] : []), { ...order, top: order.free }].map((b) => ((b.side ?? -1) < 0 ? [-1e4, b.top, b.right, b.bottom] : [b.left, b.top, 1e4, b.bottom]));
  }

  function frame(now) {
    if (stop.signal.aborted || !trip || document.hidden || !seen || gl.isContextLost()) return;
    const y = scroll - top, hold = Math.min(Math.max(0, y), Math.max(0, extent - h));
    aim(hold, now);
    if (c < 0) c = trip.stops[stop1].c;
    const v = trip.pose(trip.at(c), hold);
    canvas.style.transform = pause.style.transform = `translate3d(0,${hold}px,0)`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (phone) {
      // The pipe beside the words follows the trip; every picture on the screen stands in its own gap.
      const pics = seenNow(hold);
      melt(v, (p, k) => paint(p, pics, hold, -112, reveal, k), hold);
      gl.enable(gl.SCISSOR_TEST);
      for (const o of pics) {
        const p = trip.pose(trip.at(views[o.i].c), hold), q = l.point((p.s = fronts[o.i]));
        p.x = w / 2 + (q[0] - p.cx) * p.z;
        p.y = h / 2 - (q[1] - p.cy) * p.z;
        p.at = q;
        gl.scissor(0, Math.round((h - o.bottom - 40) * ratio), canvas.width, Math.round((o.bottom - o.top + 80) * ratio));
        paint(p, [o], hold, 0.01, born, 1);
      }
      gl.disable(gl.SCISSOR_TEST);
    } else melt(v, (p, k) => paint(p, p.show.slice(0, 2), hold, 1e5, reveal, k), hold);
    spot = { x: v.x, y: v.y + hold - y, p: v.s / l.S.end, place: l.place(v.s) };
    api.frames++;
    if (!drawn) { drawn = true; pause.hidden = false; root.classList.add("impressed"); }
  }
  // Two views at once while one melts into the other, so the page never goes dark in between.
  function melt(v, draw, hold) {
    const k = old ? old.k * old.k * (3 - 2 * old.k) : 1;
    if (old) draw(trip.pose(trip.at(old.c), hold), 1 - k);
    draw(v, k);
  }
  // The pictures on the screen. One that has not been seen yet stands where the trip is.
  function seenNow(hold) {
    const s = trip.pose(trip.at(c), hold).s;
    return trip.pictures.map((o, i) => ({ ...o, i, top: o.top - hold, bottom: o.bottom - hold, goal: Math.min(o.b, Math.max(o.a, s)), aim: Math.min(trip.to(o.to), Math.max(trip.to(o.from), c)) })).filter((o) => { const on = o.bottom > 0 && o.top < h; if (!on || !views[o.i]) { fronts[o.i] = o.goal; views[o.i] = { c: o.aim, speed: 0 }; } return on; }).slice(0, 3);
  }
  // A picture on the screen moves and fills at the calm speed too, also when the trip has jumped.
  function fill(dt) {
    filling = false;
    if (!phone) return;
    const hold = Math.min(Math.max(0, scroll - top), Math.max(0, extent - h));
    const gain = trip.pace / 1.4;
    for (const o of seenNow(hold)) {
      const e = views[o.i], far = o.aim - e.c;
      if (Math.abs(far) <= trip.pace * dt * 1.5 + 0.5) { e.c = o.aim; e.speed = 0; }
      else { e.speed += Math.max(-gain * dt, Math.min(gain * dt, Math.sign(far) * Math.min(trip.pace, Math.sqrt(1.6 * gain * Math.abs(far))) - e.speed)); e.c += e.speed * dt; filling = true; }
      const left = o.goal - fronts[o.i], go = Math.max(trip.pace / trip.pose(o.to, hold).z, Math.abs(left) / 3) * dt;
      if (Math.abs(left) <= go) fronts[o.i] = o.goal; else { fronts[o.i] += Math.sign(left) * go; filling = true; }
    }
  }

  // One view of the drawing. shown: its open pictures; near: how far the front of the water lights its
  // pipe (negative: only outside the open pictures).
  function paint(v, shown, hold, near, reveal, fade) {
    // The drawing is never quite still: it drifts about 2 px a second, on its own.
    const reach = phone ? 6 : 14;
    v.cx += (reach * Math.sin(drift / 7)) / v.z;
    v.cy += (reach * 0.7 * Math.sin(drift / 9.3)) / v.z;
    // Beside the words of a phone there is room for the pipe only: what lies mostly outside a
    // picture is left out there.
    const keep = (name) => shown.reduce((a, o) => (near > 0 && o.keep.includes(name) ? Math.max(a, o.on) : a), 0);
    sheet.parts.forEach(({ name, box }, i) => {
      if (i < 2 || !phone) { weights[i] = 1; return; }
      const X0 = w / 2 + (box[0] - v.cx) * v.z, X1 = w / 2 + (box[2] - v.cx) * v.z, Y0 = h / 2 - (box[3] - v.cy) * v.z, Y1 = h / 2 - (box[1] - v.cy) * v.z, all = (X1 - X0) * (Y1 - Y0) || 1;
      const part = (a, b, c, d) => (Math.max(0, Math.min(X1, c) - Math.max(X0, a)) * Math.max(0, Math.min(Y1, d) - Math.max(Y0, b))) / all;
      const hid = near < 0 ? 1 : 1 - shown.reduce((a, o) => Math.max(a, part(-1e4, o.top, 1e4, o.bottom)), 0);
      // A phone picture has one subject; the rest of the furniture belongs to the whole house.
      const others = 1 - Math.min(1, Math.max(0, (v.z - 12) / 8));
      weights[i] = Math.max(others * (1 - Math.min(1, Math.max(0, (hid - 0.4) / 0.3))), keep(name));
    });
    // The strap never hangs there without its tank.
    const no = (name) => sheet.parts.findIndex((p) => p.name === name);
    weights[no("strap")] = Math.min(weights[no("strap")], weights[no("expansion")]);
    // The stream, the splash and the plume.
    let n = 0;
    const o = { d: 99, flag: 4, hash: 0, ink: 0, r: 1, id: 0 };
    const strokes = [], wet = Math.max(front, v.s), tone = Math.min(1, reveal * 2) * weights[no("tub")];
    drop(l, { s: wet, z: v.z }, (pts, ink) => strokes.push([pts, ink]), clock, true);
    for (const [pts, ink] of strokes) { o.ink = ink; for (let i = 1; i < pts.length && n < LIVE; i++) write(live, bytes, n++, [pts[i - 1][0], pts[i - 1][1], pts[i - 1][2] * tone], [pts[i][0], pts[i][1], pts[i][2] * tone], o); }
    const heat = l.heat(Math.min(wet, l.S.splash)), ink = INKS.flat();
    for (let i = 0; i < 3; i++) { ink[42 + i] = COOL[i] + (HOT[i] - COOL[i]) * heat; ink[45 + i] = WHITE[i]; }
    gl.useProgram(program);
    const pitch = phone ? 3.5 : 3.9, close = Math.min(1, Math.max(0, (v.z - 14) / 26));
    gl.uniform4f(u.cam, v.cx, v.cy, v.z, (phone ? 2.1 : 2.7) * (1 + 0.28 * Math.min(1, Math.max(0, v.z - 100) / 60)));
    gl.uniform4f(u.view, w, h, ratio, pitch);
    gl.uniform4f(u.drop, v.at[0], v.at[1], 0.001, 1);
    gl.uniform4f(u.path, wet, clock, 0, reveal);
    gl.uniform3fv(u.ink, ink);
    gl.uniform1fv(u.part, weights);
    const open = [0, 1, 2].flatMap((i) => (shown[i] ? [shown[i].top, shown[i].bottom, shown[i].on, hold] : [0, 0, 0, hold]));
    gl.uniform4fv(u.show, open);
    gl.uniform1f(u.near, near);
    gl.uniform1f(u.fade, fade);
    const quiet = Array.from({ length: 10 }, (_, i) => { const b = blocks[i]; return b ? [b[0], b[1] - hold, b[2], b[3] - hold] : [1e5, 1e5, 1e5, 1e5]; }).flat();
    gl.uniform4fv(u.text, quiet);
    const calm = phone ? [14, 52, near < 0 ? 0.12 : 0, 1 - 0.14 * close] : [16, 200, 0.13, 1 - 0.3 * close];
    gl.uniform4fv(u.calm, calm);
    gl.uniform4f(u.lamp, v.x, v.y, 0.01, Math.min(w, h) * (phone ? 0.75 : 0.62));
    // The water goes down first; the lines are printed over it.
    gl.useProgram(water);
    gl.uniform4f(wu.cam, v.cx, v.cy, v.z, 0);
    gl.uniform4f(wu.view, w, h, ratio, 0);
    gl.uniform4f(wu.run, wet, clock, Math.min(1, reveal * 1.4), weights[no("tub")]);
    gl.uniform4fv(wu.text, quiet);
    gl.uniform4fv(wu.calm, calm);
    gl.uniform4f(wu.lamp, v.x, v.y, 0, 0);
    gl.uniform4fv(wu.show, open);
    gl.uniform1f(wu.near, near);
    gl.uniform1f(wu.fade, fade);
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
  }

  // Opening: the lines are cut in over a second. After a move the picture comes to rest and the water runs on.
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    ticked = now;
    if (trip && stop1 >= 0) { advance(dt, now); fill(dt); }
    born = Math.min(1, born + dt / 0.75);
    // One slow speed for the water, scrolling or not; it is only ever changed gradually.
    flow += ((paused ? 0 : 0.28) - flow) * (1 - Math.exp(-dt / 0.9));
    if (flow < 0.003 && paused) flow = 0;
    clock += dt * flow;
    // The front of the water never waits for the reader: about 70 px a second on the screen, to the end of the route.
    if (trip && c >= 0 && flow > 0) {
      const v = trip.pose(trip.at(c), 0);
      front = Math.min(l.S.end + 8, Math.max(front, v.s) + dt * (flow / 0.28) * Math.min(4, Math.max(1.2, 70 / v.z)));
    }
    sway += ((paused || !begun ? 0 : 1) - sway) * (1 - Math.exp(-dt / 0.9));
    if (sway < 0.01 && paused) sway = 0;
    drift += dt * sway;
    frame(now);
    wake();
  }
  function wake() { if (!raf && !stop.signal.aborted && !document.hidden && seen && (reveal < 1 || born < 1 || filling || flow > 0 || sway > 0 || !paused || (trip && stop1 >= 0 && c !== goalNow()))) raf = requestAnimationFrame(tick); else if (!raf) last = 0; }
  const off = spring.y.on("change", (y) => {
    // The spring creeps through its last half pixel for a second or two. Go straight to where it
    // will rest, so the plate comes to rest too.
    const goal = spring.targetY.get(), next = Math.abs(goal - y) < 0.6 ? -goal : -y;
    if (Math.abs(scroll - next) < 0.01) return;
    scroll = next;
    begun = true;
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
    pause.hidden = true;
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
      try { const next = await cut(workerUrl, narrow, job.signal); if (stop.signal.aborted || turn !== shape) return; sheet = next; } catch { if (turn === shape) end(); return; }
      phone = narrow;
      const was = Object.values(l.S);
      l = layout(phone);
      // The water keeps its place between the same two landmarks of the new route.
      const now = Object.values(l.S), i = was.findIndex((s) => front < s);
      front = i < 0 ? front - was.at(-1) + now.at(-1) : i ? now[i - 1] + ((front - was[i - 1]) * (now[i] - now[i - 1])) / (was[i] - was[i - 1]) : (front * now[0]) / was[0];
      lay();
      gl.bindBuffer(gl.ARRAY_BUFFER, lines);
      gl.bufferData(gl.ARRAY_BUFFER, sheet.data, gl.STATIC_DRAW);
      // A new drawing starts at rest where the reader is.
      speed = met = 0;
      old = null;
      reveal = born = way = 1;
      fronts = [];
      views = [];
      turned = scroll - top;
    }
    measure();
    frame(performance.now());
    // The new layout can have moved the resting place: go there.
    wake();
  };
  const watch = new ResizeObserver(resize), sight = new IntersectionObserver((all) => { const was = seen; seen = all.at(-1).isIntersecting; if (seen && !was) { frame(performance.now()); wake(); } });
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
  measure();
  if (scroll > innerHeight * 0.4) { reveal = born = 1; begun = true; }
  watch.observe(root);
  sight.observe(root);
  frame(performance.now());
  wake();
}
