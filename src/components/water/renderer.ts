import common from "./common.frag?raw";
import deep from "./deep.frag?raw";
import side from "./side.frag?raw";
import tube from "./tube.frag?raw";
import dry from "./dry.frag?raw";
import shape from "./shape.frag?raw";
import pool from "./pool.frag?raw";
import sheen from "./sheen.frag?raw";
import wet from "./wet.frag?raw";
import hole from "./hole.frag?raw";
import metal from "./metal.frag?raw";
import lightVert from "./caustic.vert?raw";
import lightFrag from "./caustic.frag?raw";

const quad = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
// One small program per picture. Firefox holds the whole page while it builds one, so each is built
// on its own, when scene.ts says so.
const parts: Record<string, string[]> = {
  deep: [quad, common + deep], side: [quad, common + side], tube: [quad, common + tube],
  dry: [quad, common + dry], shape: [quad, common + shape], wet: [quad, common + pool + wet], sheen: [quad, common + pool + sheen], hole: [quad, common + hole],
  metal: [quad, metal], light: [lightVert, lightFrag],
};

// Runs inside a worker that owns the canvas, so drawing never blocks the page.
// Self-contained: it is serialised with toString(), so it may use only its arguments and worker globals.
function workerMain(parts: Record<string, string[]>) {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  const fail = (log?: unknown) => post({ type: "fail", log });
  const LIGHT = 512, GRID = 110, METAL = 768;
  type Program = { p: WebGLProgram; at: Record<string, WebGLUniformLocation> };
  type Picture = { ctx: OffscreenCanvasRenderingContext2D; from?: Uint32Array; to?: Uint32Array; img?: ImageData; w: number; h: number; key: string };
  let gl: WebGL2RenderingContext, canvas: OffscreenCanvas, lightTo: WebGLFramebuffer, lightTex: WebGLTexture, spare: WebGLFramebuffer, dot: WebGLFramebuffer;
  let shapeTex: WebGLTexture | null = null, shapeW = 0, shapeH = 0;
  const built: Record<string, Program> = {}, photos: Picture[] = [];

  function texture(unit: number, target: number) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const t = gl.createTexture()!;
    gl.bindTexture(target, t);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (unit > 1) for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(target, side, gl.CLAMP_TO_EDGE);
    return t;
  }
  // Red: smooth repeating noise. Green, blue: its slope. Alpha: the copper scene's random bytes,
  // made the same way, so the light shafts of the two pictures line up.
  // Half floats: bytes show as steps along the water's edge.
  function noise() {
    const N = 256, h = new Float32Array(N * N), out = new Float32Array(N * N * 4), byte = (v: number) => Math.max(0, Math.min(255, v)) / 255;
    let seed = 0x51f15e, grain = 0x2f6e2b1;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 8) / 16777216;
    for (const [cells, amp] of [[8, 1], [16, 0.5], [32, 0.13]]) {
      const g = Float32Array.from({ length: cells * cells }, rnd), pt = (x: number, y: number) => g[(y & (cells - 1)) * cells + (x & (cells - 1))];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x * cells) / N, v = (y * cells) / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
        const s = a * a * a * (a * (a * 6 - 15) + 10), t = b * b * b * (b * (b * 6 - 15) + 10);
        h[y * N + x] += amp * ((pt(i, j) * (1 - s) + pt(i + 1, j) * s) * (1 - t) + (pt(i, j + 1) * (1 - s) + pt(i + 1, j + 1) * s) * t);
      }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      grain = (Math.imul(grain, 1664525) + 1013904223) | 0;
      out[i * 4] = byte((h[i] / 1.63) * 255);
      out[i * 4 + 1] = byte(127.5 + (h[y * N + ((x + 1) & 255)] - h[y * N + ((x + 255) & 255)]) * 1500);
      out[i * 4 + 2] = byte(127.5 + (h[((y + 1) & 255) * N + x] - h[((y + 255) & 255) * N + x]) * 1500);
      out[i * 4 + 3] = byte(grain >>> 24);
    }
    return out;
  }
  function init(c: OffscreenCanvas) {
    canvas = c;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail(); });
    const ctx = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null;
    if (!ctx) return fail();
    gl = ctx;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return fail();
    texture(0, gl.TEXTURE_2D);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 256, 0, gl.RGBA, gl.FLOAT, noise());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    spare = gl.createFramebuffer()!;
    dot = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dot);
    gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer());
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    post({ type: "ready", smooth: !!gl.getExtension("KHR_parallel_shader_compile") });
  }
  function build(name: string) {
    const from = performance.now(), p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, parts[name][0]], [gl.FRAGMENT_SHADER, parts[name][1]]] as [number, string][]) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    gl.flush();
    const done = () => {
      if (gl.isContextLost()) return fail();
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return fail([name, gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) || []).map((s) => gl.getShaderInfoLog(s))].join("\n"));
      const at: Program["at"] = {};
      const names = name === "light" ? ["uT"]
        : name === "metal" ? ["uPart", "uNoise"]
        : ["uSize", "uEye", "uUp", "uFw", "uAim", "uLine", "uWave", "uSea", "uFlow", "uEnd", "uMore", "uDim", "uJoin", "uShape", "uNoise", "uLight", "uDrain", "uWater", "uZero"];
      for (const n of names) {
        const loc = gl.getUniformLocation(p, n);
        if (loc) at[n] = loc;
      }
      gl.useProgram(p);
      ["uNoise", "uLight", "uDrain", "uWater"].forEach((n, i) => at[n] && gl.uniform1i(at[n], i));
      built[name] = { p, at };
      // The first drawing with a program costs extra: spend it now, on a dot nobody sees.
      gl.bindFramebuffer(gl.FRAMEBUFFER, dot);
      gl.viewport(0, 0, 1, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (name === "metal") drain(built.metal);
      if (name === "light") {
        lightTex = texture(1, gl.TEXTURE_2D);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, LIGHT, LIGHT);
        lightTo = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, lightTo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lightTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      post({ type: "built", name, ms: performance.now() - from });
    };
    // Asking for the result at once would make the GPU process wait: poll where the browser
    // builds in the background.
    const par = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
    if (!par) return done();
    const poll = () => (gl.isContextLost() || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR) ? done() : setTimeout(poll, 20));
    setTimeout(poll, 20);
  }
  // The drain's metal, drawn once into two pictures with smaller copies for the bent, distant parts.
  function drain({ at }: Program) {
    const t = texture(2, gl.TEXTURE_2D_ARRAY);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, METAL, METAL, 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, spare);
    gl.viewport(0, 0, METAL, METAL);
    for (const layer of [0, 1]) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, layer);
      gl.uniform2f(at.uPart, METAL, layer);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  function net(t: number) {
    const { p, at } = built.light;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, lightTo);
    gl.viewport(0, 0, LIGHT, LIGHT);
    gl.useProgram(p);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform2f(at.uT, t, GRID);
    gl.drawArrays(gl.TRIANGLES, 0, GRID * GRID * 6);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, lightTex);
  }
  // The picture shape.frag draws into: wet.frag reads it.
  function bumps(w: number, h: number) {
    if (w !== shapeW || h !== shapeH) {
      gl.deleteTexture(shapeTex);
      shapeTex = texture(3, gl.TEXTURE_2D);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, (shapeW = w), (shapeH = h));
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, spare);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shapeTex, 0);
  }
  // Fetches one photo from the browser's cache and cuts it to its box, as object-fit: cover does.
  // Decoding and shrinking happen here, off the page's thread.
  async function load(m: { i: number; src: string; w: number; h: number }) {
    const ph = photos[m.i], key = m.src + m.w + "x" + m.h;
    if (!ph || ph.key === key) return;
    ph.key = key;
    try {
      const file = await (await fetch(m.src)).blob(), whole = await createImageBitmap(file);
      const k = Math.min(whole.width / m.w, whole.height / m.h), sw = m.w * k, sh = m.h * k, sx = (whole.width - sw) / 2, sy = (whole.height - sh) / 2;
      const bmp = await createImageBitmap(whole, sx, sy, sw, sh, { resizeWidth: m.w, resizeHeight: m.h, resizeQuality: "high" });
      whole.close();
      if (ph.key !== key) return bmp.close();
      const c = new OffscreenCanvas(m.w, m.h).getContext("2d", { alpha: false, willReadFrequently: true })!;
      c.drawImage(bmp, 0, 0);
      bmp.close();
      ph.from = new Uint32Array(c.getImageData(0, 0, m.w, m.h).data.buffer);
      ph.img = new ImageData(m.w, m.h);
      ph.to = new Uint32Array(ph.img.data.buffer);
      ph.w = m.w;
      ph.h = m.h;
      post({ type: "photo", i: m.i, ok: true });
    } catch {
      post({ type: "photo", i: m.i, ok: false });
    }
  }
  // One photo seen through moving water: a slow swell with a quicker chop on it bends it, its red
  // parts a little from the rest along the bend, and it comes to rest as the plain photo. Done here
  // and not on the graphics card, because Firefox can hold a page for a minute when a picture is
  // read back from the card while something takes a snapshot of the page.
  const CELL = 12, node = new Float32Array(4 * 4096);
  function bend(m: { i: number; k: number; u: number[]; t: number }) {
    const { ctx, from, to, img, w, h } = photos[m.i], [swell, chop, o, shine] = m.u, { t, k } = m, { sin, min, max } = Math;
    if (!from || !to || !img) return;
    const across = Math.ceil(w / CELL) + 1, ease = (v: number) => { const u = max(0, min(1, v / 26)); return u * u * (3 - 2 * u); };
    // The bend at one row of points: how far each looks aside (256ths of a pixel), and its glint.
    const points = (row: number) => {
      const y = (row * CELL) / k, at = (row & 1) * across * 3;
      for (let i = 0; i < across; i++) {
        const x = (i * CELL) / k, n = at + i * 3;
        const ax = sin(x * 0.011 + y * 0.017 + t * 0.9 + o), ay = sin(y * 0.013 - x * 0.009 + o * 1.7 - t * 0.7);
        const bx = y * 0.033 + x * 0.014, by = x * 0.029 - y * 0.018;
        const cx = sin(bx + 1.6 * ay + t * 1.7 + o * 2.3), cy = sin(by + 1.6 * ax + o - t * 1.45);
        const dy = sin(by * 1.9 - 1.1 * cx + t * 1.9 + o), dx = sin(bx * 1.9 - 1.1 * cy + o * 3.1 - t * 2.1);
        // Nothing is pulled in from outside the photo.
        node[n] = 256 * k * ease(min(x, w / k - x)) * (swell * ax + chop * (cx + 0.45 * dx));
        node[n + 1] = 256 * k * ease(min(y, h / k - y)) * (swell * ay + chop * (cy + 0.45 * dy));
        node[n + 2] = 256 * shine * max(cx * 0.6 + dy * 0.4 - 0.35, 0);
      }
      return at;
    };
    const right = (w - 1) * 256 - 1, foot = (h - 1) * 256 - 1;
    for (let y = 0, row = 0, a = points(0), b = points(1); y < h; y++) {
      if (y === (row + 1) * CELL) { row++; a = b; b = points(row + 1); }
      const v = (y - row * CELL) / CELL;
      let n = y * w;
      for (let i = 0, x = 0; x < w; i++) {
        const p = a + i * 3, q = b + i * 3;
        let mx = node[p] + (node[q] - node[p]) * v, my = node[p + 1] + (node[q + 1] - node[p + 1]) * v, g = node[p + 2] + (node[q + 2] - node[p + 2]) * v;
        const sx = (node[p + 3] + (node[q + 3] - node[p + 3]) * v - mx) / CELL, sy = (node[p + 4] + (node[q + 4] - node[p + 4]) * v - my) / CELL, sg = (node[p + 5] + (node[q + 5] - node[p + 5]) * v - g) / CELL;
        for (const end = min(w, x + CELL); x < end; x++, n++, mx += sx, my += sy, g += sg) {
          let X = (x << 8) + mx, Y = (y << 8) + my;
          X = (X < 0 ? 0 : X > right ? right : X) | 0;
          Y = (Y < 0 ? 0 : Y > foot ? foot : Y) | 0;
          // Two colours at a time in one number: blend the four pixels around the point.
          let at = (Y >> 8) * w + (X >> 8), fx = X & 255, fy = Y & 255, d = (fx * fy) >> 8, c = fy - d, e = fx - d, f = 256 - fx - c;
          let p0 = from[at], p1 = from[at + 1], p2 = from[at + w], p3 = from[at + w + 1];
          const green = ((((p0 >> 8) & 255) * f + ((p1 >> 8) & 255) * e + ((p2 >> 8) & 255) * c + ((p3 >> 8) & 255) * d) >> 8);
          const blue = ((((p0 >> 16) & 255) * f + ((p1 >> 16) & 255) * e + ((p2 >> 16) & 255) * c + ((p3 >> 16) & 255) * d) >> 8);
          X += mx * 0.11; Y += my * 0.11;
          X = (X < 0 ? 0 : X > right ? right : X) | 0;
          Y = (Y < 0 ? 0 : Y > foot ? foot : Y) | 0;
          at = (Y >> 8) * w + (X >> 8); fx = X & 255; fy = Y & 255; d = (fx * fy) >> 8; c = fy - d; e = fx - d; f = 256 - fx - c;
          p0 = from[at]; p1 = from[at + 1]; p2 = from[at + w]; p3 = from[at + w + 1];
          const red = (((p0 & 255) * f + (p1 & 255) * e + (p2 & 255) * c + (p3 & 255) * d) >> 8);
          to[n] = -16777216 | ((blue + (((255 - blue) * g) >> 8)) << 16) | ((green + (((250 - green) * g) >> 8)) << 8) | (red + (((225 - red) * g) >> 8));
        }
      }
    }
    if (ctx.canvas.width !== w || ctx.canvas.height !== h) { ctx.canvas.width = w; ctx.canvas.height = h; }
    ctx.putImageData(img, 0, 0);
  }
  function frame(m: any) {
    const t0 = performance.now();
    let bending = 0;
    if (m.draw) {
      if (m.net && built.light) net(m.t);
      if (canvas.width !== m.w || canvas.height !== m.h) {
        canvas.width = m.w;
        canvas.height = m.h;
      }
      gl.viewport(0, 0, m.w, m.h);
      gl.enable(gl.SCISSOR_TEST);
      // Each program draws only the part of the picture it is needed for.
      for (const [name, from, to, left, right] of m.draw as [string, number, number, number, number][]) {
        if (!built[name]) continue;
        const { p, at } = built[name], shape = name === "shape", [sw, sh] = m.shape;
        gl.useProgram(p);
        for (const n in m.u) if (at[n]) (m.u[n].length > 3 ? gl.uniform4fv(at[n], m.u[n]) : m.u[n].length > 1 ? gl.uniform3fv(at[n], m.u[n]) : gl.uniform1fv(at[n], m.u[n]));
        if (shape) {
          bumps(sw, sh);
          gl.uniform2f(at.uShape, m.w / sw, m.h / sh);
          gl.viewport(0, 0, sw, sh);
          gl.scissor(0, Math.floor((from * sh) / m.h), sw, Math.ceil(((to - from) * sh) / m.h) + 1);
        } else gl.scissor(left, from, right - left, to - from);
        if (name !== "dry" && name !== "deep" && !shape) gl.enable(gl.BLEND);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.BLEND);
        if (shape) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.bindTexture(gl.TEXTURE_2D, shapeTex);
          gl.viewport(0, 0, m.w, m.h);
        }
      }
      gl.disable(gl.SCISSOR_TEST);
      if (m.first && gl.getError() !== gl.NO_ERROR) return fail("drawing");
      // Told when the graphics card is done, without waiting for it.
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const look = () => {
        if (done && !gl.isContextLost() && performance.now() - t0 < 500 && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) return void setTimeout(look, 1);
        gl.deleteSync(done);
        post({ type: "drawn", ms: performance.now() - t0 - bending });
      };
      setTimeout(look, 1);
    }
    const bent = (m.photos ?? []).filter((p: { i: number }) => photos[p.i].from), t1 = performance.now();
    bent.forEach(bend);
    bending = performance.now() - t1;
    if (bent.length) post({ type: "bent", list: bent.map((p: { i: number }) => p.i), ms: bending });
  }
  self.onmessage = (ev: MessageEvent) => {
    const m = ev.data;
    if (m.type === "init") init(m.canvas);
    else if (m.type === "build") build(m.name);
    else if (m.type === "photos") for (const c of m.list as OffscreenCanvas[]) photos.push({ ctx: c.getContext("2d", { alpha: false, willReadFrequently: true })!, w: 0, h: 0, key: "" });
    else if (m.type === "load") void load(m);
    else if (m.type === "free") photos[m.i].ctx.canvas.width = photos[m.i].ctx.canvas.height = 1;
    else if (m.type === "frame") frame(m);
  };
}

// Starts the worker on this canvas. Resolves to null when the browser cannot run it. `smooth`: this
// browser builds programs in the background, without holding the page.
export async function startRenderer(canvas: HTMLCanvasElement) {
  if (typeof Worker === "undefined" || !("transferControlToOffscreen" in canvas)) return null;
  let worker: Worker | undefined, src = "";
  try {
    src = URL.createObjectURL(new Blob([`(${workerMain.toString()})(${JSON.stringify(parts)})`], { type: "text/javascript" }));
    worker = new Worker(src);
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "init", canvas: off }, [off]);
  } catch {
    worker?.terminate();
    if (src) URL.revokeObjectURL(src);
    return null;
  }
  const w = worker;
  let smooth = false;
  const ready = await new Promise<boolean>((resolve) => {
    const give = setTimeout(() => resolve(false), 10000);
    w.onmessage = (e) => { clearTimeout(give); smooth = !!e.data?.smooth; resolve(e.data?.type === "ready"); };
    w.onerror = () => { clearTimeout(give); resolve(false); };
  });
  URL.revokeObjectURL(src);
  if (!ready) {
    w.terminate();
    return null;
  }
  return { w, smooth };
}
