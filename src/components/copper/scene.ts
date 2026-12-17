import fragment from "./copper.frag?raw";
const vertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
export async function mount(root: HTMLElement, showFallback?: (root: HTMLElement) => void) {
  const revealFallback = () => {
    if (showFallback) {
      showFallback(root);
    } else {
      root.querySelectorAll<HTMLImageElement>("img[data-src]").forEach((img) => {
        if (!img.getAttribute("src")) img.src = img.dataset.src!;
      });
    }
  };
  const canvas = root.querySelector("canvas")!,
    plate = root.querySelector<HTMLElement>(".plate")!,
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  // Read-only measurement: counts actual submissions, not requestAnimationFrame callbacks.
  Object.defineProperty(canvas, "sceneFrames", { get: () => frame, configurable: true });
  if (motion.matches) {
    revealFallback();
    motion.addEventListener("change", () => { void mount(root, showFallback); }, { once: true });
    return;
  }
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) {
    revealFallback();
    return;
  }
  const prog = gl.createProgram();
  if (!prog) {
    revealFallback();
    return;
  }
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const s = gl.createShader(type);
    if (!s) {
      gl.deleteProgram(prog);
      revealFallback();
      return;
    }
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(prog, s);
    gl.deleteShader(s);
  }
  const parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
  gl.linkProgram(prog);
  // Wait for background shader compilation without stalling the main thread during scroll.
  if (parallel) {
    const ready = await new Promise<boolean>((resolve) => {
      let lost = false;
      const onLost = () => { lost = true; resolve(false); };
      canvas.addEventListener("webglcontextlost", onLost, { once: true });
      const poll = () => {
        if (lost || gl.isContextLost()) {
          canvas.removeEventListener("webglcontextlost", onLost);
          return resolve(false);
        }
        if (gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) {
          canvas.removeEventListener("webglcontextlost", onLost);
          return resolve(true);
        }
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    });
    if (!ready) {
      gl.deleteProgram(prog);
      revealFallback();
      return;
    }
  }
  if (gl.isContextLost() || !gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    revealFallback();
    return;
  }
  gl.useProgram(prog);
  const uniform = (n: string) => gl.getUniformLocation(prog, n),
    size = uniform("size"),
    progress = uniform("progress"),
    pointer = uniform("pointer"),
    clock = uniform("clock");
  const compact = matchMedia("(max-width: 899px)");
  const guide = root.querySelector<HTMLElement>(".callout")!;
  const button = root.querySelector<HTMLButtonElement>(".pause")!,
    steps = Array.from(root.querySelectorAll<HTMLElement>(".step")),
    ticks = root.querySelectorAll(".rule b"),
    countNode = root.querySelector(".count")?.firstChild ?? null,
    labelEl = root.querySelector(".call-label");
  // The shader and pointer timings describe exactly five repair stages.
  if (steps.length !== 5) {
    gl.deleteProgram(prog);
    revealFallback();
    return;
  }
  let p = 0,
    velocity = 0,
    lastStage = -1,
    px = 0,
    py = 0,
    x = 0,
    y = 0,
    paused = false,
    visible = false,
    raf = 0,
    last = 0,
    prev = 0,
    period = 16.67,
    failed = false,
    slow = 0,
    fast = 0,
    scale = 1,
    t = 0,
    dirty = true,
    lastGuideOp = "",
    lastGuideTf = "";
  let start = 0,
    travel = 1,
    w = 1,
    h = 1,
    checkLayout = true;
  function layout() {
    const rect = root.getBoundingClientRect();
    start = scrollY + rect.top - (parseFloat(getComputedStyle(plate).top) || 0);
    travel = Math.max(1, root.offsetHeight - plate.offsetHeight);
    w = Math.max(1, plate.clientWidth);
    h = Math.max(1, plate.clientHeight);
    checkLayout = false;
  }
  // Project the same local feature as the orthographic drawing into the overlay.
  function mark(stage: number) {
    const smooth = (a: number, b: number, v: number) => {
      const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const mob = 1 - smooth(0.64, 1, w / h),
      ang = 0.2 + 0.14 * mob,
      close = smooth(0.44, 0.68, p) * (1 - smooth(0.81, 1, p)),
      k = (1 - 0.34 * mob) * (1 + 0.21 * close) * h;
    const a =
      stage === 0
        ? 0.97
        : stage === 3
          ? Math.max(
              -1.57,
              Math.min(1.57, -1.7 + 3.53 * smooth(0.6, 0.8, p)),
            )
          : 0.48;
    const r = stage === 0 ? 0.159 : 0.143;
    let u = (stage === 0 ? 0.202 : 0.322) * 0.8660254 - 0.5 * r * Math.cos(a),
      v = r * Math.sin(a);
    if (stage === 1) {
      const lift = smooth(0.265, 0.37, p),
        away = smooth(0.355, 0.465, p);
      u = -0.095 * away;
      v = 0.37 * lift + (0.55 + 0.30 * mob) * away;
    }
    if (stage === 2) v -= (1 - smooth(0.315, 0.49, p)) * (0.78 + 0.27 * mob);
    u -= 0.12 * close;
    v -= 0.018 * close;
    // Fade out before switching the point of interest, in either direction.
    const from = [0, 0.2, 0.49, 0.6, 0.8][stage];
    const to = [0.2, 0.35, 0.6, 0.8, 1][stage];
    const enter = stage === 0 ? 1 : smooth(from, from + 0.035, p);
    const exit = stage === 4 ? 0 : smooth(to - 0.035, to, p);
    const op = String(enter * (1 - exit));
    if (op !== lastGuideOp) {
      guide.style.opacity = op;
      lastGuideOp = op;
    }
    // Point beside the hole and the moving silver front, not over them.
    const inset = stage === 0 || stage === 3 ? 14 : 0;
    // Keep the entire leader on the label side of the seam, even on phones.
    const clearance = stage >= 3 ? (compact.matches ? -24 : 38) : 0;
    const gx = Math.round((clearance + (0.56 - 0.06 * mob) * w + k * (Math.cos(ang) * u - Math.sin(ang) * v + x * 0.006)) * 10) / 10;
    const gy = Math.round(((1 - (0.48 - 0.02 * mob)) * h + inset - k * (Math.sin(ang) * u + Math.cos(ang) * v + y * 0.006)) * 10) / 10;
    const tf = compact.matches
      ? `translate3d(${gx}px, ${gy}px, 0) translateX(-100%) scaleX(-1)`
      : `translate3d(${gx}px, ${gy}px, 0)`;
    if (tf !== lastGuideTf) {
      guide.style.transform = tf;
      lastGuideTf = tf;
    }
  }
  function setStage(s: number) {
    if (s !== lastStage) {
      steps.forEach((el, i) => el.toggleAttribute("data-current", i === s));
      ticks.forEach((el, i) => el.toggleAttribute("data-next", i > s));
      if (countNode) countNode.textContent = `0${s + 1} `;
      if (labelEl) labelEl.textContent = steps[s]?.firstElementChild?.textContent ?? "";
      root.toggleAttribute("data-tested", s === steps.length - 1);
      lastStage = s;
    }
  }
  // Follow actual page position, not wheel units or input-event frequency.
  // Exact critically damped step, with a bounded lead for big wheel notches
  // and PageDown. Never queue gestures or carry momentum past a reversal.
  function follow(target: number, ms: number) {
    const gap = target - p;
    if (paused || !last || Math.abs(gap) < 0.0002) {
      p = target;
      velocity = 0;
      return;
    }
    if (velocity * gap < 0) velocity = 0;
    const dt = Math.min(ms, 32) / 1000;
    const rate = 19;
    // Limit sustained travel to one caption per second, even on an
    // accelerated wheel. Small corrections still ease into position.
    const maxSpeed = 1 / steps.length;
    const lead = Math.min(Math.abs(gap), (2 * maxSpeed) / rate);
    const speed = Math.abs(velocity);
    const decay = Math.exp(-rate * dt);
    const slope = rate * lead - speed;
    const advance = lead - (lead + slope * dt) * decay;
    p += Math.sign(gap) * Math.min(advance, maxSpeed * dt, Math.abs(gap));
    velocity = Math.sign(gap) * (speed + rate * slope * dt) * decay;
  }
  function draw(time: number) {
    raf = 0;
    if (failed || !visible) return;
    try {
      render(time);
    } catch (error) {
      // A broken first frame or later update must not leave the canvas over the photos.
      console.error("Copper repair animation stopped", error);
      fallback();
    }
  }
  function render(time: number) {
    // A preference can change before the browser delivers its change event.
    if (motion.matches) return sync();
    if (checkLayout) layout();
    const target = Math.max(0, Math.min(1, (scrollY - start) / travel));
    // Keep a whole refresh cadence across idle and motion (e.g. 50 at 100 Hz).
    const dt = prev ? time - prev : 16.67;
    prev = time;
    if (dt > 3 && dt < 55) period = period * 0.89 + dt * 0.11;
    const every = Math.max(1, Math.ceil((1000 / 60 - 0.35) / period));
    if (!last || time - last >= Math.max(1000 / 60 - 0.35, period * (every - 0.48))) {
      const elapsed = last ? time - last : 16.67;
      follow(target, elapsed);
      last = time;
      if (!paused) t += Math.min(elapsed, 50) * 0.001;
      if (elapsed > 34) {
        slow++;
        fast = 0;
      } else {
        slow = 0;
        fast = elapsed < 22 ? fast + 1 : 0;
      }
      if (slow >= 6) {
        scale = Math.max(0.5, scale - 0.12);
        slow = 0;
      }
      if (fast >= 300) {
        scale = Math.min(1, scale + 0.06);
        fast = 0;
      }
      const d = Math.min(devicePixelRatio, 2) * scale;
      const width = Math.max(1, Math.round(w * d)),
        height = Math.max(1, Math.round(h * d));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl!.viewport(0, 0, width, height);
      }
      const s = Math.min(steps.length - 1, Math.floor(p * steps.length));
      setStage(s);
      // On a fast native exit, reveal the promises without speeding through the repair.
      root.toggleAttribute("data-exiting", scrollY > start + travel);
      if (!paused) {
        const mix = 1 - Math.exp(-elapsed / 110);
        x += (px - x) * mix;
        y += (py - y) * mix;
      }
      mark(s);
      gl!.uniform2f(size, width, height);
      gl!.uniform2f(pointer, x, y);
      gl!.uniform1f(progress, p);
      gl!.uniform1f(clock, t);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      // WebGL can report a failed draw without throwing. Only synchronize on startup.
      if (!frame && gl!.getError() !== gl!.NO_ERROR) return fallback();
      frame++;
      dirty = false;
    }
    if (!paused || dirty) raf = requestAnimationFrame(draw);
  }
  function wake() {
    if (!raf && visible && !document.hidden && !failed && !motion.matches) {
      prev = last = 0;
      raf = requestAnimationFrame(draw);
    }
  }
  function invalidate() {
    dirty = true;
    wake();
  }
  function sync() {
    const live = !failed && !motion.matches;
    const activating = live && !root.hasAttribute("data-live");
    root.toggleAttribute("data-live", live);
    if (!live) {
      revealFallback();
      setStage(steps.length - 1);
    }
    checkLayout = true;
    // Keep the pinned height even in a background tab. Paint once at the
    // restored offset; the visibility check below suspends subsequent frames.
    if (activating) {
      const wasVisible = visible;
      visible = true;
      last = 0;
      draw(performance.now());
      visible = wasVisible;
    }
    if (failed || !visible || document.hidden || motion.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else invalidate();
  }
  function fallback() {
    // Collapsing the pinned travel mid-repair would leave the photos far above the viewport.
    const pinned = root.hasAttribute("data-live") && scrollY > start && scrollY <= start + travel;
    failed = true;
    io.disconnect();
    ro.disconnect();
    removeEventListener("scroll", invalidate);
    document.removeEventListener("visibilitychange", sync);
    motion.removeEventListener("change", sync);
    canvas.removeEventListener("webglcontextlost", fallback);
    sync();
    if (pinned) scrollTo({ top: start, behavior: "instant" });
  }
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  canvas.addEventListener("webglcontextlost", fallback);
  const io = new IntersectionObserver((entries) => {
    // Tab and immediate reverse scroll can queue exit and re-entry together.
    visible = entries[entries.length - 1].isIntersecting;
    sync();
  });
  io.observe(plate);
  const ro = new ResizeObserver(() => {
    checkLayout = true;
    invalidate();
  });
  ro.observe(plate);
  ro.observe(document.body);
  addEventListener("scroll", invalidate, { passive: true });
  plate.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") {
      const r = plate.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const axis = (v: number) => Math.max(-1, Math.min(1, 2 * v - 1));
      px = axis((e.clientX - r.left) / r.width);
      py = axis((e.clientY - r.top) / r.height);
    }
  });
  plate.addEventListener("pointerleave", () => {
    px = py = 0;
  });
  button.addEventListener("click", () => {
    paused = !paused;
    button.setAttribute("aria-pressed", String(paused));
    invalidate();
  });
  sync();
}
