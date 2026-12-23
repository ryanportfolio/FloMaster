// The flood on the home page: water leaves the broken main, falls, lands and gathers on the floor of the
// section. This side works out where the water is; a worker owns the canvas and paints it.
import poolFrag from "./pool.frag?raw";
import streamFrag from "./stream.frag?raw";
import dropsFrag from "./drops.frag?raw";
import type { ValveButton } from "./handle";

const fullVert = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const streamVert = `#version 300 es
uniform vec3 uView;layout(location=0)in vec2 aAt;layout(location=1)in vec4 aWater;layout(location=2)in vec3 aFlow;
out vec2 vAt;out vec4 vWater;out vec3 vFlow;
void main(){vAt=aAt;vWater=aWater;vFlow=aFlow;gl_Position=vec4(aAt.x/uView.x*2.-1.,1.-aAt.y/uView.y*2.,0.,1.);}`;
const dropsVert = `#version 300 es
uniform vec3 uView;layout(location=0)in vec4 aBox;layout(location=1)in vec3 aKind;
out vec2 vQ;out vec4 vKind;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q*1.15;vKind=vec4(aKind.x,aBox.zw,aKind.y);
vec2 d=q*1.15*aBox.zw;float c=cos(aKind.z),s=sin(aKind.z);vec2 p=aBox.xy+vec2(d.x*c-d.y*s,d.x*s+d.y*c);
gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);}`;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Runs in the worker, serialised with toString(): only its arguments and worker globals are in reach.
function workerMain(sources: string[][]) {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  let gl: WebGL2RenderingContext | null = null, canvas: OffscreenCanvas;
  const progs: { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }[] = [];
  let ribbon: WebGLBuffer | null, sprites: WebGLBuffer | null, vaos: (WebGLVertexArrayObject | null)[] = [], columns = 0;
  function setup() {
    const g = gl!;
    for (const x of progs) {
      if (g.isContextLost() || !g.getProgramParameter(x.p, g.LINK_STATUS)) return post({ type: "fail", log: g.getProgramInfoLog(x.p) });
      g.useProgram(x.p);
      for (const n of ["uView", "uSurf", "uJet", "uCalm", "uEnd", "uLine", "uNoise"]) x.u[n] = g.getUniformLocation(x.p, n);
      g.uniform1i(x.u.uNoise, 0);
      g.uniform1i(x.u.uLine, 1);
    }
    const tex = (unit: number, wrap: number, filter: number) => {
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, g.createTexture());
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, wrap);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, filter);
    };
    tex(0, g.REPEAT, g.LINEAR);
    const grain = new Uint8Array(256 * 256 * 4);
    let seed = 7;
    for (let i = 0; i < grain.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; grain[i] = seed >>> 24; }
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, grain);
    tex(1, g.CLAMP_TO_EDGE, g.NEAREST);
    const attrs = (buf: WebGLBuffer | null, sizes: number[], per: number) => {
      const v = g.createVertexArray(), stride = sizes.reduce((a, b) => a + b, 0) * 4;
      g.bindVertexArray(v);
      g.bindBuffer(g.ARRAY_BUFFER, buf);
      let at = 0;
      sizes.forEach((n, i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, stride, at); g.vertexAttribDivisor(i, per); at += n * 4; });
      return v;
    };
    ribbon = g.createBuffer(); sprites = g.createBuffer();
    vaos = [g.createVertexArray(), attrs(ribbon, [2, 4, 3], 0), attrs(sprites, [4, 3], 1)];
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    post({ type: "ready" });
  }
  self.onmessage = (ev: MessageEvent) => {
    const m = ev.data;
    if (m.type === "init") {
      canvas = m.canvas;
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); post({ type: "fail", lost: true }); });
      const g = (gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }) as WebGL2RenderingContext | null);
      if (!g) return post({ type: "fail" });
      for (const pair of sources) {
        const p = g.createProgram()!;
        pair.forEach((src, i) => { const s = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
        g.linkProgram(p);
        progs.push({ p, u: {} });
      }
      g.flush();
      // Where the driver compiles in the background, wait for it instead of stalling its other work.
      const par = g.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
      if (!par) return setup();
      const poll = () => { if (g.isContextLost() || progs.every((x) => g.getProgramParameter(x.p, par.COMPLETION_STATUS_KHR))) setup(); else setTimeout(poll, 20); };
      setTimeout(poll, 20);
    } else if (m.type === "frame" && gl) {
      const g = gl, t0 = performance.now();
      if (canvas.width !== m.w || canvas.height !== m.h) { canvas.width = m.w; canvas.height = m.h; }
      g.viewport(0, 0, m.w, m.h);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      const use = (i: number) => {
        const { p, u } = progs[i];
        g.useProgram(p);
        g.bindVertexArray(vaos[i]);
        g.uniform3fv(u.uView, m.view);
        g.uniform4fv(u.uEnd, m.end);
        return u;
      };
      const u = use(0), n = m.line.length / 4;
      g.uniform4fv(u.uSurf, m.surf); g.uniform4fv(u.uJet, m.jet); g.uniform3fv(u.uCalm, m.calm);
      if (columns !== n) { columns = n; g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, n, 1, 0, g.RGBA, g.FLOAT, m.line); }
      else g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, n, 1, g.RGBA, g.FLOAT, m.line);
      g.drawArrays(g.TRIANGLES, 0, 3);
      if (m.ribbon.length) {
        use(1);
        g.bindBuffer(g.ARRAY_BUFFER, ribbon);
        g.bufferData(g.ARRAY_BUFFER, m.ribbon, g.STREAM_DRAW);
        g.drawArrays(g.TRIANGLE_STRIP, 0, m.ribbon.length / 9);
      }
      if (m.drops.length) {
        use(2);
        g.bindBuffer(g.ARRAY_BUFFER, sprites);
        g.bufferData(g.ARRAY_BUFFER, m.drops, g.STREAM_DRAW);
        g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, m.drops.length / 7);
      }
      if (m.first) { const e = g.getError(); if (e) return post({ type: "fail", log: "gl error " + e }); }
      g.finish(); // blocks only this worker, and times the drawing
      post({ type: "drawn", ms: performance.now() - t0 });
    }
  };
}

// How much water each valve lets through, 0 to 1.
const wheelFlow = (closed: number) => (closed >= 1 ? 0 : 1 - closed ** 2.6);
const leverFlow = (closed: number) => (closed * 90 >= 85 ? 0 : Math.cos(((closed * 90) / 85) * (Math.PI / 2)) ** 2);

const REST = 0.3; // what stays behind, lying still, once the rest has run off
const G = 2200, V = 300, DT = 1 / 120, NODES = 90;
interface Drop { x: number; y: number; vx: number; vy: number; r: number; kind: number; a: number }

export async function mount(host: HTMLElement) {
  const section = host.closest<HTMLElement>(".emerg")!, lip = section.querySelector("[data-lip]")!;
  const wheel = section.querySelector<ValveButton>(".vs-valve--wheel")!, lever = section.querySelector<ValveButton>(".vs-valve--lever")!;
  if (typeof wheel?.valveLean !== "function" || typeof lever?.valveLean !== "function") return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)"), forced = matchMedia("(forced-colors: active)");
  let canvas = host.querySelector("canvas")!, worker: Worker | null = null, dead = false, ready = false;
  let frames = 0, raf = 0, last = 0, seen = false, busy = false, first = true, watchdog = 0, res = 1, slow = 0, quick = 0, near = false, met = false, around = false, relit = false;
  const count = () => Object.defineProperty(canvas, "sceneFrames", { get: () => frames, configurable: true });

  // ---------- layout, measured on resize only ----------
  let W = 1, H = 1, floor = 1, lx = 0, lt = 0, lb = 0, deep = 60, strip = 24, N = 1, dx = 4;
  let line = new Float32Array(4), wave = new Float32Array(1), speed = new Float32Array(1);
  function measure() {
    const c = canvas.getBoundingClientRect();
    if (!c.width || !c.height) return;
    const marks = [...section.querySelectorAll("[data-lip]")].map((e) => e.getBoundingClientRect()).find((r) => r.height) ?? lip.getBoundingClientRect();
    W = c.width; H = c.height; floor = H;
    lx = marks.left + marks.width / 2 - c.left; lt = marks.top - c.top; lb = marks.bottom - c.top;
    const css = getComputedStyle(host);
    deep = parseFloat(css.getPropertyValue("--deep")); strip = parseFloat(css.getPropertyValue("--strip"));
    const n = clamp(Math.round(W / 4), 64, 320);
    if (n !== N || line.length !== n * 4) { N = n; line = new Float32Array(N * 4); wave = new Float32Array(N); speed = new Float32Array(N); }
    dx = W / N;
  }

  // ---------- water ----------
  let flow = 1, look = 1, least = 0.055, shutFor = 0, level = 0.3, T = 0, swell = 1, hit = 0, foam = 0, plume = 0, hitX = 0, wander = 0;
  // What left the pipe over the last second and a half, newest at `head`, and how torn it was.
  const MEM = 192, past = new Float32Array(MEM), torn = new Float32Array(MEM);
  let head = 0, poured = 1, running = 9, burst = 0, behind = 0;
  past.fill(1);
  const leaving = (ago: number, of = past) => { const i = clamp(ago / DT, 0, MEM - 2), k = Math.floor(i), a = of[(head - k + MEM) % MEM], b = of[(head - k - 1 + MEM) % MEM]; return a + (b - a) * (i - k); };
  const drops: Drop[] = [];
  let bead = -1, beadTime = 1, dripNo = 0, drip = 0.12, sprayDue = 0;
  const GAPS = [0.25, 0.4, 0.7, 1.2, 2];
  // The last drops hang longer and longer after the valve is shut.
  let seed = 11;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  const front = () => floor - 9 - level * (deep - 9);
  const depth = () => strip * (0.45 + 0.55 * Math.sqrt(level)); // a thin sheet is seen as a thinner strip
  const landing = () => front() - depth() * 0.45;
  const throwOf = (s: number) => V * (0.13 + 0.87 * s ** 0.9);
  const full = () => REST + (1 - REST) * look ** 0.6; // less water coming in holds the surface lower

  function read() {
    const a = wheel.valveClosed || 0, b = lever.valveClosed || 0;
    flow = a >= 1 || b >= 1 ? 0 : wheelFlow(a) * leverFlow(b);
    // The real flow hardly changes at first. The picture has to answer from the first degrees, so the look
    // also follows the opening itself.
    look = Math.sqrt(flow) * ((1 - a) * (1 - b)) ** 0.7;
    // Below this only drops get through. The ball closes its last degrees much faster than the gate.
    least = b > a ? 0.016 : 0.055;
  }

  function kick(x: number, force: number, wide = 14) {
    const c = x / dx, r = Math.ceil((wide * 2.5) / dx);
    for (let i = Math.max(0, Math.floor(c - r)); i <= Math.min(N - 1, c + r); i++) speed[i] += force * Math.exp(-((((i - c) * dx) / wide) ** 2));
  }

  function step() {
    T += DT;
    const dripping = flow < least;
    // The hand moves in jumps, the water behind the lip does not.
    poured = dripping && poured < 0.03 ? 0 : poured + ((dripping ? 0 : look) - poured) * (1 - Math.exp(-DT / 0.028));
    const s = poured;
    head = (head + 1) % MEM;
    past[head] = s;
    // Water that starts again comes in drops and torn pieces before it holds together.
    running = s > 0.02 ? running + DT : 0;
    torn[head] = 1 - ss(0.06, 0.3, running);
    if (s > 0.02 && running < 0.34) for (burst += DT * 62; burst > 1; burst--) {
      const v = throwOf(Math.min(1, s + 0.45 * rnd()));
      drops.push({ x: lx - 4 + 5 * rnd(), y: lb - 3 - (lb - lt) * rnd() * (0.15 + 0.6 * s), vx: v * (0.75 + 0.5 * rnd()), vy: 50 * rnd() - 25, r: 1.2 + 3.4 * rnd() ** 2, kind: 1, a: 1 });
    }
    shutFor = flow ? 0 : shutFor + DT;
    // Drops from the lip: they swell, neck and let go, faster while a little still gets through.
    if (!dripping) { bead = -1; dripNo = 0; drip = 0.1; }
    else {
      if (flow > 0) { dripNo = 0; drip = Math.min(drip, mix(0.42, 0.12, flow / least)); }
      if (bead < 0) {
        drip -= DT;
        if (drip <= 0 && dripNo <= GAPS.length) { bead = 0; beadTime = flow > 0 ? 0.12 : clamp(0.16 + 0.24 * dripNo, 0, 1.3); }
      } else if ((bead += DT / beadTime) >= 1) {
        bead = -1;
        drops.push({ x: lx - 2, y: lb + 5, vx: 6, vy: 30, r: 4.2, kind: 1, a: 1 });
        drip = flow > 0 ? mix(0.3, 0.09, flow / least) : GAPS[Math.min(dripNo, GAPS.length - 1)] * 0.6;
        if (!flow) dripNo++;
      }
    }

    // Where and how hard the falling water lands now.
    const y1 = landing(), fall = Math.sqrt((2 * Math.max(4, y1 - lb + 6)) / G), arriving = leaving(fall) * (1 - 0.85 * Math.max(behind, leaving(fall, torn)));
    hit = arriving > 0.02 ? arriving : 0;
    if (hit) hitX = lx + throwOf(arriving) * fall;
    const hard = hit ** 0.75;
    foam += (hard - foam) * DT * (hard > foam ? 5 : 0.62);
    plume += (hard - plume) * DT * (hard > plume ? 4 : 1.15);
    swell += ((flow > 0 ? 0.35 + 0.65 * look : 0) - swell) * DT * (flow > 0 ? 1.4 : 0.42);
    wander = Math.sin(T * 7.3) * 0.6 + Math.sin(T * 17.9 + 1) * 0.4;

    // The level: up while water comes in. Once it stops, most of it runs off and the rest lies still.
    if (flow > 0) level = level < full() ? Math.min(full(), level + DT * (0.02 + 0.11 * flow)) : Math.max(full(), level - DT * 0.09);
    else if (shutFor > 0.9) level = Math.max(Math.min(level, REST), level - DT * 0.62 * ss(0.9, 3.2, shutFor) * Math.min(1, (level - REST) * 2.2 + 0.012));

    // Ripples.
    if (hit) kick(hitX, (rnd() - 0.52) * 1300 * hard * DT * 8, 8 + 5 * hard);
    const c2 = (190 / dx) ** 2, damp = Math.exp(-DT * (hit ? 1.5 : 1.1)), n = N;
    for (let i = 0; i < n; i++) {
      const l = wave[i ? i - 1 : 0], r = wave[i < n - 1 ? i + 1 : i];
      speed[i] = (speed[i] + DT * (c2 * (l + r - 2 * wave[i]) - 42 * wave[i])) * damp;
    }
    // Foam and bubbles start where the water lands, drift on with the throw and fade.
    const c = hitX / dx, room = clamp((W - hitX) / 320, 0.45, 1), wideF = ((22 + 40 * hard) * room) / dx, wideB = (16 + 20 * hard) / dx, fadeF = Math.exp(-DT * 0.62), fadeB = Math.exp(-DT * 1.5), drift = (DT * 34) / dx;
    for (let i = n - 1; i >= 0; i--) {
      wave[i] += DT * speed[i];
      const k = i * 4, d = i - c, prev = i ? line[k - 3] : 0;
      let f = (line[k + 1] + drift * (prev - line[k + 1])) * fadeF, b = line[k + 2] * fadeB;
      if (hit) {
        const e = d - wideF * 0.55, wf = e < 0 ? wideF * 0.75 : wideF * 1.35;
        f = Math.max(f, f + (hard * 1.08 * Math.exp(-((e / wf) ** 2)) - f) * DT * 5);
        b = Math.max(b, b + (hard * 1.05 * Math.exp(-(((d - wideB * 0.25) / wideB) ** 2)) - b) * DT * 6);
      }
      f *= 1 - DT * 6 * ss(W - 90, W - 20, i * dx); // gone before the edge of the page
      line[k] = wave[i]; line[k + 1] = f < 0.002 ? 0 : f; line[k + 2] = b < 0.002 ? 0 : b;
    }

    // Spray: short hops, low and sparse.
    sprayDue += DT * hit * 95;
    while (sprayDue > 1) {
      sprayDue--;
      if (drops.length < 70) drops.push({ x: hitX + (rnd() - 0.35) * 26 * hard, y: y1 - 3, vx: (rnd() - 0.36) * 170, vy: -(60 + 200 * rnd() * hard), r: 0.8 + 1.7 * rnd() ** 2, kind: 0, a: 0.6 + 0.4 * rnd() });
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += G * (d.kind ? 1 : 0.42) * DT; d.x += d.vx * DT; d.y += d.vy * DT;
      if (d.y > y1 + (d.kind ? 2 : 5) && d.vy > 0) {
        if (d.kind) {
          kick(d.x, 15 * d.r, 6);
          for (let k = d.r < 3 ? 1 : 3; k--; ) drops.push({ x: d.x, y: y1 - 2, vx: (rnd() - 0.5) * 80, vy: -60 - 60 * rnd(), r: 0.8 + 0.6 * rnd(), kind: 0, a: 0.8 });
        }
        drops.splice(i, 1);
      }
    }
  }

  // ---------- picture ----------
  function picture() {
    const y1 = landing(), tMax = Math.sqrt((2 * Math.max(4, y1 + 8 - lt)) / G), rib: number[] = [], bore = lb - lt;
    let any = false, far = 0, late = 0;
    for (let i = 0; i <= NODES; i++) {
      const t = tMax * (i / NODES), s = leaving(t);
      if (s > 0.02) any = true;
      // A full bore when hard open; less water lies along the bottom of the pipe and hangs off its lower edge.
      const v = throwOf(s), h0 = bore * (0.24 + 0.72 * s ** 0.75), vy = G * t, sp = Math.hypot(v, vy), w = Math.max(1.1, (h0 / 2) * Math.sqrt(v / sp) * (1 + 0.5 * s * s * (t / tMax)));
      const x0 = v * t, x = lx - 5 + x0 + wander * 1.6 * (t / tMax) * s, y = lb - 1 - h0 / 2 + (G * t * t) / 2, nx = vy / sp, ny = -v / sp, share = t / tMax;
      // Slow water that faster water has caught up with is knocked to pieces.
      far = Math.max(far, x0); late = ss(0.5, 6, far - x0);
      const ow = w * 1.5; // room for the torn edge
      for (const k of [1.5, -1.5]) rib.push(x + nx * ow * Math.sign(k), y + ny * ow * Math.sign(k), k, T - t, t, w, s, share, Math.max(late, leaving(t, torn)));
    }
    behind = late;
    const spr: number[] = [];
    if (bead >= 0) { const g = bead * bead, r = 1.6 + 2.8 * bead; spr.push(lx - 2, lb - 0.5 + r * 0.7 + 4 * g * g, r, r * (1 + 0.55 * g), 1, 1, 0); }
    const heap = hit ** 0.7;
    if (hit) spr.push(hitX + 5 * heap, y1 - 4 * heap, 15 + 27 * heap, 7 + 15 * heap, 2, ss(0.05, 0.3, hit) * 0.95, 0);
    for (const d of drops) {
      const sp = Math.hypot(d.vx, d.vy), long = 1 + Math.min(d.kind ? 0.5 : 1.4, sp / (d.kind ? 900 : 190));
      spr.push(d.x, d.y, d.r, d.r * long, d.kind, d.a, Math.atan2(-d.vx, d.vy));
    }
    const dpr = clamp(devicePixelRatio, 1.5, 2) * res, k = Math.min(dpr, Math.sqrt(2.3e6 / (W * H)));
    return {
      type: "frame", first, w: Math.round(W * k), h: Math.round(H * k), view: [W, H, k],
      surf: [front(), depth(), floor, T], jet: [hitX, hit, 20 + 62 * plume * Math.min(1, deep / 110), foam], calm: [3.1 * swell, N, level],
      end: [y1 + 2, 9, T, 0], line, ribbon: new Float32Array(any ? rib : []), drops: new Float32Array(spr),
    };
  }

  function draw() {
    if (!ready || !worker || busy) return;
    busy = true;
    const m = picture();
    watch();
    worker.postMessage(m);
    first = false;
    frames++;
  }

  function resting() {
    if (flow || level > REST || hit || drops.length || bead >= 0 || dripNo <= GAPS.length || swell > 0.03 || foam > 0.05) return false;
    for (let i = 0; i < N; i++) if (Math.abs(wave[i]) > 0.12) return false;
    return true;
  }
  let owed = 0;
  function tick(now: number) {
    raf = 0;
    // One screen away the water starts once, so it is already running and gathering when it is first seen:
    // eight frames are painted, the rest is only counted, and then everything waits.
    const early = !seen && !met && near && level < 0.55;
    if (!ready || !(seen || early) || document.hidden) return;
    if (motion.matches) return still();
    read();
    owed = Math.min(0.05, owed + (last ? (now - last) / 1000 : DT));
    last = now;
    while (owed >= DT) { step(); owed -= DT; }
    const rest = resting();
    if (rest) { swell = 0; wave.fill(0); speed.fill(0); for (let i = 0; i < line.length; i++) line[i] = 0; }
    if (early && frames >= 8) { raf = requestAnimationFrame(tick); return; }
    if (busy && rest) { raf = requestAnimationFrame(tick); return; } // the last picture has to be the calm one
    draw();
    if (rest) last = 0; else raf = requestAnimationFrame(tick);
  }

  // Reduced motion: one settled picture for the way the valves stand now.
  function still() {
    raf = 0;
    if (!ready) return;
    if (busy) { raf = requestAnimationFrame(still); return; }
    read();
    wave.fill(0); speed.fill(0); line.fill(0); drops.length = 0; bead = -1; seed = 11; T = 4;
    past.fill((poured = flow < least ? 0 : look)); torn.fill(0); running = 9;
    foam = plume = swell = 0; shutFor = 0; level = flow > 0 ? full() : REST; dripNo = GAPS.length + 1;
    if (flow > 0) for (let i = 0; i < 420; i++) step(); else hit = 0;
    level = flow > 0 ? full() : REST;
    if (flow > 0) swell = 0.35 + 0.65 * look;
    draw();
  }
  function wake() {
    read();
    if (!raf && (seen || (near && !met)) && ready) { last = 0; raf = requestAnimationFrame(motion.matches ? still : tick); }
  }

  // ---------- worker ----------
  let ending: (() => void) | null = null; // set while a start is under way
  function fail() { dead = true; stop(); }
  function watch() { clearTimeout(watchdog); watchdog = window.setTimeout(fail, 3000); }
  function stop() {
    ending?.();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(watchdog);
    host.removeAttribute("data-live");
    ready = false;
    if (!worker) return;
    worker.terminate();
    worker = null;
    // A canvas can be handed to a worker once, so the next start needs a new one. Dropping the old one frees its context.
    const next = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(next);
    canvas = next;
    count();
  }
  function start() {
    if (worker || dead || !around || forced.matches || typeof Worker === "undefined" || !("transferControlToOffscreen" in canvas)) return Promise.resolve();
    return new Promise<void>((done) => {
      let src = "", give = 0;
      const end = (ending = () => { ending = null; clearTimeout(give); URL.revokeObjectURL(src); done(); });
      try {
        src = URL.createObjectURL(new Blob([`(${workerMain.toString()})(${JSON.stringify([[fullVert, poolFrag], [streamVert, streamFrag], [dropsVert, dropsFrag]])})`], { type: "text/javascript" }));
        const w = (worker = new Worker(src)), off = canvas.transferControlToOffscreen();
        give = window.setTimeout(fail, 10000);
        w.onerror = () => { if (w === worker) fail(); };
        w.onmessage = ({ data }) => {
          if (w !== worker) return;
          if (data.type === "ready") {
            end();
            busy = false; first = ready = true;
            measure(); wake();
          } else if (data.type === "drawn") {
            clearTimeout(watchdog);
            busy = false;
            if (!host.hasAttribute("data-live")) host.setAttribute("data-live", "");
            // Slow frames lower the resolution, a long quick stretch raises it again.
            if (data.ms > 13) { slow++; quick = 0; } else { slow = 0; quick = data.ms < 6 ? quick + 1 : 0; }
            if (slow > 8 && res > 0.5) { res = Math.max(0.5, res - 0.12); slow = 0; }
            if (quick > 400 && res < 1) { res = Math.min(1, res + 0.06); quick = 0; }
          } else if (data.lost && !relit) { relit = true; stop(); } // a lost context gets one new start, on the next visit
          else { console.warn("flood", data.log ?? ""); fail(); }
        };
        w.postMessage({ type: "init", canvas: off }, [off]);
      } catch { fail(); }
    });
  }

  count();
  measure();
  read();
  Object.defineProperty(section, "flood", { configurable: true, value: { get flow() { return flow; }, get level() { return level; } } });

  section.addEventListener("valve", () => { touched = true; wake(); });
  // The words above can grow and move the pipe while the water room keeps its size, so the section is watched too.
  const sizes = new ResizeObserver(() => { measure(); wake(); });
  sizes.observe(host); sizes.observe(section);
  motion.addEventListener("change", wake);
  forced.addEventListener("change", () => { if (forced.matches) stop(); else if (around) queue(); });
  // A hidden tab may answer late. That is no fault: the clock stops, and an unfinished start is made again.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(watchdog); if (ending) stop(); return; }
    if (busy && ready) watch();
    if (around) queue();
    wake();
  });
  new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; if (seen) { met = true; wake(); } else { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: "40px" }).observe(canvas.parentElement!);
  new IntersectionObserver((e) => { near = e[e.length - 1].isIntersecting; if (near) wake(); }, { rootMargin: "110% 0px" }).observe(section);
  // Starting holds the whole page for about 160 ms in Firefox, so it waits for a moment when nothing
  // scrolls, or until the water is about to be seen. Once started it stays: giving the drawing
  // context back far from here meant a new start, and a visible stop, on every way back.
  new IntersectionObserver((e) => { around = e[e.length - 1].isIntersecting; if (around) queue(); }, { rootMargin: "250% 0px" }).observe(section);
  const win = window as unknown as { fmGpuQueue?: Promise<unknown> };
  let moved = performance.now(), waiting = 0;
  addEventListener("scroll", () => { moved = performance.now(); }, { passive: true });
  const moving = () => !seen && performance.now() - moved < 300;
  function queue() {
    clearTimeout(waiting);
    if (worker || dead || !around || document.hidden) return;
    if (moving()) { waiting = window.setTimeout(queue, 100); return; }
    // Other scenes may be building first, and the visitor may scroll on or leave the tab meanwhile: look again.
    win.fmGpuQueue = (win.fmGpuQueue || Promise.resolve()).then(() => (moving() || document.hidden ? queue() : Promise.race([start(), new Promise((r) => setTimeout(r, 5000))])));
  }

  // Once, when the valves first stand in view untouched: each handle gives a little, as if tried by a hand.
  let touched = !!(wheel.valveClosed || lever.valveClosed);
  const invite = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    invite.disconnect();
    if (motion.matches) return;
    const t0 = performance.now() + 500;
    const go = (now: number) => {
      const t = (now - t0) / 1000;
      if (touched) { wheel.valveLean(0); lever.valveLean(0); return; }
      const push = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u ** 0.7) ** 2);
      wheel.valveLean(13 * push(t / 0.95));
      lever.valveLean(7 * push((t - 0.45) / 0.8));
      if (t < 1.5) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }, { threshold: 0.9 });
  invite.observe(lever);
}
