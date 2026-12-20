import heroFragSource from "./burin-hero.frag?raw";
import fullFragSource from "./burin.frag?raw";

const VERT_SOURCE = `#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const UNIFORMS = ["view", "bend", "joint", "loom", "page", "hand", "reveal"];

async function compileProgram(gl, parallel, fragSource, isAborted) {
  if (gl.isContextLost() || isAborted()) return null;
  const program = gl.createProgram();
  if (!program) return null;
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  }
  const vs = attach(gl.VERTEX_SHADER, VERT_SOURCE);
  const fs = attach(gl.FRAGMENT_SHADER, fragSource);
  gl.linkProgram(program);
  gl.flush();
  // Let the GPU process compile and link asynchronously instead of blocking first paint or input.
  if (parallel) {
    while (
      !gl.isContextLost() &&
      !isAborted() &&
      gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === false
    ) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  } else {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  if (gl.isContextLost()) return null;
  if (isAborted()) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    return null;
  }
  const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
  const errorLog = linked
    ? ""
    : [gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs), gl.getProgramInfoLog(program)]
        .filter(Boolean)
        .join("\n");
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!linked) {
    gl.deleteProgram(program);
    throw Error(errorLog || "Pressure plate shader link failed");
  }
  const u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
  return { program, u };
}

// The small overscan belongs to the page, not the viewport. On a display faster than
// our drawing rate even an intervening spring step carries every cut along with its text.
export async function pressPlate(root, spring) {
  const canvas = root.querySelector("canvas"),
    hero = root.querySelector("[data-mouth]");
  const repair = root.querySelector("[data-repair]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)"),
    contrast = matchMedia("(forced-colors: active)");
  if (!spring || !canvas) return fallback(root);
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "default",
  });
  if (!gl) return fallback(root);
  // Enable parallel compilation before compileShader/linkProgram so ANGLE compiles off the GPU main thread.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const events = new AbortController(),
    options = { signal: events.signal };
  const isAborted = () => events.signal.aborted;

  const bed = repair.querySelector(".joint-bed"),
    cuts = root.querySelector(".press-cuts");
  const fixture = root.querySelector('[data-service="fixtures"]'),
    foot = root.querySelector(".order-foot");
  const initialScroll = -spring.y.get();
  const rootRect = root.getBoundingClientRect();
  const bedRect = bed.getBoundingClientRect();
  // Stay clear of both the repair offset (level - T) and copper spray reach (~level - 3.75 * jr).
  const approxCutoff = bedRect.top - rootRect.top - bedRect.height * 0.25;
  const initialY = -rootRect.top;
  const approxSliceBottom = Math.max(0, initialY - innerHeight * 0.17) + innerHeight * 1.34;
  // Use the fast Stage 1 hero shader only when the initial viewport slice (+ overscan) stays above the cutoff.
  const useHeroFirst = approxSliceBottom < approxCutoff;
  let active = await compileProgram(
    gl,
    parallel,
    useHeroFirst ? heroFragSource : fullFragSource,
    isAborted,
  );
  if (!active || gl.isContextLost()) return fallback(root);
  gl.useProgram(active.program);

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
  const stats = (canvas.press = {
    draws: 0,
    ratio: 1,
    stride: 1,
    opening: true,
    stage: useHeroFirst ? "hero" : "full",
    reveal: 0,
  });
  const REVEAL_MS = 1600;
  const REVEAL_SCROLL_MS = 420;
  const startsScrolled = Math.max(initialScroll, -spring.y.get()) > innerHeight * 0.45;
  let w,
    h,
    vh,
    top,
    extent,
    level,
    outlet,
    mouthEnd,
    margin,
    turnRadius = 0,
    loomStart = 0,
    loomEnd = 0,
    repairRadius = 0,
    origin = NaN;
  let bendArgs = null,
    jointArgs = null,
    loomArgs = null;
  let scale = 1,
    scroll = -spring.y.get(),
    px = 0,
    py = 0,
    drawnPx = 0,
    drawnPy = 0,
    opening = 0,
    reveal = reduce.matches || startsScrolled ? 1 : 0;
  let raf = 0,
    revealRaf = 0,
    pending = 0,
    pointerTimer = 0,
    engraveTimer = 0,
    dischargeTimer = 0,
    lastMeasuredKey = "",
    impressed = false,
    visible = true,
    last = -Infinity,
    lastPointerPaint = -Infinity,
    first = performance.now(),
    revealStart = first,
    revealAccelFrom = 0,
    revealAccelAt = 0,
    previous = 0;
  let interval = 16.667,
    cost = 0,
    headroom = 0,
    samples = [];
  stats.reveal = reveal;

  function syncStaticUniforms() {
    if (!active) return;
    if (bendArgs) gl.uniform4f(active.u.bend, ...bendArgs);
    if (jointArgs) gl.uniform4f(active.u.joint, ...jointArgs);
    if (loomArgs) gl.uniform4f(active.u.loom, ...loomArgs);
  }

  function allocate() {
    stats.ratio = Math.min(devicePixelRatio || 1, 2) * scale;
    canvas.width = Math.round(w * stats.ratio);
    canvas.height = Math.round(h * stats.ratio);
    canvas.style.height = h + "px";
    gl.viewport(0, 0, canvas.width, canvas.height);
    origin = NaN;
  }

  // Each rule starts in a groove on one riser and ends in a groove on the other.
  // Measure the real row boxes: prices, confirmation tags and font swaps can wrap.
  function engrave(box, left, right, radius, jr) {
    const paths = [];
    function stroke(d, color, width) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      for (const [name, value] of Object.entries({
        d,
        stroke: color,
        "stroke-width": width,
        fill: "none",
      }))
        p.setAttribute(name, value);
      paths.push(p);
    }
    const rows = [...fixture.querySelectorAll("caption,tr")].map((el) =>
      el.getBoundingClientRect(),
    );
    const ends = rows.map((row) => row.bottom - box.top - 0.5);
    const start = ends[0] - Math.min(w * 0.065, 80),
      end = ends.at(-1) + Math.min(w * 0.075, 100);
    for (const [i, row] of rows.entries()) {
      const frac = i / (rows.length - 1),
        t = (frac * 1.86 - 0.93) * radius;
      const x = left - t,
        y = ends[i],
        dx = row.left - box.left,
        ex = row.right - box.left,
        rx = right - t;
      const lead = Math.min((y - start) * 0.75, (dx - x) * 1.4),
        tail = Math.min((end - y) * 0.75, (rx - ex) * 1.4);
      const d = `M${x} ${start - 1} V${y - lead} Q${x} ${y} ${dx} ${y} H${ex} Q${rx} ${y} ${rx} ${y + tail} V${end + 1}`;
      stroke(d, "#456574", w < 700 ? 1.8 : 2.5);
      stroke(d, i % 2 ? "#a5cbd2" : "#b0c2be", 0.95);
    }
    // Pick up a plate rule exactly at its CSS edge (including its ink).
    // The early cuts follow the loaded shoulder before turning into prices.
    const estimate = root.querySelector(".estimate");
    const ruleColors = new Map();
    const ruleColor = (el) => {
      if (el === estimate) return getComputedStyle(el).borderTopColor;
      const scope = el.closest("[data-service], .order-lines") || el;
      let c = ruleColors.get(scope);
      if (!c) {
        c = getComputedStyle(el.querySelector("td") || el).borderBottomColor;
        ruleColors.set(scope, c);
      }
      return c;
    };
    for (const el of [estimate, ...root.querySelectorAll(".tariff tr,.order-lines a")]) {
      if (fixture.contains(el)) continue;
      const b = el.getBoundingClientRect(),
        flip = repair.contains(el);
      const x = (flip ? repair.getBoundingClientRect().left : b.right) - box.left;
      const y = (el === estimate ? b.top + 0.5 : b.bottom - 0.5) - box.top;
      const sink = (flip ? left : right) - 0.3 * radius,
        span = sink - x;
      const feed =
        el === estimate || !!el.closest('[data-service="drains"],[data-service="water-heaters"]');
      const rise = Math.min(feed ? 56 : 23, Math.abs(span) * (feed ? 0.85 : 0.29));
      const pigment = ruleColor(el);
      stroke(
        `M${x} ${y} C${x + span * 0.62} ${y} ${sink} ${y} ${sink} ${y + (el === estimate ? rise : -rise)}`,
        pigment,
        1,
      );
    }
    for (const link of root.querySelectorAll(".coverage")) {
      const b = link.getBoundingClientRect(),
        label = link.firstElementChild;
      const range = document.createRange();
      range.selectNodeContents(label.firstChild);
      const lastRect = Array.from(range.getClientRects()).at(-1);
      if (!lastRect) continue;
      const x = b.left - box.left,
        y = b.top - box.top - 0.5,
        base = lastRect.bottom - box.top + 4;
      const tip = Math.min(lastRect.right - box.left + 5, b.right - box.left - 1),
        lip = Math.min(9, (base - y) / 3);
      stroke(
        `M${x + 2} ${y} Q${x - lip} ${y} ${x - lip} ${y + lip} V${base - lip} Q${x - lip} ${base} ${x + 2} ${base} H${tip} m-5 -3.4 l5 3.4 -5 3.4`,
        link.closest('[data-repair],[data-service="fixtures"],[data-service="sewer-lines"]')
          ? "#accad0"
          : "#ddb18e",
        1.25,
      );
    }
    cuts.replaceChildren(...paths);
    loomStart = start;
    loomEnd = end;
    repairRadius = jr;
    loomArgs = [start, end, radius, jr];
    gl.uniform4f(active.u.loom, ...loomArgs);
  }

  // Eight indexed blades leave the end of the shaft. Unroll each one on its
  // own quarter ellipse before it becomes one row of the footer stationery.
  // Draw across the DOM seam in one coordinate system, including the waves
  // behind the real footer links. There is no overlaid stock at the elbow.
  const footer = document.querySelector(".site-footer");
  const svgNS = "http://www.w3.org/2000/svg";
  const returnPlate = document.createElementNS(svgNS, "svg");
  returnPlate.setAttribute("aria-hidden", "true");
  returnPlate.setAttribute("focusable", "false");
  returnPlate.classList.add("return-plate");

  function discharge(box, right, shaft) {
    const footerBox = footer.getBoundingClientRect();
    const offset = outlet - (footerBox.top - box.top);
    const height = footerBox.height - offset;
    returnPlate.style.top = `${offset}px`;
    returnPlate.style.height = `${height}px`;
    const hinge = right - Math.min(163, w * 0.16);
    const neck = Math.min(66, w * 0.077);
    const pitch = 24,
      period = 96;
    const fixed = (n) => n.toFixed(2);
    const paths = [];
    for (let i = 0; i < 8; i++) {
      const points = [],
        x = right + shaft * ((i / 7) * 1.86 - 0.93);
      const depth = neck + pitch * i;
      function edge(cx, cy, dx, dy, halfWidth) {
        const norm = halfWidth / Math.hypot(dx, dy);
        points.push([
          [cx - dy * norm, cy + dx * norm],
          [cx + dy * norm, cy - dx * norm],
        ]);
      }
      edge(x, -1, 0, 1, 0.55);
      for (let j = 0; j <= 48; j++) {
        const t = j / 48,
          a = (t * Math.PI) / 2;
        edge(
          hinge + (x - hinge) * Math.cos(a),
          depth * Math.sin(a),
          -(x - hinge) * Math.sin(a),
          depth * Math.cos(a),
          0.55 + 1.95 * t * t * (3 - 2 * t),
        );
      }
      const outline = [...points.map((p) => p[0]), ...points.reverse().map((p) => p[1])];
      const wave = [`M${fixed(hinge)},${fixed(depth)}`];
      // A horizontal tangent at either end of each half-wave meets the
      // neighboring half (and the ellipse) without a corner or doubled cut.
      for (let dx = 0; dx < hinge + period; dx += period) {
        wave.push("c-16 0 -32 18 -48 18s-32 -18 -48 -18");
      }
      paths.push(
        `<path fill="url(#return-ink-${i})" d="M${outline.map((p) => p.map(fixed).join(",")).join(" ")}Z"/>`,
        `<path fill="none" stroke="#213f66" stroke-width="5" d="${wave.join(" ")}"/>`,
      );
    }
    // Past the eighth impression the plate repeats its established pitch.
    const topPos = neck + pitch * 8;
    const defs = Array.from(
      { length: 8 },
      (_, i) =>
        `<linearGradient id="return-ink-${i}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${neck + i * pitch}"><stop stop-color="${i % 2 ? "#b0c2be" : "#a5cbd2"}"/><stop offset="1" stop-color="#213f66"/></linearGradient>`,
    );
    defs.push(
      `<pattern id="return-stock" patternUnits="userSpaceOnUse" x="${hinge - 24}" y="${topPos - 2.5}" width="96" height="24"><path fill="none" stroke="#213f66" stroke-width="5" d="M-24 20.5 C-8 20.5 8 2.5 24 2.5 S56 20.5 72 20.5 S104 2.5 120 2.5"/></pattern>`,
    );
    returnPlate.innerHTML = `<defs>${defs.join("")}</defs>${paths.join("")}<rect x="0" y="${topPos - 2.5}" width="100%" height="100%" fill="url(#return-stock)"/>`;
  }

  function sizeViewport() {
    vh = innerHeight;
    margin = Math.ceil(vh * 0.17);
    h = vh + 2 * margin;
  }

  function measure(deferDecorations = false) {
    const box = root.getBoundingClientRect(),
      slot = bed.getBoundingClientRect();
    const heroBox = hero.getBoundingClientRect();
    const footBox = foot.getBoundingClientRect();
    const footerBox = footer.getBoundingClientRect();
    const key = `${Math.round(box.width)},${Math.round(box.height)},${Math.round(heroBox.height)},${Math.round(slot.height)},${Math.round(footBox.bottom - box.top)},${Math.round(footerBox.height)}`;
    if (!deferDecorations && key === lastMeasuredKey) return;
    lastMeasuredKey = key;
    top = box.top - spring.y.get();
    extent = box.height;
    w = box.width;
    sizeViewport();
    const mobile = w < 700,
      r = mobile ? clamp(w * 0.081, 22, 44) : clamp(w * 0.059, 45, 102);
    const R = Math.min(w * 0.146, 230),
      right = (mobile ? 0.953 : 0.899) * w,
      left = (mobile ? 0.058 : 0.082) * w;
    const shaft = Math.min(w * (mobile ? 0.022 : 0.019), 34);
    const jr = Math.min(slot.height * 0.148, (right - left) * 0.108);
    level = slot.top - box.top + slot.height * 0.51;
    turnRadius = Math.min(slot.height * 0.255, (right - left) * 0.17);
    mouthEnd = heroBox.bottom - box.top;
    outlet = footBox.bottom - box.top + 5;
    bendArgs = [(mobile ? 0.785 : 0.793) * w - R, R, r * 1.33, r];
    jointArgs = [left, right, level, turnRadius];
    repairRadius = jr;
    gl.uniform4f(active.u.bend, ...bendArgs);
    gl.uniform4f(active.u.joint, ...jointArgs);
    clearTimeout(engraveTimer);
    clearTimeout(dischargeTimer);
    engraveTimer = 0;
    dischargeTimer = 0;
    if (deferDecorations && useHeroFirst) {
      // Hero Stage 1 shader only uses shaft (loom.z) and jr (loom.w); paint hero Frame 1 first,
      // then build the offscreen/delayed SVG rules (.press-cuts fades in after 350ms) and footer waves.
      loomArgs = [loomStart || extent, loomEnd || extent, shaft, jr];
      gl.uniform4f(active.u.loom, ...loomArgs);
      allocate();
      paint(performance.now(), true);
      engraveTimer = setTimeout(() => {
        engraveTimer = 0;
        if (isAborted() || !active) return;
        engrave(root.getBoundingClientRect(), left, right, shaft, jr);
        syncStaticUniforms();
        if (stats.stage === "full") paint(performance.now(), true);
      }, 0);
      dischargeTimer = setTimeout(() => {
        dischargeTimer = 0;
        if (isAborted()) return;
        discharge(root.getBoundingClientRect(), right, shaft);
      }, 48);
    } else {
      engrave(box, left, right, shaft, jr);
      discharge(box, right, shaft);
      allocate();
      paint(performance.now(), true);
    }
  }

  function paint(now, force = false) {
    if (events.signal.aborted || !w || document.hidden || !visible || contrast.matches) return;
    const y = scroll - top,
      next = Math.floor(clamp(y - margin, 0, Math.max(0, extent - h)));
    const outside =
      next !== origin && (!Number.isFinite(origin) || y < origin || y + vh > origin + h);
    // The native layer carries the complete last impression on skipped frames.
    // A restoration/large jump may bypass the throttle rather than uncover blank stock.
    const dt = now - last;
    if (!force && !outside && dt < Math.max(1000 / 60 - 0.5, interval * stats.stride - 0.9)) {
      // A final spring pose or pointer sample need not have another event.
      if (!pending && !reduce.matches)
        pending = requestAnimationFrame((t) => {
          pending = 0;
          paint(t);
        });
      return;
    }
    if (pending) {
      cancelAnimationFrame(pending);
      pending = 0;
    }
    if (pointerTimer) {
      clearTimeout(pointerTimer);
      pointerTimer = 0;
    }
    if (reduce.matches && !force && !outside) return;
    if (stats.draws > 30 && dt < Math.max(38, interval * stats.stride * 2.6) && !reduce.matches) {
      const slow = dt > Math.max(27, interval * stats.stride * 1.65);
      cost = slow ? cost + 1 : Math.max(0, cost - 0.25);
      headroom = slow ? 0 : headroom + 1;
      if (cost > 14 && stats.ratio > 0.8) {
        scale = Math.max(0.5, scale * 0.85);
        allocate();
        cost = 0;
        headroom = 0;
      } else if (headroom > 420 && scale < 1) {
        scale = Math.min(1, scale + 0.06);
        allocate();
        headroom = 0;
      }
    }
    if (origin !== next && (outside || force || !Number.isFinite(origin))) {
      origin = next;
      canvas.style.transform = `translate3d(0,${origin}px,0)`;
    }
    if (!impressed) {
      first = now;
      revealStart = now;
      previous = now;
    }
    // Position, not a timer, closes the union as the actual repair passes through view.
    const progress = clamp((y + vh * 0.84 - level) / (vh * 0.64), 0, 1);
    const closure = reduce.matches ? 0.57 : progress * progress * (3 - 2 * progress);
    const u = active.u;
    gl.uniform4f(u.view, w, h, origin, stats.ratio);
    gl.uniform4f(u.page, mouthEnd, outlet, extent, closure);
    gl.uniform4f(
      u.hand,
      reduce.matches ? 1 : opening,
      reduce.matches ? 0 : scroll,
      reduce.matches ? 0 : px,
      reduce.matches ? 0 : py,
    );
    gl.uniform1f(u.reveal, reduce.matches ? 1 : reveal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawnPx = px;
    drawnPy = py;
    last = now;
    stats.draws++;
    stats.reveal = reveal;
    if (!impressed) {
      impressed = true;
      root.classList.add("impressed");
    }
  }
  function cancelReveal() {
    if (revealRaf) {
      cancelAnimationFrame(revealRaf);
      revealRaf = 0;
    }
  }
  function tickReveal(now) {
    revealRaf = 0;
    if (events.signal.aborted || reduce.matches || document.hidden || !visible || contrast.matches) {
      reveal = 1;
      stats.reveal = 1;
      return;
    }
    const t = clamp((now - revealAccelAt) / REVEAL_SCROLL_MS, 0, 1);
    const eased = 1 - (1 - t) * (1 - t) * (1 - t);
    reveal = revealAccelFrom + (1 - revealAccelFrom) * eased;
    paint(now, reveal >= 1);
    if (reveal < 1) revealRaf = requestAnimationFrame(tickReveal);
  }
  function finishOpening() {
    // Keep the current phase when scrolling interrupts the opening wave,
    // while smoothly finishing any in-flight ink reveal so it never freezes or pops.
    stats.opening = false;
    cancelAnimationFrame(raf);
    raf = 0;
    if (reveal < 1 && !revealRaf && !reduce.matches && !events.signal.aborted && !document.hidden && visible && !contrast.matches) {
      revealAccelFrom = reveal;
      revealAccelAt = performance.now();
      revealRaf = requestAnimationFrame(tickReveal);
    }
  }
  function intro(now) {
    raf = 0;
    if (reduce.matches || document.hidden || !visible || contrast.matches) {
      reveal = 1;
      stats.reveal = 1;
      finishOpening();
      return;
    }
    const dt = now - previous;
    previous = now;
    if (dt > 2 && dt < 40 && samples.length < 42) {
      samples.push(dt);
      if (samples.length > 5) {
        interval = [...samples].sort((a, b) => a - b)[Math.floor(samples.length * 0.3)];
        stats.stride = clamp(Math.ceil((1000 / 60 - 0.45) / interval), 1, 8);
      }
    }
    const prevReveal = reveal;
    if (reveal < 1) {
      const rt = clamp((now - revealStart) / REVEAL_MS, 0, 1);
      const smooth = rt * rt * (3 - 2 * rt);
      const easeOut = 1 - (1 - rt) * (1 - rt);
      reveal = 0.35 * easeOut + 0.65 * smooth;
    }
    opening = clamp((now - first) / 1950, 0, 1);
    const finishedReveal = prevReveal < 1 && reveal >= 1;
    if (opening === 1) {
      reveal = 1;
      finishOpening();
    }
    paint(now, opening === 1 || finishedReveal);
    if (stats.opening) raf = requestAnimationFrame(intro);
  }
  const unsubscribe = spring.y.on("change", (position) => {
    finishOpening();
    scroll = -position;
    paint(document.timeline.currentTime ?? performance.now());
  });
  const POINTER_IDLE_MS = 150;
  const POINTER_PX_STEP = 0.06;
  const POINTER_PY_STEP = 0.08;
  function pointerNeedsPaint() {
    if (reduce.matches || document.hidden || !visible || contrast.matches || stats.opening || !w)
      return false;
    const y = scroll - top;
    if (y >= outlet) return false;
    const pipeVisible = !(y >= loomStart && y + vh <= loomEnd);
    if (pipeVisible && Math.abs(px - drawnPx) >= POINTER_PX_STEP) return true;
    const progress = clamp((y + vh * 0.84 - level) / (vh * 0.64), 0, 1);
    const closure = progress * progress * (3 - 2 * progress);
    const sprayVisible =
      closure < 0.88 && y < level + repairRadius * 3 && y + vh > level - repairRadius * 5;
    return sprayVisible && Math.abs(py - drawnPy) >= POINTER_PY_STEP;
  }
  function schedulePointerPaint() {
    if (!pointerNeedsPaint()) return;
    const now = performance.now();
    const wait = POINTER_IDLE_MS - (now - lastPointerPaint);
    if (wait <= 0) {
      lastPointerPaint = now;
      paint(now);
    } else if (!pointerTimer) {
      pointerTimer = setTimeout(() => {
        pointerTimer = 0;
        if (!pointerNeedsPaint()) return;
        const t = performance.now();
        lastPointerPaint = t;
        paint(t);
      }, wait);
    }
  }
  function input(x, y) {
    if (reduce.matches) return;
    px = x;
    py = y;
    paint(document.timeline.currentTime ?? performance.now());
  }
  addEventListener(
    "pointermove",
    (e) => {
      if (reduce.matches || !w || !vh) return;
      px = (2 * e.clientX) / w - 1;
      py = (2 * e.clientY) / vh - 1;
      schedulePointerPaint();
    },
    { ...options, passive: true },
  );
  addEventListener(
    "keydown",
    (e) => {
      if (["Tab", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(e.key))
        input(px > 0.3 ? -0.8 : 0.8, -py);
    },
    options,
  );
  function visibility() {
    if (contrast.matches) {
      impressed = false;
      root.classList.remove("impressed");
    }
    opening = 1;
    reveal = 1;
    stats.reveal = 1;
    cancelReveal();
    finishOpening();
    paint(performance.now(), true);
  }
  const observer = new ResizeObserver(() => measure(false));
  [root, hero, repair, fixture, foot, footer].forEach((n) => observer.observe(n));
  // The phone address bar can resize the viewport on every step of a fling.
  // ResizeObserver handles geometry changes. Don't recut every price for height alone.
  addEventListener(
    "resize",
    () => {
      if (vh === innerHeight && stats.ratio === Math.min(devicePixelRatio || 1, 2) * scale) return;
      sizeViewport();
      allocate();
      paint(performance.now(), true);
    },
    options,
  );
  reduce.addEventListener("change", visibility, options);
  contrast.addEventListener("change", visibility, options);
  document.addEventListener("visibilitychange", visibility, options);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible) {
      reveal = 1;
      stats.reveal = 1;
      cancelReveal();
      finishOpening();
    } else paint(performance.now(), true);
  });
  function stop() {
    cancelAnimationFrame(pending);
    cancelReveal();
    clearTimeout(pointerTimer);
    clearTimeout(engraveTimer);
    clearTimeout(dischargeTimer);
    pointerTimer = 0;
    engraveTimer = 0;
    dischargeTimer = 0;
    impressed = false;
    stats.opening = false;
    cancelAnimationFrame(raf);
    raf = 0;
    unsubscribe();
    events.abort();
    io.disconnect();
    observer.disconnect();
    if (active && !gl.isContextLost()) {
      gl.deleteProgram(active.program);
      active = null;
    }
    returnPlate.remove();
    fallback(root);
  }
  try {
    footer.prepend(returnPlate);
    io.observe(root);
    canvas.addEventListener("webglcontextlost", stop, { ...options, once: true });
    if (gl.isContextLost()) return stop();
    measure(true);
    if (!reduce.matches && stats.opening) raf = requestAnimationFrame(intro);
    else {
      reveal = 1;
      stats.reveal = 1;
      finishOpening();
    }
    if (useHeroFirst && !isAborted()) {
      // Upgrade from the fast Stage 1 hero shader to the full pressure-plate shader in the background.
      compileProgram(gl, parallel, fullFragSource, isAborted)
        .then((full) => {
          if (!full || isAborted() || gl.isContextLost()) {
            if (full && !gl.isContextLost()) gl.deleteProgram(full.program);
            return;
          }
          const prev = active;
          active = full;
          gl.useProgram(active.program);
          syncStaticUniforms();
          if (prev) gl.deleteProgram(prev.program);
          stats.stage = "full";
          paint(performance.now(), true);
        })
        .catch(() => {
          if (!isAborted()) stop();
        });
    }
  } catch {
    stop();
  }
}

function fallback(root) {
  // Photos change the height of preceding services. Keep the line being read in
  // place, including when the GPU context disappears while a tab is in the background.
  const spring = window.smoothScroll;
  const header = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
  const anchor =
    spring &&
    scrollY > 0 &&
    Array.from(
      document.querySelectorAll(
        "[data-service] h2, .account-note, .tariff tr, .coverage, .last-order h2, .order-lines a, .site-footer",
      ),
    ).find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.bottom > header && rect.top < innerHeight;
    });
  const before = anchor ? anchor.getBoundingClientRect().top : 0;
  root.classList.remove("impressed");
  document.documentElement.classList.remove("press-ready");
  if (!anchor) return;
  // Wait for the spring's ResizeObserver to extend the spacer before scrolling.
  const native = scrollY;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (scrollY !== native) return;
      const y = anchor.getBoundingClientRect().top - spring.y.get() - before;
      window.scrollTo({ top: y, behavior: "instant" });
      spring.scrollY.set(scrollY);
      spring.y.jump(-scrollY);
    }),
  );
}

export function fallbackPlate() {
  const root = document.querySelector("[data-pressure-plate]");
  document.documentElement.classList.remove("cv-a", "cv-b", "cv-c");
  if (root) fallback(root);
  else document.documentElement.classList.remove("press-ready");
}

export function startPlateScene() {
  const root = document.querySelector("[data-pressure-plate]");
  if (!root) return;
  if (!window.smoothScroll) {
    fallback(root);
    return;
  }
  pressPlate(root, window.smoothScroll).catch(() => fallback(root));
}
export function schedulePlateScene() {
  if (document.hidden || performance.getEntriesByName("first-contentful-paint").length) {
    setTimeout(startPlateScene, 0);
    return;
  }
  let started = false;
  const go = () => { if (!started) { started = true; startPlateScene(); } };
  const afterPaint = () => requestAnimationFrame(() => setTimeout(go, 0));
  if (typeof PerformanceObserver === "function") {
    let po;
    const timer = setTimeout(() => { po?.disconnect(); afterPaint(); }, 1200);
    try {
      po = new PerformanceObserver((list) => {
        if (list.getEntries().some((e) => e.name === "first-contentful-paint")) {
          clearTimeout(timer);
          po.disconnect();
          afterPaint();
        }
      });
      po.observe({ type: "paint", buffered: true });
    } catch {
      clearTimeout(timer);
      requestAnimationFrame(afterPaint);
    }
  } else {
    requestAnimationFrame(afterPaint);
  }
}
