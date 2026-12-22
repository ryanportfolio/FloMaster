import fragment from "./repair.frag?raw";
import { jointStates, partStates } from "./model";

const vertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

type Vec3 = [number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smoother = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * t * (t * (t * 6 - 15) + 10); };
const TAN = Math.tan((17 * Math.PI) / 180);
// The loupe's scan path along the pipe's centre line (repair.frag geometry): down the riser, through
// the lower elbow, along to the leaking joint's mouth. The arc is sampled.
const PATH: Vec3[] = (() => {
  const Y0 = -0.5, XE = -0.45, RB = 0.2, Z = 0.17, pts: Vec3[] = [[XE, 0.22, Z], [XE, Y0 + RB, Z]];
  for (let i = 1; i <= 6; i++) { const a = (Math.PI / 2) * (i / 6); pts.push([XE - RB + RB * Math.cos(a), Y0 + RB - RB * Math.sin(a), Z]); }
  pts.push([-1.49, Y0 - 0.03, Z]);
  return pts;
})();
const RUNS: Vec3[][] = [
  [[-2.6, -0.5, 0.17], [-0.65, -0.5, 0.17], [-0.45, -0.3, 0.17], [-0.45, 0.3, 0.17], [-0.25, 0.5, 0.17], [2.6, 0.5, 0.17]],
  [[1.05, 0.5, 0.17], [1.05, -1.3, 0.17]],
];
// The intro, in milliseconds from the moment the drawing is well in view.
const T = { open: 700, scan: 900, hold: 3900, repair: 4500, done: 7300, close: 7900, end: 8700 };

// Runs inside a worker that owns the canvas. Compiling the shader there never blocks the page,
// even in browsers without background shader compilation (Firefox). Self-contained: it is
// serialised with toString(), so it may use only its arguments and worker globals.
function workerMain(vs: string, fs: string) {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  let gl: WebGL2RenderingContext | null = null;
  let canvas: OffscreenCanvas | null = null;
  const loc: Record<string, WebGLUniformLocation | null> = {};
  self.onmessage = (ev: MessageEvent) => {
    const m = ev.data;
    if (m.type === "init") {
      canvas = m.canvas as OffscreenCanvas;
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); post({ type: "fail" }); });
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }) as WebGL2RenderingContext | null;
      if (!gl) return post({ type: "fail" });
      const prog = gl.createProgram();
      if (!prog) return post({ type: "fail" });
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as [number, string][]) {
        const s = gl.createShader(type);
        if (!s) return post({ type: "fail" });
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(prog, s);
        gl.deleteShader(s);
      }
      gl.linkProgram(prog);
      gl.flush();
      const finish = () => {
        const g = gl!;
        if (g.isContextLost() || !g.getProgramParameter(prog, g.LINK_STATUS)) return post({ type: "fail", log: g.getProgramInfoLog(prog) });
        g.useProgram(prog);
        for (const n of ["uRes", "uCam", "uTarget", "uTan", "uE", "uR", "uZero", "uLens", "uFocus", "uMag", "uPulse"]) loc[n] = g.getUniformLocation(prog, n);
        g.uniform1i(loc.uZero, 0);
        post({ type: "ready" });
      };
      // Asking for LINK_STATUS at once would make the GPU process wait for the compile and stall
      // the page's own frames. Where the driver compiles in the background, poll until it is done.
      const par = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
      if (!par) return finish();
      const poll = () => {
        if (gl!.isContextLost()) return post({ type: "fail" });
        if (gl!.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) finish();
        else setTimeout(poll, 20);
      };
      setTimeout(poll, 20);
    } else if (m.type === "frame" && gl && canvas) {
      if (canvas.width !== m.w || canvas.height !== m.h) {
        canvas.width = m.w;
        canvas.height = m.h;
        gl.viewport(0, 0, m.w, m.h);
      }
      gl.uniform2f(loc.uRes, m.w, m.h);
      gl.uniform3fv(loc.uCam, m.cam);
      gl.uniform3fv(loc.uTarget, m.target);
      gl.uniform1f(loc.uTan, m.tan);
      gl.uniform1fv(loc.uE, m.e);
      gl.uniform1fv(loc.uR, m.r);
      gl.uniform4fv(loc.uLens, m.lens);
      gl.uniform2fv(loc.uFocus, m.focus);
      gl.uniform1f(loc.uMag, m.mag);
      gl.uniform1f(loc.uPulse, m.pulse);
      const t0 = performance.now();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (m.first && gl.getError() !== gl.NO_ERROR) return post({ type: "fail" });
      // Waiting here blocks only this worker, and measures how long the GPU took to draw.
      gl.finish();
      post({ type: "drawn", ms: performance.now() - t0 });
    }
  };
}

export async function mount(root: HTMLElement, fail: () => void) {
  const canvas = root.querySelector("canvas")!,
    stage = root.querySelector<HTMLElement>(".rf-stage")!,
    pauseBtn = root.querySelector<HTMLButtonElement>(".rf-pause"),
    motion = matchMedia("(prefers-reduced-motion: reduce)"),
    fine = matchMedia("(pointer: fine)");
  if (typeof Worker === "undefined" || !("transferControlToOffscreen" in canvas)) return fail();
  let worker: Worker | undefined, src = "";
  try {
    src = URL.createObjectURL(new Blob([`(${workerMain.toString()})(${JSON.stringify(vertex)},${JSON.stringify(fragment)})`], { type: "text/javascript" }));
    worker = new Worker(src);
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "init", canvas: off }, [off]);
  } catch {
    worker?.terminate();
    if (src) URL.revokeObjectURL(src);
    return fail();
  }
  const w = worker;
  const ready = await new Promise<boolean>((resolve) => {
    const give = setTimeout(() => resolve(false), 10000);
    w.onmessage = (e) => { clearTimeout(give); resolve(e.data?.type === "ready"); };
    w.onerror = () => { clearTimeout(give); resolve(false); };
  });
  URL.revokeObjectURL(src);
  if (!ready) {
    w.terminate();
    return fail();
  }

  let frames = 0;
  // Read-only measurement for checks: counts frames sent to the worker, not animation callbacks.
  Object.defineProperty(canvas, "sceneFrames", { get: () => frames, configurable: true });
  let p = 0, start = 0,
    visible = false, failed = false, raf = 0, last = 0, prev = 0, period = 16.67,
    slow = 0, fast = 0, scale = 1, first = true, busy = false, sentAt = 0, lastKey = "",
    // The loupe: where it is (CSS px in the stage), how open, and where the pointer wants it.
    lx = 0, ly = 0, lo = 0, hx = 0, hy = 0, hover = false, placed = false,
    // Intro time only advances while the drawing is on screen, so scrolling away does not use it up.
    clock = 0, fx = 0, fy = 0, paused = false, watchdog = 0;
  let pending: Record<string, unknown> | null = null;

  // Backpressure: one frame in flight; while the worker draws, only the newest state waits.
  function submit(msg: Record<string, unknown>) {
    if (busy) { pending = msg; return; }
    busy = true;
    sentAt = performance.now();
    clearTimeout(watchdog);
    watchdog = window.setTimeout(stop, 2500);
    w.postMessage(msg);
    frames++;
  }
  w.onmessage = (e) => {
    if (e.data?.type !== "drawn") return stop();
    clearTimeout(watchdog);
    busy = false;
    // Lower the internal resolution while frames take too long; raise it again when they are quick.
    const took = typeof e.data.ms === "number" ? e.data.ms : performance.now() - sentAt;
    if (took > 20) { slow++; fast = 0; } else { slow = 0; fast = took < 9 ? fast + 1 : 0; }
    if (slow >= 6) { scale = Math.max(0.55, scale - 0.12); slow = 0; wake(); }
    if (fast >= 240) { scale = Math.min(1, scale + 0.06); fast = 0; }
    if (!root.hasAttribute("data-live")) root.setAttribute("data-live", "");
    if (pending) { const m = pending; pending = null; submit(m); }
  };
  w.onerror = () => stop();

  function camera(aspect: number) {
    const halfW = mix(1.9, 2.35, ss(1.5, 2.2, aspect)), halfH = 0.86;
    const dist = Math.max(halfW / (TAN * aspect), halfH / TAN);
    const yaw = -0.33, pitch = 0.17;
    const t: Vec3 = [-0.85, -0.1, 0.14];
    const cam: Vec3 = [t[0] + dist * Math.sin(yaw) * Math.cos(pitch), t[1] + dist * Math.sin(pitch), t[2] + dist * Math.cos(yaw) * Math.cos(pitch)];
    return { cam, t };
  }
  // World point to CSS px in the stage, with the shader's projection.
  function project(cam: Vec3, t: Vec3, pt: Vec3, w: number, h: number) {
    const fw = norm(sub(t, cam)), rt = norm(cross(fw, [0, 1, 0])), up = cross(rt, fw), v = sub(pt, cam), z = dot(v, fw);
    return [w / 2 + (dot(v, rt) / (z * TAN)) * (h / 2), h / 2 - (dot(v, up) / (z * TAN)) * (h / 2)];
  }
  // Point at a fraction of the scan path's length, on screen.
  function along(u: number, cam: Vec3, t: Vec3, w: number, h: number) {
    const pts = PATH.map((q) => project(cam, t, q, w, h));
    const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
    let k = u * seg.reduce((x, y) => x + y, 0);
    for (let i = 0; i < seg.length; i++) {
      if (k <= seg[i] || i === seg.length - 1) { const f = seg[i] ? Math.min(1, k / seg[i]) : 0; return [mix(pts[i][0], pts[i + 1][0], f), mix(pts[i][1], pts[i + 1][1], f)]; }
      k -= seg[i];
    }
    return pts[pts.length - 1];
  }

  function loupeR(w: number, h: number, intro: boolean) { return (w < 560 ? 0.28 : intro ? 0.31 : 0.26) * h; }
  // Keep the whole loupe and its shadow inside the drawing.
  function keep(x: number, y: number, w: number, h: number, intro: boolean) {
    const r = loupeR(w, h, intro) + 22;
    return [Math.max(r, Math.min(w - r, x)), Math.max(r, Math.min(h - r, y))];
  }
  function nearPipe(x: number, y: number, cam: Vec3, t: Vec3, w: number, h: number) {
    const reach = loupeR(w, h, false) * 0.55;
    for (const run of RUNS) {
      const pts = run.map((q) => project(cam, t, q, w, h));
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay;
        const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - ax - u * dx, y - ay - u * dy) < reach) return true;
      }
    }
    return false;
  }
  function draw(time: number) {
    raf = 0;
    if (failed || !visible) return;
    try {
      render(time);
    } catch (error) {
      console.error("Repair scene stopped", error);
      stop();
    }
  }
  function render(time: number) {
    const dt = prev ? time - prev : 16.67;
    prev = time;
    if (dt > 3 && dt < 55) period = period * 0.89 + dt * 0.11;
    // Never faster than 60 fps: on a 120 Hz panel draw every second refresh, on 100 Hz every second (50 fps).
    const every = Math.max(1, Math.ceil((1000 / 60 - 0.35) / period));
    let moving = true;
    if (!last || time - last >= Math.max(1000 / 60 - 0.35, period * (every - 0.48))) {
      const elapsed = last ? Math.min(time - last, 50) : 16.67;
      last = time;
      const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      const { cam, t } = camera(w / h);
      const still = motion.matches;
      // The intro: the loupe opens on the riser and glides down it, through the elbow, joint by joint; holds
      // on the leak while it glows, watches the gap fill with solder, then closes on a dry joint.
      if (start && !still && !paused) clock += elapsed;
      const k = still ? T.end : clock;
      const intro = !still && start > 0 && k < T.end;
      let open = 0, pulse = 1;
      if (still) p = 1;
      else {
        p = smoother((k - T.repair) / (T.done - T.repair));
        if (start && k < T.end) {
          open = smoother((k - T.open) / 500) * (1 - smoother((k - T.close) / (T.end - T.close)));
          const u = Math.max(0, Math.min(1, (k - T.scan) / (T.hold - T.scan)));
          const [ax0, ay0] = along(u * u * (3 - 2 * u), cam, t, w, h);
          const [ax, ay] = keep(ax0, ay0, w, h, true);
          fx = ax0; fy = ay0;
          // A short trailing glide rounds the elbow instead of turning in one frame.
          if (!placed) { lx = ax; ly = ay; }
          const g = 1 - Math.exp(-elapsed / 110);
          lx += (ax - lx) * g; ly += (ay - ly) * g; lo = open; placed = true;
          if (k > T.hold && k < T.done) pulse = 0.82 + 0.18 * Math.cos((k - T.hold) * 0.006);
        }
      }
      // After the intro, the loupe follows a mouse over the drawing.
      if (!intro) {
        const m = still ? 1 : 1 - Math.exp(-elapsed / 90);
        // The loupe opens only over a pipe, never as an empty disc over the paper.
        const [tx, ty] = keep(hx, hy, w, h, false);
        const want = hover && nearPipe(hx, hy, cam, t, w, h) ? 1 : 0;
        if (hover && !placed) { lx = tx; ly = ty; fx = hx; fy = hy; placed = true; }
        if (hover) { lx += (tx - lx) * m; ly += (ty - ly) * m; fx += (hx - fx) * m; fy += (hy - fy) * m; }
        lo += (want - lo) * (still ? 1 : 1 - Math.exp(-elapsed / 120));
        if (Math.abs(tx - lx) < 0.3 && Math.abs(ty - ly) < 0.3 && Math.abs(hx - fx) < 0.3 && Math.abs(hy - fy) < 0.3) { lx = tx; ly = ty; fx = hx; fy = hy; }
        if (Math.abs(lo - want) < 0.02) lo = want;
        open = lo;
        moving = (hover && lo > 0 && (lx !== tx || ly !== ty || fx !== hx || fy !== hy)) || lo !== want;
      } else moving = !paused;
      if (pauseBtn && pauseBtn.hidden === intro) pauseBtn.hidden = !intro;
      // 2 device pixels per CSS pixel, never more: 1x screens get their edges supersampled.
      const cw = Math.max(1, Math.round(w * 2 * scale)), ch = Math.max(1, Math.round(h * 2 * scale)), sx = cw / w, sy = ch / h;
      const radius = loupeR(w, h, intro) * sx;
      const lens = [lx * sx, ch - ly * sy, radius, open], focus = [fx * sx, ch - fy * sy];
      // A closed loupe draws nothing, so its position does not count as a change.
      const key = [p, open ? [...lens, ...focus].map((v) => v.toFixed(3)).join() : 0, pulse.toFixed(3), cw, ch].join();
      if (key !== lastKey) {
        lastKey = key;
        submit({ type: "frame", w: cw, h: ch, cam, target: t, tan: TAN, e: jointStates(p), r: partStates(), lens, focus, mag: 1.9, pulse, first });
        first = false;
      }
    }
    if (moving) raf = requestAnimationFrame(draw);
  }
  function wake() {
    if (!raf && visible && !document.hidden && !failed) {
      prev = last = 0;
      raf = requestAnimationFrame(draw);
    }
  }
  function stop() {
    if (failed) return;
    failed = true;
    clearTimeout(watchdog);
    cancelAnimationFrame(raf);
    if (pauseBtn) pauseBtn.hidden = true;
    w.terminate();
    io.disconnect();
    inView.disconnect();
    ro.disconnect();
    document.removeEventListener("visibilitychange", wake);
    motion.removeEventListener("change", wake);
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerleave", onLeave);
    stage.removeEventListener("click", onStageClick);
    root.removeAttribute("data-live");
    fail();
  }
  // A mouse over the drawing carries the loupe (not touch: a finger would hide it).
  function onMove(ev: PointerEvent) {
    if (ev.pointerType === "touch" || !fine.matches) return;
    const r = stage.getBoundingClientRect();
    hx = ev.clientX - r.left;
    hy = ev.clientY - r.top;
    if (!hover && lo === 0) placed = false;
    hover = true;
    wake();
  }
  function onLeave() { hover = false; wake(); }
  function onStageClick(ev: MouseEvent) {
    if (!pauseBtn || pauseBtn.hidden) return;
    onPause();
    // A mouse or touch click leaves no focus on the button, so it hides again once the drawing plays
    // (a keyboard click has detail 0 and keeps its focus).
    if (ev.detail > 0) pauseBtn.blur();
  }
  function onPause() {
    paused = !paused;
    pauseBtn!.setAttribute("aria-pressed", String(paused));
    pauseBtn!.setAttribute("aria-label", paused ? "Play the drawing" : "Pause the drawing");
    wake();
  }
  const io = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) wake();
  });
  io.observe(stage);
  // Start the repair once most of the drawing is on screen (above the phone's sticky Call / Book bar).
  const inView = new IntersectionObserver((entries) => {
    const e = entries[entries.length - 1];
    const fills = e.rootBounds ? e.intersectionRect.height >= e.rootBounds.height * 0.7 : false;
    if (start || (e.intersectionRatio < 0.7 && !fills)) return;
    start = performance.now();
    inView.disconnect();
    wake();
  }, { threshold: [0.25, 0.4, 0.55, 0.7, 0.85, 1], rootMargin: `0px 0px ${innerWidth < 900 ? -96 : 0}px 0px` });
  inView.observe(stage);
  const ro = new ResizeObserver(wake);
  ro.observe(stage);
  document.addEventListener("visibilitychange", wake);
  motion.addEventListener("change", wake);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerleave", onLeave);
  // A click or tap anywhere on the drawing pauses or resumes it while it plays; the button's own
  // click (keyboard, or the play button shown while paused) arrives here too.
  stage.addEventListener("click", onStageClick);
  // Draw the opening frame now, even off screen, so the drawing is already there when a visitor arrives.
  try { render(performance.now()); } catch { stop(); }
}
