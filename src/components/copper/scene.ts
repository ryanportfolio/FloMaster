import pipeFrag from "./pipe.frag?raw";
import postFrag from "./post.frag?raw";
const vertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

type V3 = [number, number, number];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const sm = (a: number, b: number, v: number) => {
  const u = clamp01((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const along = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// A smooth curve through keys of [progress, value] that never overshoots a key and rests where
// two neighbouring keys hold the same value.
function track(keys: number[][]) {
  const n = keys.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d[i] = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  m[0] = m[n - 1] = 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (p: number) => {
    if (p <= keys[0][0]) return keys[0][1];
    if (p >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (p > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (p - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// Camera by progress: [progress, view height in scene units, turn round the pipe (degrees),
// look-down (degrees), aim along the pipe, aim above it]. The last shot returns to the first
// framing, so the dry joint sits where the leak was.
const SHOTS = [
  [0, 1.12, 14, 7, 0.1, 0.03],
  [0.1, 1, 5, 7, 0.1, 0.03],
  [0.19, 0.9, 0, 7, 0.1, 0.03],
  [0.27, 1.16, 24, 9, 0, 0.1],
  [0.4, 1.16, 20, 8, 0, 0.02],
  [0.5, 1.08, 10, 6, 0, -0.02],
  [0.55, 1, -8, 6, 0, 0],
  [0.615, 0.78, -26, 10, -0.295, 0],
  [0.664, 0.76, -26, 10, -0.295, 0],
  [0.75, 0.76, 26, 10, 0.295, 0],
  [0.795, 0.78, 26, 10, 0.295, 0],
  [0.87, 1, 5, 7, 0.1, 0.03],
  [1, 1, 5, 7, 0.1, 0.03],
];
const shot = [1, 2, 3, 4, 5].map((c) => track(SHOTS.map((k) => [k[0], k[c]])));
const TAN = Math.tan((10 * Math.PI) / 180);
const RAD = Math.PI / 180;
const SOCK = 0.315, R1 = 0.159;
// The pinhole on the old joint; the same spot on the new coupling once the repair is done.
const HOLE: V3 = [0.202, 0.159 * Math.sin(0.97), 0.159 * Math.cos(0.97)];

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
  let frame = 0, p = 0;
  // Read-only measurements: frames actually submitted, and the eased story position.
  Object.defineProperty(canvas, "sceneFrames", { get: () => frame, configurable: true });
  Object.defineProperty(canvas, "sceneP", { get: () => p, configurable: true });
  // The water behind the next band carries on from this rise (src/components/water/scene.ts).
  let surface = 0, deep = 0, soft = 0;
  // Without it the band below is still water, plain navy where the two meet.
  const below = () => (canvas as HTMLCanvasElement & { sceneBelow?: boolean }).sceneBelow === true;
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
  const parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
  const makeProg = (fs: string) => {
    const p = gl.createProgram();
    if (!p) return null;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type);
      if (!s) { gl.deleteProgram(p); return null; }
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    return p;
  };
  let pipeProg: WebGLProgram | null = null;
  let postProg: WebGLProgram | null = null;
  let noiseTex: WebGLTexture | null = null;
  let pipeTex: WebGLTexture | null = null;
  let pipeFbo: WebGLFramebuffer | null = null;
  const releaseGl = () => {
    if (!gl.isContextLost()) {
      if (noiseTex) gl.deleteTexture(noiseTex);
      if (pipeTex) gl.deleteTexture(pipeTex);
      if (pipeFbo) gl.deleteFramebuffer(pipeFbo);
      if (pipeProg) gl.deleteProgram(pipeProg);
      if (postProg) gl.deleteProgram(postProg);
    }
    noiseTex = pipeTex = pipeFbo = pipeProg = postProg = null;
  };
  const dropProgs = () => {
    releaseGl();
    revealFallback();
  };
  if (parallel) {
    // Link both passes concurrently on background shader threads.
    pipeProg = makeProg(pipeFrag);
    postProg = makeProg(postFrag);
    if (!pipeProg || !postProg) return dropProgs();
    gl.flush();
    const ready = await new Promise<boolean>((resolve) => {
      let lost = false;
      const onLost = () => { lost = true; resolve(false); };
      canvas.addEventListener("webglcontextlost", onLost, { once: true });
      const poll = () => {
        if (lost || gl.isContextLost()) {
          canvas.removeEventListener("webglcontextlost", onLost);
          return resolve(false);
        }
        if (
          gl.getProgramParameter(pipeProg!, parallel.COMPLETION_STATUS_KHR) &&
          gl.getProgramParameter(postProg!, parallel.COMPLETION_STATUS_KHR)
        ) {
          canvas.removeEventListener("webglcontextlost", onLost);
          return resolve(true);
        }
        requestAnimationFrame(poll);
      };
      setTimeout(poll, 20);
    });
    if (!ready) return dropProgs();
  } else {
    // Firefox ESR links on the main graphics thread: build the two small programs in separate
    // frames so neither stalls scrolling for a full second.
    pipeProg = makeProg(pipeFrag);
    if (!pipeProg || gl.isContextLost() || !gl.getProgramParameter(pipeProg, gl.LINK_STATUS)) return dropProgs();
    await new Promise<void>((r) => setTimeout(r, 48));
    if (gl.isContextLost()) return dropProgs();
    postProg = makeProg(postFrag);
    if (!postProg || gl.isContextLost() || !gl.getProgramParameter(postProg, gl.LINK_STATUS)) return dropProgs();
  }
  if (gl.isContextLost() || !gl.getProgramParameter(pipeProg, gl.LINK_STATUS) || !gl.getProgramParameter(postProg, gl.LINK_STATUS)) {
    return dropProgs();
  }
  let hasHalfFloat = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  let packVal = hasHalfFloat ? 0 : 1;
  const U1 = (name: string) => gl.getUniformLocation(pipeProg!, name);
  const U2 = (name: string) => gl.getUniformLocation(postProg!, name);
  const u1Pack = U1("uPack"), u2Pack = U2("uPack");
  const u1 = {
    res: U1("uRes"), cam: U1("uCam"), rt: U1("uRt"), up: U1("uUp"), fw: U1("uFw"), tru: U1("uTrue"), view: U1("uView"),
    clock: U1("uClock"), parts: U1("uParts"), old: U1("uOld"), fresh: U1("uNew"), tilt: U1("uTilt"), work: U1("uWork"), joint: U1("uJoint"),
    hot: U1("uHot"), torch: U1("uTorch"), wick: U1("uWick"), water: U1("uWater"), wave: U1("uWave"),
  };
  const u2 = {
    res: U2("uRes"), cam: U2("uCam"), rt: U2("uRt"), up: U2("uUp"), fw: U2("uFw"), view: U2("uView"),
    clock: U2("uClock"), parts: U2("uParts"), old: U2("uOld"), fresh: U2("uNew"), work: U2("uWork"), joint: U2("uJoint"),
    hot: U2("uHot"), flame: U2("uFlame"), wire: U2("uWire"), torch: U2("uTorch"), spray: U2("uSpray"), sprayK: U2("uSprayK"),
    drip: U2("uDrip"), xray: U2("uXray"), water: U2("uWater"), wave: U2("uWave"), deep: U2("uDeep"), pipe: U2("uPipe"),
  };
  // 256 x 256 random bytes, smoothed by the sampler: the shader's noise.
  const grain = new Uint8Array(65536);
  for (let i = 0, seed = 0x2f6e2b1; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    grain[i] = seed >>> 24;
  }
  noiseTex = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, noiseTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, grain);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  pipeFbo = gl.createFramebuffer()!;
  pipeTex = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, pipeTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let fboW = 0, fboH = 0;

  gl.useProgram(pipeProg);
  gl.uniform1i(U1("uNoise"), 0);
  gl.uniform1i(U1("uZero"), 0);
  gl.uniform1f(u1Pack, packVal);
  gl.useProgram(postProg);
  gl.uniform1i(U2("uNoise"), 0);
  gl.uniform1i(U2("uBase"), 1);
  gl.uniform1i(U2("uZero"), 0);
  gl.uniform1f(u2Pack, packVal);
  const guide = root.querySelector<HTMLElement>(".callout")!;
  const steps = Array.from(root.querySelectorAll<HTMLElement>(".step")),
    bar = root.querySelector<HTMLElement>(".rule b"),
    tail = root.querySelector<HTMLElement>(".tail"),
    record = root.querySelector<HTMLElement>(".record"),
    // What the next band holds floats up a little behind the band's own edge.
    nextBand = root.nextElementSibling?.nextElementSibling as HTMLElement | null,
    cargo = nextBand?.querySelector<HTMLElement>(":scope > .wrap") ?? null,
    countNode = root.querySelector(".count")?.firstChild ?? null;
  // The shader and camera timings describe exactly five repair stages.
  if (steps.length !== 5) {
    dropProgs();
    return;
  }
  // Playback seconds to choreography. Give the two solder passes 2.8 seconds.
  const FILM = 10;
  const story = track([[-1, -0.12], [0, 0], [1.7, 0.2], [3.4, 0.4], [5.2, 0.6], [8, 0.8], [FILM, 1], [11, 1.1]]);
  let seconds = 0;
  let started = false,
    cued = false,
    lastStage = -1,
    px = 0,
    py = 0,
    x = 0,
    y = 0,
    intro = 0,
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
    touched = 0,
    dirty = true,
    lastGuideOp = "",
    lastGuideTf = "",
    lastBar = "",
    lastRecord = "",
    lastCargo = "",
    lastEdge = "";
  // The water that rises ahead of the next band: how far in it is (0 to 1), the band's own height
  // up the picture (px), the camera's pull-back, how hard the page is being scrolled, wave phase.
  let water = 0,
    band = 0,
    pull = 0,
    energy = 0,
    phase = 0,
    stir = 0,
    lastPast = 0,
    adrift = true;
  Object.defineProperty(canvas, "sceneWater", { get: () => ({ level: surface, phase, light: deep, soft, drawing: visible && !failed && !motion.matches }), configurable: true });
  Object.defineProperty(canvas, "scenePhase", { set: (v: number) => { phase = v; }, configurable: true });
  // While the film is unfinished the section carries extra height below the pinned picture, so
  // scrolling on cannot bring the next band up early. `hold` is that height in px; `fly` is set
  // while a jump (End key, an in-page link) is passing through and must not be caught.
  let hold = 0,
    fly = 0,
    lastInto = 0;
  function setHold(px: number) {
    if (px === hold) return;
    hold = px;
    if (px) root.style.setProperty("--hold", `${px}px`);
    else root.style.removeProperty("--hold");
  }
  // Keep at least two screens of held scrolling ahead of the visitor until the film ends (one
  // Page Down is under a screen). The hold is only added while the next band is still below the
  // screen, so nothing visible moves.
  function guard(time: number) {
    if (p >= 1 || time < fly) return;
    const into = scrollY - start, down = into > lastInto;
    lastInto = into;
    if (!hold) {
      // `start` is a fraction of a pixel; a page resting on the pin can read just past it.
      if (into <= 2) setHold(4 * h);
      // Only on the way down, and never with the next band's 25 px wave edge already on screen.
    } else if (down && into < hold - 26 && into > hold - 2 * h) setHold(hold + 4 * h);
  }
  // The film is over: drop the hold and move the page back by the part of it already scrolled, in
  // the same frame. The picture is pinned either way, so the visitor sees no change.
  function release() {
    if (!hold) return;
    const y = scrollY, cut = Math.max(0, Math.min(hold, y - start));
    setHold(0);
    if (cut) scrollTo({ top: y - cut, behavior: "instant" });
  }
  let start = 0,
    cover = 0,
    w = 1,
    h = 1,
    checkLayout = true;
  function layout() {
    const rect = root.getBoundingClientRect();
    start = scrollY + rect.top - (parseFloat(getComputedStyle(plate).top) || 0);
    cover = tail?.offsetHeight ?? 0;
    w = Math.max(1, plate.clientWidth);
    h = Math.max(1, plate.clientHeight);
    checkLayout = false;
  }
  function setStage(s: number) {
    if (s !== lastStage) {
      steps.forEach((el, i) => el.toggleAttribute("data-current", i === s));
      if (countNode) countNode.textContent = `0${s + 1} `;
      root.toggleAttribute("data-tested", s === steps.length - 1);
      lastStage = s;
    }
  }
  // Work out the whole picture for one story position, hand it to the shader, and place the ring
  // that marks the pinhole. Returns true while something on screen moves by itself (water, flame).
  function pose(width: number, height: number) {
    const asp = width / height, mob = 1 - sm(0.64, 1, asp);
    const roll = mix(0.2, 0.56, mob);
    const up: V3 = [Math.sin(roll), Math.cos(roll), 0], level: V3 = [Math.cos(roll), -Math.sin(roll), 0];
    const shift = [mix(0.16, 0, mob), mix(0.1, 0.08, mob)];
    const view = (yawDeg: number, pitchDeg: number): V3 => {
      const yaw = yawDeg * RAD, pitch = pitchDeg * RAD, c = Math.cos(pitch);
      return [c * Math.sin(yaw) * level[0] + Math.sin(pitch) * up[0], c * Math.sin(yaw) * level[1] + Math.sin(pitch) * up[1], c * Math.cos(yaw)];
    };
    const near = shot[0](p);
    const size = near * mix(1, 1.5 * Math.max(1, 0.557 / asp), mob) + 0.3 * mob * sm(0.95, 0.74, near) + 0.3 * intro + 0.12 * pull;
    const back = view(shot[1](p) + 12 * intro + 3.2 * x - 5 * pull, shot[2](p) - 2.2 * y);
    const aim: V3 = along([shot[3](p) - 0.15 * intro, 0, 0], up, shot[4](p));
    const cam = along(aim, back, size / (2 * TAN));
    const fw: V3 = [-back[0], -back[1], -back[2]], rt = norm(cross(up, back)), top = cross(back, rt);
    // Screen position (units of half the picture height, before the picture-centre shift) and depth.
    const project = (pt: V3) => {
      const v: V3 = [pt[0] - cam[0], pt[1] - cam[1], pt[2] - cam[2]], z = dot(v, fw);
      return [dot(v, rt) / (z * TAN), dot(v, top) / (z * TAN), z];
    };

    const pressure = 1 - sm(0.17, 0.212, p);
    const cut = sm(0.212, 0.262, p);
    // Pull apart together, then seat the far end before closing the nearer socket.
    const spread = sm(0.25, 0.305, p);
    const leftEnd = mix(0.283, 0.52, spread * (1 - sm(0.519, 0.589, p)));
    const rightEnd = mix(0.283, 0.52, spread * (1 - sm(0.488, 0.558, p)));
    const lift = sm(0.275, 0.365, p), away = sm(0.345, 0.44, p);
    const old: V3 = along([-0.095 * away, 0, 0.3 * away], up, 0.37 * lift + mix(0.6, 0.9, mob) * away);
    const oldOn = p < 0.44;
    // Align with the gap before the lower lip reaches either pipe. Screen up has a
    // large component along the pipe on phones, so move perpendicular to the pipe.
    const liftIn = 1 - sm(0.36, 0.493, p);
    const tiltIn = -RAD * mix(16, 21, mob) * (1 - sm(0.414, 0.49, p));
    const fresh: V3 = [0.38 * liftIn * liftIn, mix(0.8, 1.15, mob) * liftIn, 0];
    const clean = sm(0.33, 0.41, p);
    // Left socket first, then the camera comes round for the right one.
    const flameL = sm(0.595, 0.621, p) * (1 - sm(0.664, 0.687, p)), flameR = sm(0.73, 0.752, p) * (1 - sm(0.787, 0.81, p));
    const hotL = sm(0.612, 0.64, p) * (1 - sm(0.668, 0.76, p)), hotR = sm(0.746, 0.77, p) * (1 - sm(0.79, 0.86, p));
    const tintL = sm(0.614, 0.66, p) * (1 - 0.25 * sm(0.8, 0.9, p)), tintR = sm(0.748, 0.785, p) * (1 - 0.25 * sm(0.82, 0.92, p));
    const wireL = sm(0.612, 0.634, p) * (1 - sm(0.662, 0.682, p)), wireR = sm(0.739, 0.762, p) * (1 - sm(0.784, 0.804, p));
    const solderL = sm(0.635, 0.666, p), solderR = sm(0.763, 0.789, p);
    const windowOpen = sm(0.805, 0.885, p) * (1 - sm(0.945, 0.99, p));
    // After the close-up, fill the entire pipe for the full-width underwater view.
    const front = mix(-0.67, 0.76, clamp01((p - 0.855) / 0.09)) + sm(0.945, 0.99, p) * asp;

    // Torch and wire for the socket being worked, placed from the camera that works it.
    const side = p < 0.71 ? -1 : 1, flame = side < 0 ? flameL : flameR, wire = side < 0 ? wireL : wireR;
    const around = (yawDeg: number) => {
      const d = view(yawDeg, 10), l = Math.hypot(d[1], d[2]) || 1;
      return [d[1] / l, d[2] / l];
    };
    const touch = (yawDeg: number) => { const c = around(yawDeg); return norm([0, c[0] * 0.5 + 0.87, c[1] * 0.5]); };
    const wickL = touch(-26), wickR = touch(26), wick = side < 0 ? wickL : wickR;
    const c = around(side * 26), under = norm([0, c[0] * 0.8 - 0.6, c[1] * 0.8]);
    // Sweep the burner up to the seam, then draw it back as the solder runs.
    // Keep the contact point, reflected light and nozzle on the same path.
    const pass = side < 0 ? sm(0.608, 0.674, p) : sm(0.74, 0.797, p);
    const sweep = Math.sin(Math.PI * pass);
    const heat: V3 = [side * (SOCK - 0.094 + 0.056 * sweep), R1 * under[1], R1 * under[2]];
    const hs = project(heat), unit = 1 / (hs[2] * TAN);
    const flameLength = 0.235 * unit;
    const angle = 0.57 + side * (pass - 0.5) * 0.24;
    const slope = [Math.sin(angle), -Math.cos(angle)], reachOut = flameLength + (1 - flame) * 0.78;
    const mouth = [hs[0] + slope[0] * reachOut, hs[1] + slope[1] * reachOut];
    const ws = project([side * (SOCK + 0.005), 0.141 * wick[1], 0.141 * wick[2]]);
    const lean = [-0.18 + side * (pass - 0.5) * 0.09, 0.98], hold = (1 - wire) * 0.65;

    const hole = along(HOLE, old, 1);
    const s0 = project(hole), sUnit = 1 / (s0[2] * TAN);
    const jet = norm([0.9, Math.sin(0.97), Math.cos(0.97)]);
    const s1 = project(along(hole, jet, 0.1)), s2 = project(along(hole, up, -0.1));
    const jl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1, gl2 = Math.hypot(s2[0] - s0[0], s2[1] - s0[1]) || 1;
    const drop = project(along([0.202, -R1, 0.012], old, 1));
    const dripping = oldOn ? (1 - sm(0.215, 0.27, p)) * (1 - sm(0, 0.12, lift)) : 0;

    const edge = String(Math.round((1 - sm(0.42, 0.5, water)) * 100) / 100);
    if (edge !== lastEdge) {
      nextBand?.style.setProperty("--edge", edge);
      lastEdge = edge;
    }
    const swell = 6 + 12 * energy, lead = 0.44 * h * water, hidden = (3 * swell + 12) * (1 - water), k = height / h;
    const margin = Math.min(65, Math.max(26, 0.14 * h));
    surface = band + lead - hidden;
    const waterZ = water > 0.002 ? water : 0;
    const waterDepth = Math.max(8, lead - hidden - swell - margin) * k;
    const pa = project([-1, 0, 0]), pb = project([1, 0, 0]);
    const ax = w / 2 + (pa[0] + shift[0]) * h / 2, ay = h / 2 + (pa[1] + shift[1]) * h / 2;
    const tilt = (h / 2 + (pb[1] + shift[1]) * h / 2 - ay) / ((pb[0] - pa[0]) * h / 2 || 1);
    const tiltMat = [Math.cos(tiltIn), Math.sin(tiltIn), -Math.sin(tiltIn), Math.cos(tiltIn)];
    const partsY = oldOn ? 1 : 0, partsZ = p > 0.36 ? 1 : 0;
    const torchY = heat[1] + under[1] * 0.03, torchZ = heat[2] + under[2] * 0.03;

    if (fboW !== width || fboH !== height) {
      const tryAlloc = (half: boolean) => {
        while (gl!.getError() !== gl!.NO_ERROR) {}
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.bindTexture(gl!.TEXTURE_2D, pipeTex);
        if (half) gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, width, height, 0, gl!.RGBA, gl!.HALF_FLOAT, null);
        else gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, width, height, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, pipeFbo);
        gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, pipeTex, 0);
        const ok = gl!.getError() === gl!.NO_ERROR && gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) === gl!.FRAMEBUFFER_COMPLETE;
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
        return ok;
      };
      let ok = tryAlloc(hasHalfFloat);
      if (!ok && hasHalfFloat) {
        hasHalfFloat = false;
        packVal = 1;
        gl!.useProgram(pipeProg);
        gl!.uniform1f(u1Pack, packVal);
        gl!.useProgram(postProg);
        gl!.uniform1f(u2Pack, packVal);
        ok = tryAlloc(false);
      }
      if (!ok) {
        fboW = 0; fboH = 0;
        throw new Error("Copper pass framebuffer allocation failed");
      }
      fboW = width; fboH = height;
    }
    // Pass 1: render backdrop, pipes, surface and solder fillets into pipeTex.
    // Scissor out rows deep under opaque water that Pass 2 returns early on without sampling uBase.
    const cutY = waterZ > 0 ? Math.min(height, Math.max(0, Math.floor(surface * k - (waterDepth * 1.2 + (swell + 9 * stir + 16) * k)))) : 0;
    if (cutY < height) {
      gl!.activeTexture(gl!.TEXTURE1);
      gl!.bindTexture(gl!.TEXTURE_2D, null);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, pipeFbo);
      gl!.viewport(0, 0, width, height);
      if (cutY > 0) {
        gl!.enable(gl!.SCISSOR_TEST);
        gl!.scissor(0, cutY, width, height - cutY);
      }
      gl!.useProgram(pipeProg);
      gl!.uniform2f(u1.res, width, height);
      gl!.uniform3fv(u1.cam, cam);
      gl!.uniform3fv(u1.rt, rt);
      gl!.uniform3fv(u1.up, top);
      gl!.uniform3fv(u1.fw, fw);
      gl!.uniform3fv(u1.tru, up);
      gl!.uniform4f(u1.view, TAN, shift[0], shift[1], rightEnd);
      gl!.uniformMatrix2fv(u1.tilt, false, tiltMat);
      gl!.uniform1f(u1.clock, t);
      gl!.uniform4f(u1.parts, leftEnd, partsY, partsZ, cut);
      gl!.uniform3fv(u1.old, old);
      gl!.uniform3fv(u1.fresh, fresh);
      gl!.uniform4f(u1.work, clean, pressure, x, y);
      gl!.uniform4f(u1.joint, solderR, solderL, tintR, tintL);
      gl!.uniform4f(u1.hot, hotR, hotL, flame, wire);
      gl!.uniform4f(u1.torch, heat[0], torchY, torchZ, unit);
      gl!.uniform2f(u1.wick, Math.atan2(wickR[1], wickR[2]), Math.atan2(wickL[1], wickL[2]));
      gl!.uniform4f(u1.water, surface * k, waterDepth, waterZ, k);
      gl!.uniform4f(u1.wave, phase, swell, (x * 0.5 + 0.5) * w, stir);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      if (cutY > 0) gl!.disable(gl!.SCISSOR_TEST);
    }

    // Pass 2: composite spray, drip, torch, wire, tone-mapping, X-ray and rising water to screen.
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, pipeTex);
    gl!.viewport(0, 0, width, height);
    gl!.useProgram(postProg);
    gl!.uniform2f(u2.res, width, height);
    gl!.uniform3fv(u2.cam, cam);
    gl!.uniform3fv(u2.rt, rt);
    gl!.uniform3fv(u2.up, top);
    gl!.uniform3fv(u2.fw, fw);
    gl!.uniform4f(u2.view, TAN, shift[0], shift[1], rightEnd);
    gl!.uniform1f(u2.clock, t);
    gl!.uniform4f(u2.parts, leftEnd, partsY, partsZ, cut);
    gl!.uniform3fv(u2.old, old);
    gl!.uniform3fv(u2.fresh, fresh);
    gl!.uniform4f(u2.work, clean, pressure, x, y);
    gl!.uniform4f(u2.joint, solderR, solderL, tintR, tintL);
    gl!.uniform4f(u2.hot, hotR, hotL, flame, wire);
    gl!.uniform4f(u2.flame, mouth[0], mouth[1], mouth[0] - slope[0] * flameLength, mouth[1] - slope[1] * flameLength);
    gl!.uniform4f(u2.wire, ws[0] + lean[0] * 2.5, ws[1] + lean[1] * 2.5, ws[0] + lean[0] * hold, ws[1] + lean[1] * hold);
    gl!.uniform4f(u2.torch, heat[0], torchY, torchZ, unit);
    gl!.uniform4f(u2.spray, s0[0], s0[1], (s1[0] - s0[0]) / jl, (s1[1] - s0[1]) / jl);
    gl!.uniform4f(u2.sprayK, sUnit, jl / (0.1 * sUnit), (s2[0] - s0[0]) / gl2, (s2[1] - s0[1]) / gl2);
    gl!.uniform4f(u2.drip, drop[0], drop[1], dripping, 1 / (drop[2] * TAN));
    gl!.uniform4f(u2.xray, mix(HOLE[0], 0.02, windowOpen), 0.5 * windowOpen, windowOpen, front);
    gl!.uniform4f(u2.water, surface * k, waterDepth, waterZ, k);
    gl!.uniform4f(u2.deep, deep, Math.max(0, lastPast - cover), cover, soft);
    gl!.uniform4f(u2.wave, phase, swell, (x * 0.5 + 0.5) * w, stir);
    gl!.uniform3f(u2.pipe, ay - tilt * ax, tilt, (R1 / ((pa[2] + pb[2]) / 2 * TAN)) * (h / 2) * Math.hypot(1, tilt));
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    const sunk = String(Math.round((1 - sm(0.08, 0.5, water)) * 100) / 100);
    if (record && sunk !== lastRecord) {
      record.style.opacity = sunk;
      lastRecord = sunk;
    }
    const float = pull > 0.998 ? "" : `translate3d(0, ${Math.round(56 * (1 - pull) * (1 - pull) * 10) / 10}px, 0)`;
    if (cargo && float !== lastCargo) {
      cargo.style.transform = float;
      lastCargo = float;
    }

    // The ring: on the pinhole while it leaks, back on the same spot once the joint is dry.
    const mark = p < 0.5 ? s0 : project(HOLE);
    const op = String(Math.round((p < 0.5 ? 1 - sm(0.2, 0.25, p) : sm(0.865, 0.905, p) * (1 - sm(0.955, 0.99, p))) * (1 - sm(0.2, 0.6, intro)) * (1 - sm(0.08, 0.5, water)) * 1000) / 1000);
    if (op !== lastGuideOp) {
      guide.style.opacity = op;
      lastGuideOp = op;
    }
    const tf = `translate3d(${Math.round((w / 2 + (mark[0] + shift[0]) * h / 2) * 10) / 10}px, ${Math.round((h / 2 - (mark[1] + shift[1]) * h / 2) * 10) / 10}px, 0)`;
    if (tf !== lastGuideTf) {
      guide.style.transform = tf;
      lastGuideTf = tf;
    }
    return pressure > 0 || dripping > 0 || flame > 0 || windowOpen > 0 || water > 0.002;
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
    guard(time);
    // How far the page has moved past the held picture, and how far it still is above it.
    let past = scrollY - start - hold;
    const above = start - scrollY;
    // Keep a whole refresh cadence across idle and motion (e.g. 50 at 100 Hz).
    const dt = prev ? time - prev : 16.67;
    prev = time;
    if (dt > 3 && dt < 55) period = period * 0.89 + dt * 0.11;
    const every = Math.max(1, Math.ceil((1000 / 60 - 0.35) / period));
    let moving = true;
    if (!last || time - last >= Math.max(1000 / 60 - 0.35, period * (every - 0.48))) {
      const elapsed = last ? time - last : 16.67;
      // The next band can cover the plate while it still counts as on screen (a jump straight to
      // Services does): start only once over half is clear of it, and wait while none of it is.
      if (cued && past < 0.45 * h) started = true;
      const playing = started && p < 1 && past < h;
      if (playing) {
        // Keep normal playback on time without skipping a whole solder pass after a stall.
        seconds = Math.min(FILM, seconds + Math.min(elapsed, 250) / 1000);
        p = story(seconds);
        touched = time;
        if (p >= 1) {
          release();
          past = lastPast = scrollY - start;
        }
      }
      // The band itself scrolls with the page; everything the water adds eases after it.
      const rising = cover ? sm(0, 0.16 * cover, past) : 0, covered = cover ? clamp01(past / cover) : 0;
      // After a spell off screen the page may be anywhere: start from where it is. A scroll after
      // a rest still eases.
      const fresh = adrift;
      adrift = false;
      const speed = fresh ? 0 : Math.abs(past - lastPast) / elapsed;
      lastPast = past;
      band = covered * cover;
      water += (rising - water) * (fresh ? 1 : 1 - Math.exp(-elapsed / 240));
      // Slow, because the picture below the join is drawn a frame or two later than this one.
      const lit = below() ? sm(0.36, 0.72, water) : 0;
      deep += (lit - deep) * (fresh ? 1 : 1 - Math.exp(-elapsed / (lit > deep ? 280 : 200)));
      // From here on both pictures move, a frame or two apart: no sharp light on their join meanwhile.
      const haze = past > cover - 0.35 * h ? sm(0.02, 0.2, energy) : 0;
      soft = fresh ? 0 : soft + (haze - soft) * (1 - Math.exp(-elapsed / (haze > soft ? 180 : 500)));
      pull += (covered - pull) * (fresh ? 1 : 1 - Math.exp(-elapsed / 300));
      const push = rising > 0 ? Math.min(1, speed / 2.2) : 0;
      energy = fresh ? 0 : energy + (push - energy) * (1 - Math.exp(-elapsed / (push > energy ? 90 : 520)));
      const approach = clamp01(above / h);
      intro += (approach - intro) * (last ? 1 - Math.exp(-elapsed / 160) : 1);
      last = time;
      // Water and flame keep time with the film, run on for under five seconds after it or the
      // last input, then ease to a stop.
      const calm = clamp01((4800 - (time - touched)) / 1000);
      t += Math.min(elapsed, 50) * 0.001 * calm;
      stir *= Math.exp(-elapsed / 650);
      phase += Math.min(elapsed, 50) * 0.001 * (0.6 * calm + 2.4 * energy + 0.9 * stir);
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
      // Low-density screens draw at 1.5x and let the browser scale down, which smooths the edges
      // without a second pass in the shader (a second pass multiplied Firefox's compile time).
      const ratio = Math.max(1.5, Math.min(devicePixelRatio, 2));
      const d = ratio * scale;
      const width = Math.max(1, Math.round(w * d)),
        height = Math.max(1, Math.round(h * d));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl!.viewport(0, 0, width, height);
      }
      setStage(Math.min(steps.length - 1, Math.floor(p * steps.length)));
      // Set while the next band rises over the plate and after; check-flows reads it.
      root.toggleAttribute("data-exiting", past > 0);
      const blend = 1 - Math.exp(-elapsed / 110);
      x += (px - x) * blend;
      y += (py - y) * blend;
      const fill = `scaleX(${(seconds / FILM).toFixed(3)})`;
      if (bar && fill !== lastBar) {
        bar.style.transform = fill;
        lastBar = fill;
      }
      const alive = pose(width, height);
      // WebGL can report a failed draw without throwing. Only synchronize on startup.
      if (!frame && gl!.getError() !== gl!.NO_ERROR) return fallback();
      frame++;
      dirty = false;
      const settling = Math.abs(approach - intro) > 0.002;
      const leaning = Math.abs(px - x) > 0.002 || Math.abs(py - y) > 0.002 || Math.abs(rising - water) > 0.002 || Math.abs(covered - pull) > 0.002 || Math.abs((below() ? sm(0.36, 0.72, water) : 0) - deep) > 0.002 || energy > 0.01 || soft > 0.01 || (stir > 0.01 && water > 0.002);
      // Hold the cadence through the slow tail of a fling instead of stopping between its events.
      moving = playing || settling || leaning || (alive && calm > 0) || time - touched < 300;
    }
    // No frame is requested once the picture is at rest.
    if (moving || dirty) raf = requestAnimationFrame(draw);
  }
  function wake() {
    if (!raf && visible && !document.hidden && !failed && !motion.matches) {
      prev = last = 0;
      raf = requestAnimationFrame(draw);
    }
  }
  function invalidate() {
    dirty = true;
    touched = performance.now();
    wake();
  }
  function sync() {
    const live = !failed && !motion.matches;
    const activating = live && !root.hasAttribute("data-live");
    // The hold only has height while the scene is live: give it back before that changes.
    if (!live) release();
    if (activating) setStage(Math.min(steps.length - 1, Math.floor(p * steps.length)));
    root.toggleAttribute("data-live", live);
    if (!live) {
      revealFallback();
      setStage(steps.length - 1);
      // The photos show the finished repair: fill the line to match.
      if (bar) bar.style.transform = "";
      if (record) record.style.opacity = "";
      lastBar = lastRecord = "";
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
    // Never leave the next band's content offset while the picture is not drawing.
    if (cargo && (!live || !visible)) {
      cargo.style.transform = "";
      lastCargo = "";
    }
    if (failed || !visible || document.hidden || motion.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      adrift = true;
    } else invalidate();
  }
  function fallback() {
    // Collapsing the pinned travel mid-repair would leave the photos far above the viewport.
    const pinned = root.hasAttribute("data-live") && scrollY > start && scrollY <= start + hold + (tail?.offsetHeight ?? 0);
    failed = true;
    io.disconnect();
    cue.disconnect();
    ro.disconnect();
    removeEventListener("scroll", invalidate);
    removeEventListener("keydown", onKey);
    removeEventListener("hashchange", jump);
    document.removeEventListener("visibilitychange", sync);
    motion.removeEventListener("change", sync);
    canvas.removeEventListener("webglcontextlost", fallback);
    releaseGl();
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
  // The film starts once most of the plate is on screen, and waits while it is off screen.
  const cue = new IntersectionObserver((entries) => {
    cued = entries[entries.length - 1].intersectionRatio >= 0.55;
    if (cued) invalidate();
  }, { threshold: 0.55 });
  cue.observe(plate);
  const ro = new ResizeObserver(() => {
    checkLayout = true;
    invalidate();
  });
  ro.observe(plate);
  ro.observe(document.body);
  addEventListener("scroll", invalidate, { passive: true });
  // The pointer leans the camera and slides the work light along the copper.
  plate.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") {
      const r = plate.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const axis = (v: number) => Math.max(-1, Math.min(1, 2 * v - 1));
      const nx = axis((e.clientX - r.left) / r.width), ny = axis((e.clientY - r.top) / r.height);
      stir = water > 0.002 ? Math.min(1, stir + Math.hypot(nx - px, ny - py) * 1.6) : 0;
      px = nx;
      py = ny;
      touched = performance.now();
      wake();
    }
  });
  plate.addEventListener("pointerleave", () => {
    px = py = 0;
    wake();
  });
  // A jump through the section (End or Home, an in-page link) must land where it aimed.
  const jump = () => { fly = performance.now() + 1500; };
  const onKey = (e: KeyboardEvent) => { if (e.key === "End" || e.key === "Home") jump(); };
  addEventListener("keydown", onKey);
  addEventListener("hashchange", jump);
  sync();
}
