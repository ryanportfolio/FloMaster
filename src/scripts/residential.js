// Residential only. Draw over the existing page; never take over scrolling or navigation.
// Each service is drawn in its own 600 x 400 coordinate system and scrolls with its text.
const $ = (q) => document.querySelector(q),
  { sin, cos, PI, exp, abs } = Math,
  T = 2 * PI,
  clamp = (x) => Math.min(1, Math.max(0, x)),
  ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
  pulse = (x) => exp(-x * x),
  blue = "#95c8ef",
  copper = "#ffac63",
  paper = "#030e29";
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const visual = matchMedia("screen and (forced-colors: none)");
const wideHero = matchMedia("(min-width: 1000px)");
const main = $("main"),
  header = $(".site-header");
const rows = [...main.querySelectorAll(".row")];
const images = [$(".wo-hero"), ...rows.map((row) => row.querySelector(".row-photo")), $(".cta")];
const services = ["drains", "water-heaters", "leaks-and-pipes", "fixtures", "sewer-lines"];
const drawings = [null, whirl, heat, leak, tap, scope];
const prints = [];
const poses = [];
let pending = false,
  alive = false;

let c, W, H;
function stroke(col, a = 1, w = 1) {
  c.strokeStyle = col;
  c.globalAlpha = clamp(a);
  c.lineWidth = w;
  c.stroke();
}
function path() {
  c.beginPath();
}
function ramp(x, y, x1, y1, ...cols) {
  let g = c.createLinearGradient(x, y, x1, y1);
  cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
  return g;
}
function over(col) {
  c.globalAlpha = 1;
  c.fillStyle = col;
  // Continue the gradient into the margins even when the canvas and print ratios differ.
  const m = c.getTransform();
  c.fillRect(-m.e / m.a - 2, -m.f / m.d - 2, c.canvas.width / m.a + 4, c.canvas.height / m.d + 4);
}
function sheet(t, closing) {
  const small = !wideHero.matches,
    travel = (t * 1.6 - 0.24) * W,
    amp = small ? 34 : 69,
    mid = closing ? H * 0.46 : small ? H * 0.39 : H * 0.7,
    n = small ? 50 : 74;
  const shine = ramp(0, 0, W, 0, "#f1fcff", "#729bd5", "#c7ddf6", "#719ad5", "#cfe3ff", "#97c5f9");
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    path();
    for (let x = -2; x <= W + 6; x += 4) {
      let u = x / W,
        v = (x - travel) / (small ? 92 : 149),
        b = pulse(v),
        k = x / (small ? 55 : 98) + 1.86 * f - 3.2 * t;
      let y =
        mid +
        (f - 0.5) * (small ? 151 : 226) +
        amp * (0.73 * sin(k) + 0.6 * sin(k * 1.64 - 0.9 * f) + 0.41 * cos(k * 0.52 - 1.5 * f)) +
        amp * b * (0.7 * sin(v * 3.4 - 1.8 * f) - 1.08) +
        amp * 0.11 * sin(3 * k + f * 2.3);
      if (closing) y += 0.2 * H * cos(6.28 * u + 2 * t);
      c.lineTo(x, y);
    }
    stroke(
      i === Math.floor(n * 0.45) ? copper : shine,
      i === Math.floor(n * 0.45) ? 1 : 0.18 + 0.68 * sin(PI * f) ** 0.7 * (0.78 + 0.2 * cos(f * 19)),
      i === Math.floor(n * 0.45) ? 2.1 : 1.06,
    );
  }
  if (!closing) {
    let el = $(".wo-intro").getBoundingClientRect(),
      box = $(".wo-hero").getBoundingClientRect();
    let g = c.createRadialGradient(
      el.left + el.width * 0.43,
      el.top - box.top + el.height * 0.48,
      2,
      el.left + el.width * 0.43,
      el.top - box.top + el.height * 0.48,
      el.width * 0.76,
    );
    g.addColorStop(0, paper);
    g.addColorStop(0.57, "#030e29f9");
    g.addColorStop(1, "#030e2900");
    over(g);
  }
  over(ramp(0, 0, 0, H, paper, "#030e2900", "#030e2900", "#030e2900", paper));
}
function whirl(t) {
  const hue = ramp(20, 0, 580, 345, "#6494cf", "#ecf7ff", "#759cdf", "#e3f3ff", "#83b1db"),
    phase = -t * 2.6,
    throat = 1 - ease((t - 0.08) * 1.3);
  for (let i = 72; i >= 0; i--) {
    let q = i / 72,
      r = 32 + q ** 1.39 * 260,
      alpha = 0.24 + 0.72 * sin(q * PI) ** 0.44,
      depth = 119 * exp(-q * 5.6) * (1 - 0.54 * throat),
      twist = phase + 3.75 * q;
    path();
    for (let j = 0; j <= 128; j++) {
      let a = (T * j) / 128,
        d = a * 3 + twist,
        s = r * (1 + 0.098 * sin(d) + 0.065 * cos(a * 2 + twist * 0.7) + 0.024 * sin(6 * a + twist * 1.45)),
        x = 297 + cos(a) * s + 16 * sin(t * 2.5 + q * 2),
        y =
          170 +
          depth +
          0.49 * sin(a) * s +
          q * 20 * sin(2 * a + twist) +
          12 * sin(t * 5 - q * 7) +
          29 * throat * cos(a + 0.8);
      c.lineTo(x, y);
    }
    c.closePath();
    // A travelling reflection crosses the existing rings; nothing orbits outside the drain.
    const crest = pulse((q - 0.88 + 0.78 * t) * 9);
    stroke(hue, alpha * (0.68 + 0.32 * crest), 0.85 + 0.66 * crest);
    if (crest > 0.01) stroke(copper, crest ** 4, 1.5);
  }
  over(
    ramp(
      0,
      0,
      600,
      0,
      paper,
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper,
    ),
  );
  over(ramp(0, 0, 0, 400, paper, paper + "00", paper + "00", paper + "00", paper + "00", paper + "00", paper));
}
function heat(t) {
  const hot = ramp(0, 365, 0, 10, "#ffbe76", "#ff9962", "#fecda5", "#fff2dc"),
    cool = ramp(0, 10, 0, 372, "#cef2ff", "#83b1df", "#c0d8fc", "#507ca9");
  for (let i = 0; i < 88; i++) {
    let f = i / 87,
      a = f * T;
    path();
    for (let j = 0; j <= 128; j++) {
      const v = j / 128,
        k = v * T * 1.14 - t * 1.6 - 1.65,
        turn = k + a * 0.79,
        rad = (82 + 49 * sin(v * PI) + 25 * pulse(5 * (v - t))) * (1 + 0.19 * cos(a)),
        x = 301 + rad * cos(turn) + 80 * sin(k) + 14 * sin(a * 2),
        y = 365 - v * 327 + 23 * sin(turn) + 12 * cos(k * 2 + a);
      c.lineTo(x, y);
    }
    stroke(
      i === 52 ? copper : i < 46 ? cool : hot,
      i === 52 ? 1 : 0.29 + 0.57 * sin(f * PI) ** 0.7,
      i === 52 ? 2.5 : 1.1,
    );
  }
  for (let i = 0; i < 11; i++) {
    path();
    c.ellipse(297, 347 - i * 2.8, 118 - i * 6, 22 - i, 0, 0, T);
    stroke(i == 4 ? copper : blue, 0.59 - i * 0.03, 1.05);
  }
  over(ramp(0, 0, 0, 400, paper, "#030e2900", "#030e2900", "#030e2900", "#030e2900", paper));
}
function leak(t) {
  // Bend a constant length of pipe. Every strand, collar and the pinhole use the
  // same center of curvature, so they stay attached as the elbow takes shape.
  const steel = ramp(130, 50, 475, 270, "#6796ce", "#d6efff", "#6999d2", "#ecf6ff", "#7ea6d8"),
    bend = ease((t - 0.07) / 0.46),
    angle = ((0.22 + 0.78 * bend) * PI) / 2,
    radius = (145 * PI) / (2 * angle),
    center = 141 + radius,
    release = ease((t - 0.41) / 0.33),
    pressure = pulse((t - 0.45) * 6),
    outer = radius + 56 + 5 * pressure;
  for (let i = 0; i <= 64; i++) {
    const f = i / 64,
      r = outer - 112 * f,
      y = center - r,
      wave = 26 * pulse(4 * (t - 0.21)) * sin(6 * f - 10 * t);
    path();
    c.moveTo(0, y + wave);
    c.bezierCurveTo(92, y - wave, 151, y + wave, 245, y);
    c.arc(245, center, r, -PI / 2, angle - PI / 2);
    c.lineTo(245 + r * sin(angle) + 500 * cos(angle), center - r * cos(angle) + 500 * sin(angle));
    const glint = pulse((f - 0.14 - 0.46 * t) * 12);
    stroke(i === 4 ? copper : steel, 0.42 + 0.33 * cos(8 * f) ** 2 + 0.25 * glint, i === 4 ? 2 : 1 + glint);
  }
  for (const position of [0.1, 0.88]) {
    for (let j = -4; j <= 4; j++) {
      path();
      for (let i = 0; i <= 32; i++) {
        const f = i / 32,
          r = outer + 5 - 122 * f,
          theta = angle * (position + 0.011 * j + 0.048 * sin(PI * f));
        c.lineTo(245 + r * sin(theta), center - r * cos(theta));
      }
      stroke(j === 0 ? copper : blue, 0.91, j === 0 ? 2 : 1.1);
    }
  }
  // The jet starts exactly on the convex edge and fans into fine copper strands.
  if (release > 0) {
    const x = 245 + outer * sin(angle / 2),
      y = center - outer * cos(angle / 2);
    for (let j = -3; j <= 3; j++) {
      path();
      const length = release * (1 - 0.045 * abs(j));
      for (let i = 0; i <= 36; i++) {
        const v = (length * i) / 36;
        c.lineTo(x + 176 * v, y - 209 * v + (153 + j * 11) * v * v);
      }
      stroke(j === 0 ? "#fff2cf" : copper, release * (1 - abs(j) * 0.2), j === 0 ? 1.8 : 1);
    }
  }
  over(ramp(0, 0, 600, 0, paper, paper + "00", paper + "00", paper + "00", paper + "00", paper + "00", paper));
  over(ramp(0, 0, 0, 395, paper + "00", paper + "00", paper + "00", paper + "00", paper));
}
function tap(t) {
  const silver = ramp(64, 0, 440, 0, "#709ace", "#cbe8ff", "#719cd4", "#efeee5", "#75a4d9", "#b7ddfe");
  for (let j = 0; j < 48; j++) {
    let f = j / 47,
      r = 92 + f * 85,
      k = t * 7 + f * 4;
    path();
    c.moveTo(1, 304 - f * 85);
    c.bezierCurveTo(184 - r * 0.54, 305 - f * 85, 250 - r, 251 - f * 9, 250 - r, 184);
    c.bezierCurveTo(250 - r, 185 - r * 1.1, 250 + r, 185 - r * 1.1, 250 + r, 184);
    c.lineTo(250 + r, 198);
    stroke(silver, 0.26 + 0.64 * (0.5 + 0.5 * cos(k)), 1.22);
  }
  for (let i = 0; i < 8; i++) {
    path();
    c.ellipse(384, 191 + i * 2.5, 44, 6, 0, 0, T);
    stroke(i === 4 ? copper : blue, 0.89, 1.1);
  }
  const drop = ease((t - 0.265) / 0.356),
    u = ease((t - 0.585) / 0.38),
    y = 203 + drop * 125;
  for (let j = 0; j < 21; j++) {
    let q = (j + u * 4) / 24,
      r = 9 + q * 166;
    path();
    c.ellipse(386, 328, r, r * 0.27, 0, 0, T);
    stroke(j === 1 ? copper : blue, (1 - q) * (0.53 + 0.43 * cos(10 * q - 12 * t)), j === 1 ? 2 : 1.15);
  }
  if (drop > 0 && drop < 1) {
    for (let j = 0; j < 9; j++) {
      let r = (3 + j * 1.22) * ease(drop * 5) * ease((1 - drop) * 6);
      path();
      c.moveTo(384, y - 2.15 * r);
      c.bezierCurveTo(384 - r * 0.68, y - r, 384 - r * 1.68, y + r, 384, y + r);
      c.bezierCurveTo(384 + r * 1.68, y + r, 384 + r * 0.68, y - r, 384, y - 2.15 * r);
      stroke(copper, 0.96, 1);
    }
  }
  over(ramp(0, 0, 600, 0, paper, "#030e2900", "#030e2900", "#030e2900", "#030e2900"));
}
function scope(t) {
  let ink = ramp(64, 355, 534, 48, "#447ab4", "#bbdcff", "#f3f8ff", "#729cd3", "#8fc0ec");
  function lens(q, a) {
    let r = 19 + q * q * 307,
      turn = 3 * q + 0.95 + 0.9 * t;
    return [
      280 + 81 * sin(turn) + r * (1 + 0.08 * cos(3 * a + turn)) * cos(a),
      204 + 32 * cos(turn * 1.6) + 0.71 * r * sin(a),
    ];
  }
  for (let i = 0; i < 38; i++) {
    path();
    for (let j = 0; j < 66; j++) {
      let q = j / 65;
      c.lineTo(...lens(q, (T * i) / 38 + q * 0.58 + t * 0.55));
    }
    stroke(ink, 0.23, 0.8);
  }
  for (let i = 0; i < 76; i++) {
    let q = (i / 76 + 0.15 * t) % 1;
    path();
    for (let j = 0; j <= 130; j++) c.lineTo(...lens(q, (T * j) / 130));
    c.closePath();
    stroke(i === 28 ? copper : ink, (0.25 + 0.67 * sin(PI * q) ** 0.5) * ease((1 - q) * 7) * ease(q * 18), i === 28 ? 2.5 : 1.13);
  }
  let g = c.createRadialGradient(300, 200, 98, 300, 200, 306);
  g.addColorStop(0, "#030e2900");
  g.addColorStop(0.69, "#030e2900");
  g.addColorStop(1, paper);
  over(g);
  over(
    ramp(
      0,
      0,
      600,
      0,
      paper,
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper + "00",
      paper,
    ),
  );
  over(ramp(0, 0, 0, 400, paper, "#030e2900", "#030e2900", "#030e2900", "#030e2900", paper));
}
const events = new AbortController();
const size = new ResizeObserver(relayout);
function relayout() {
  poses.length = 0;
  schedule();
}
function unavailable() {
  alive = false;
  events.abort();
  size.disconnect();
  main.classList.remove("engraved");
  for (const canvas of prints) canvas.remove();
}
function render() {
  pending = false;
  if (!alive || document.hidden || !visual.matches) return;
  try {
    draw();
  } catch {
    unavailable();
  }
}
function draw() {
  const top = header.offsetHeight,
    room = Math.max(1, innerHeight - top),
    ratio = Math.min(devicePixelRatio || 1, 2);
  const boxes = prints.map((el) => el.getBoundingClientRect());
  if (boxes.some((b) => !b.width || !b.height)) return;
  // A pose is a function of the *current* rectangle, never the last frame or a timer.
  // Compositor scrolling carries even an old frame with its row during a fast fling.
  for (let i = 0; i < prints.length; i++) {
    let el = prints[i],
      b = boxes[i];
    // Prime even distant prints for scrollbar jumps. Offscreen poses clamp to
    // an endpoint, so the cache below skips them until they enter again.
    const t = reduce.matches
      ? 0.63
      : i === 0
        ? clamp((top - b.top + 65) / b.height)
        : clamp((innerHeight - b.top) / (room + b.height));
    let width = Math.round(b.width * ratio),
      height = Math.round(b.height * ratio);
    if (poses[i] === t && el.width === width && el.height === height) continue;
    if (el.width !== width || el.height !== height) {
      el.width = width;
      el.height = height;
    }
    c = el.getContext("2d");
    if (!c) return unavailable();
    c.resetTransform();
    c.clearRect(0, 0, width, height);
    c.save();
    c.lineJoin = "round";
    c.lineCap = "round";
    if (i === 0 || i === 6) {
      W = b.width;
      H = b.height;
      c.scale(width / W, height / H);
      sheet(t, i === 6);
    } else {
      W = 600;
      H = 400;
      const scale = Math.min(width / W, height / H);
      c.translate((width - W * scale) / 2, (height - H * scale) / 2);
      c.scale(scale, scale);
      drawings[i](t);
    }
    c.restore();
    poses[i] = t;
  }
}

function schedule() {
  if (!pending && alive && visual.matches) {
    pending = true;
    requestAnimationFrame(render);
  }
}
function start() {
  const { signal } = events;
  // Mismatched service order would attach the wrong drawings. Keep the photos instead.
  if (
    !header ||
    images.some((el) => !el) ||
    rows.length !== services.length ||
    rows.some((el, i) => el.dataset.service !== services[i])
  )
    return;
  for (const [i, parent] of images.entries()) {
    const canvas = document.createElement("canvas");
    canvas.className = "press" + (i === 0 || i === images.length - 1 ? " wide" : "");
    prints.push(canvas);
    parent.append(canvas);
  }
  for (const canvas of prints) {
    if (!canvas.getContext("2d")) return unavailable();
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("contextlost", unavailable, { signal });
  }
  [header, main, ...images].forEach((el) => size.observe(el));
  // Keep the initial page reveal, but never wait for a reveal while scrolling.
  const showRows = () => main.classList.add("show-rows");
  if (scrollY) showRows();
  else window.addEventListener("scroll", showRows, { passive: true, once: true, signal });
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", relayout, { signal });
  document.addEventListener("visibilitychange", schedule, { signal });
  reduce.addEventListener("change", schedule, { signal });
  alive = true;
  main.classList.add("engraved");
  render();
}
function syncDisplay() {
  if (!visual.matches) return;
  if (alive) return relayout();
  try {
    start();
  } catch {
    unavailable();
  }
}
visual.addEventListener("change", syncDisplay, { signal: events.signal });
syncDisplay();
