// Residential only. Draw over the existing page; never take over scrolling or navigation.
// A plate uses 600 x 400 coordinates. The continuous stroke uses viewport coordinates.
const $ = (q) => document.querySelector(q),
  { sin, cos, PI, exp, abs } = Math,
  T = 2 * PI,
  clamp = (x) => Math.min(1, Math.max(0, x)),
  ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x)),
  pulse = (x) => exp(-x * x),
  blue = "#95c8ef",
  white = "#fff6df",
  copper = "#ffac63",
  paper = "#030e29";
const plate = new Image();
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const visual = matchMedia("screen and (forced-colors: none)");
const wideHero = matchMedia("(min-width: 1000px)");
const wideRows = matchMedia("(min-width: 900px)");
const main = $("main"),
  header = $(".site-header");
const rows = [...main.querySelectorAll(".row")];
const images = [$(".wo-hero"), ...rows.map((row) => row.querySelector(".row-photo")), $(".cta")];
const services = ["drains", "water-heaters", "leaks-and-pipes", "fixtures", "sewer-lines"];
const drawings = [null, whirl, heat, leak, tap, scope];
const prints = [];
const flow = document.createElement("canvas");
flow.id = "flow";
let pending = false;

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
function dot(x, y, r, col = copper, a = 1) {
  path();
  c.arc(x, y, r, 0, T);
  c.fillStyle = col;
  c.globalAlpha = a;
  c.fill();
}
function ramp(x, y, x1, y1, ...cols) {
  let g = c.createLinearGradient(x, y, x1, y1);
  cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
  return g;
}
function over(col, mode = "source-over") {
  c.globalCompositeOperation = mode;
  c.globalAlpha = 1;
  c.fillStyle = col; // The canvas can be wider OR taller than the centered print. Let the
  // gradient hold its end stops all the way through the outer margins.
  const m = c.getTransform();
  c.fillRect(-m.e / m.a - 2, -m.f / m.d - 2, c.canvas.width / m.a + 4, c.canvas.height / m.d + 4);
  c.globalCompositeOperation = "source-over";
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
    phase = -t * 5,
    throat = 1 - ease((t - 0.1) * 1.65);
  for (let i = 85; i >= 0; i--) {
    let q = i / 85,
      r = 32 + q ** 1.39 * 260,
      alpha = 0.24 + 0.72 * sin(q * PI) ** 0.44,
      depth = 119 * exp(-q * 5.6) * (1 - 0.54 * throat),
      twist = phase + 3.75 * q;
    path();
    for (let j = 0; j <= 202; j++) {
      let a = (T * j) / 202,
        d = a * 3 + twist,
        s = r * (1 + 0.098 * sin(d) + 0.065 * cos(a * 2 + twist * 0.7) + 0.024 * sin(6 * a + twist * 1.45)),
        x = 297 + cos(a) * s + 30 * sin(t * 4 + q * 2),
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
    stroke(hue, alpha * (0.8 + 0.2 * cos(26 * q - 15 * t)), 0.8 + 1.05 * pulse((q - 0.62) * 6));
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
        k = v * T * 1.14 - t * 5.1,
        turn = k + a * 0.79,
        rad = (82 + 49 * sin(v * PI) + 19 * cos(3 * k)) * (1 + 0.19 * cos(a)),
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
  const s = 600 / 1672,
    phase = ease((t - 0.11) / 0.34),
    center = (t - 0.13) * 3860;
  c.save();
  c.translate(0, 29);
  c.scale(s, s);
  c.globalAlpha = 1;
  const fold = (1 - phase) * 865;
  // The printed wave runs horizontally until the pressure front rolls the elbow into the plate.
  if (phase === 1) c.drawImage(plate, 0, 0);
  else
    for (let x = 0; x < 1672; x += 3) {
      const q = (x - center) / 275,
        y = 99 * pulse(q) * sin(q * 3.2) * (1 - ease((t - 0.34) / 0.13));
      const src = 540 - abs(((((x - fold + 540) % 1080) + 1080) % 1080) - 540);
      const sx = x >= fold ? x - fold : 540 - src;
      c.drawImage(plate, sx, 0, Math.min(3, plate.naturalWidth - sx), 941, x, y + (1 - phase) * 180, 3.35, 941);
    }
  // Continue the barrel engraving through the frame, with no horizontal cut mid-leg.
  c.drawImage(plate, 837, 763, 544, 178, 837 + fold, 763 + (1 - phase) * 180, 544, 273);
  c.restore();
  // Below the collar let the hatching dissolve, not end on a ruled edge.
  const foot = c.createLinearGradient(0, 0, 0, 395);
  for (const [at, a] of [
    [0, "ff"],
    [0.14, "00"],
    [0.786, "00"],
    [0.822, "0f"],
    [0.87, "54"],
    [0.927, "cc"],
    [0.967, "fa"],
    [1, "ff"],
  ])
    foot.addColorStop(at, paper + a);
  over(foot);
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
      paper,
    ),
  );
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
  const drop = ease((t - 0.355) / 0.211),
    u = ease((t - 0.52) / 0.4),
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
      let r = 3 + j * 1.22;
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
      turn = 3 * q + 2.6 * t;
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
  for (let i = 0; i < 77; i++) {
    let q = (i / 76 + 0.15 * t) % 1;
    path();
    for (let j = 0; j <= 130; j++) c.lineTo(...lens(q, (T * j) / 130));
    c.closePath();
    stroke(i === 28 ? copper : ink, (0.25 + 0.67 * sin(PI * q) ** 0.5) * ease((1 - q) * 7), i === 28 ? 2.5 : 1.13);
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
// One material stroke. The blue hairlines hold the shape of the current ahead of the copper.
// The paper can be taller than a phone. Park the pin clear of the fixed header,
// even when the last lines of the form still need a manual scroll.
function contactStop(card, pin, top) {
  return scrollY + Math.min(card.bottom - innerHeight + 12, pin.top - top - 34);
}
function thread(boxes, top, ratio, phases, spans) {
  const width = document.documentElement.clientWidth,
    height = innerHeight,
    narrow = !wideRows.matches,
    still = reduce.matches;
  if (flow.width !== Math.round(width * ratio) || flow.height !== Math.round(height * ratio)) {
    flow.width = Math.round(width * ratio);
    flow.height = Math.round(height * ratio);
    flow.style.width = width + "px";
    flow.style.height = height + "px";
  }
  c = flow.getContext("2d");
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, width, height);
  c.lineCap = "round";
  c.lineJoin = "round";
  const lane = narrow ? 9 : Math.max(18, boxes[1].left + boxes[1].width * 0.13),
    mid = (height + top) / 2;
  const pt = (i, x, y) => {
    let b = boxes[i],
      s = Math.min(b.width / 600, b.height / 400);
    return [b.left + b.width / 2 + (x - 300) * s, b.top + b.height / 2 + (y - 200) * s];
  };
  const pin = $(".cta .pin").getBoundingClientRect(),
    P = [pin.x + pin.width / 2, pin.y + pin.height / 2],
    Y = images[0].getBoundingClientRect().bottom;
  const cues = boxes.map((b) => scrollY + b.top + b.height / 2 - mid);
  // A portrait display can open with the drain already above the fold's midpoint.
  cues[0] = Math.min(0, cues[1] - boxes[1].height * 0.5);
  cues[6] = Math.max(cues[5] + 1, contactStop(boxes[6], pin, top));
  const t = phases[3],
    open = ease((t - 0.453) / 0.116),
    t4 = phases[4],
    drop = ease((t4 - 0.355) / 0.211);
  let start = [-12, wideHero.matches ? Y - 44 : Y + 29],
    cur = start,
    points = [[...cur, 0]],
    marks = [[cues[0], 0]];
  function arc(a, b, d) {
    let [x, y] = cur;
    for (let i = 1; i <= 48; i++) {
      let u = i / 48,
        v = 1 - u;
      points.push([
        x * v ** 3 + 3 * a[0] * v * v * u + 3 * b[0] * v * u * u + d[0] * u ** 3,
        y * v ** 3 + 3 * a[1] * v * v * u + 3 * b[1] * v * u * u + d[1] * u ** 3,
        0,
      ]);
    }
    cur = d;
  }
  function mark(at) {
    marks.push([at, points.length - 1]);
  }
  // A tight return in the margin keeps the line out of the price list, even in the one-column edition.
  function feed(i, target, entry) {
    let y1 = pt(i, 300, 390)[1],
      y2 = pt(i + 1, 300, 22)[1],
      x = narrow ? lane : lane + 24;
    if (narrow) {
      arc([cur[0], y1 - 14], [x, y1 - 66], [x, y1]);
      arc([x, y1 + 76], [x, y2 - 68], [x, y2]);
      arc([x, y2 + 50], entry, target);
    } else {
      let rise = y2 - y1;
      arc([cur[0], y1 + rise * 0.31], [x, y1 - 32], [x, y1 + rise * 0.45]);
      arc([x, y2 + 25], entry, target);
    }
  }
  const a = phases[1] * -5,
    dr = pt(1, 309 + 16 * sin(a), 254),
    R = pt(1, 517, 155);
  if (!wideHero.matches) arc([width * 0.29, Y + 48], [R[0] - 28, Y + 54], R);
  else arc([width * 0.12, Y - 89], [R[0] - 60, Y - 11], R);
  arc(pt(1, 568, 268), pt(1, 84, 361), pt(1, 145, 156));
  arc(pt(1, 192, 35), pt(1, 463, 121), pt(1, 390, 227));
  arc(pt(1, 357, 268), pt(1, 291, 233), dr);
  mark(cues[1]);
  feed(1, pt(2, 276, 78), pt(2, 200, 22));
  arc(pt(2, 501, 148), pt(2, 129, 238), pt(2, 283, 350));
  mark(cues[2]);
  const port = pt(3, 466.6, 280.2),
    jet = pt(3, 575, 280.2);
  feed(2, pt(3, 127, 177), pt(3, 47, 177));
  arc(pt(3, 364, 177), pt(3, 369, 145), pt(3, 398, 241));
  arc(pt(3, 407, 273), pt(3, 433, 280.2), port);
  const dur = spans[3];
  mark(cues[3] - 0.047 * dur);
  arc(pt(3, 510, 280.2), pt(3, 545, 280.2), jet);
  mark(cues[3] + 0.069 * dur);
  arc(pt(3, 606, 280.2), pt(3, 534, 393), pt(3, 458, 398));
  feed(3, pt(4, 93, 260), pt(4, 12, 265));
  arc(pt(4, 159, 256), pt(4, 78, 75), pt(4, 249, 75));
  arc(pt(4, 331, 75), pt(4, 384, 125), pt(4, 384, 203));
  const d4 = spans[4];
  mark(cues[4] - 0.145 * d4);
  arc(pt(4, 384, 236), pt(4, 384, 302), pt(4, 384, 328));
  mark(cues[4] + 0.066 * d4);
  arc(pt(4, 495, 328), pt(4, 496, 353), pt(4, 355, 353));
  feed(4, pt(5, 383, 46), pt(5, 196, 8));
  arc(pt(5, 617, 117), pt(5, 474, 380), pt(5, 215, 342));
  arc(pt(5, 46, 314), pt(5, 84, 97), pt(5, 316, 120));
  arc(pt(5, 455, 132), pt(5, 411, 249), pt(5, 315, 193));
  mark(cues[5]);
  const out = pt(5, 220, 394);
  arc(pt(5, 246, 158), pt(5, 445, 366), out);
  if (narrow) {
    arc([lane, out[1] - 31], [lane, out[1] - 5], [lane, out[1] + 12]);
    arc([lane, out[1] + 90], [lane, P[1] - 160], [lane, P[1] - 96]);
  }
  arc([cur[0], P[1] - 45], [P[0], P[1] - 115], P);
  mark(cues[6]);
  // Travel by chord length rather than cubic parameter. Long bridge segments and
  // tight curls now share the same pace within each beat.
  const distance = [0];
  for (let j = 1; j < points.length; j++)
    distance.push(distance[j - 1] + Math.hypot(points[j][0] - points[j - 1][0], points[j][1] - points[j - 1][1]));
  let head = points.length - 1;
  for (let k = 1; k < marks.length; k++) {
    const [b, j] = marks[k],
      [a, i] = marks[k - 1];
    if (inkY <= b && b > a) {
      let f = clamp((inkY - a) / (b - a));
      const dest = distance[i] + (distance[j] - distance[i]) * (0.84 * f + 0.16 * ease(f));
      let n = i;
      while (n < j - 1 && distance[n + 1] < dest) n++;
      head = n + (dest - distance[n]) / Math.max(0.0001, distance[n + 1] - distance[n]);
      break;
    }
  }
  // During the jet and falling drop match the visible end exactly to the pressure front.
  let [l, r] = [marks[3][1], marks[4][1]],
    [u, v] = [marks[5][1], marks[6][1]];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i],
      next = points[i + 1];
    points[i][2] = next ? Math.atan2(next[1] - y, next[0] - x) : points[i - 1][2];
    if (i >= l && i <= r) {
      let f = (i - l) / (r - l);
      points[i][0] = port[0] + f * (jet[0] - port[0]);
    }
    if (i >= u && i <= v) {
      let f = (i - u) / (v - u);
      points[i][1] = pt(4, 384, 203 + 125 * f)[1];
    }
  }
  if (head >= l && head <= r) head = l + (r - l) * open;
  if (head >= u && head <= v) head = u + (v - u) * drop;
  if (still) head = points.length - 1;
  let end = Math.floor(head),
    p = points[end],
    q = points[end + 1] || p,
    hx = p[0] + (q[0] - p[0]) * (head - end),
    hy = p[1] + (q[1] - p[1]) * (head - end);
  // A fan of parallel engraved wake-lines converges at the moving nib. No idle clock.
  function line(from, to, z, col, alpha, w, tip = false) {
    path();
    let active = false;
    for (let i = from; i <= to; i++) {
      let [x, y, k] = points[i];
      if (y < top - 18 || y > height + 18) {
        active = false;
        continue;
      }
      if (z !== 0 && i > l - 10 && i < r + 20) {
        active = false;
        continue;
      }
      let gutter = narrow ? ease((x - 9) / 67) : 1,
        gain = (0.28 + 0.72 * gutter) * (0.72 + 0.28 * sin(i * 0.059)) * (1 - 0.82 * pulse((i - head) / 15));
      let d = z * gain,
        ax = x - d * sin(k),
        ay = y + d * cos(k);
      if (active) c.lineTo(ax, ay);
      else c.moveTo(ax, ay);
      active = true;
    }
    if (tip && active) c.lineTo(hx, hy);
    stroke(col, alpha, w);
  }
  const spread = narrow ? 1.74 : 2.42;
  const focus = still ? 0 : ease((t - 0.415) / 0.05) * (1 - ease((t - 0.6) / 0.1));
  for (let j = -5; j <= 5; j++) {
    if (j) line(0, points.length - 1, j * spread, blue, 0.25 - 0.023 * abs(j), 0.84);
  }
  line(0, points.length - 1, 0, blue, 0.31, 1.12);
  line(0, end, 0, copper, 0.87 - 0.57 * focus, narrow ? 1.38 : 1.92, true);
  // The mica-white rupture is fixed to the collar. Its spray unfurls from a single hole.
  if (open > 0 && port[1] > top - 24 && port[1] < height + 24) {
    const [x, y] = port,
      L = (jet[0] - x) * open,
      scale = (jet[0] - x) / 108,
      hot = ease(open * 8) * (1 - ease((t - 0.635) / 0.12));
    for (let i = -6; i <= 6; i++) {
      const z = i / 6,
        reach = L * (1 - 0.2 * z * z + 0.046 * sin(9 * i));
      path();
      c.moveTo(x, y);
      c.bezierCurveTo(
        x + reach * 0.47,
        y,
        x + reach * 0.72,
        y + z * 5 * scale * open,
        x + reach,
        y + scale * (z * 13 + 2) * open,
      );
      stroke(i === 0 ? white : copper, hot * (1 - 0.44 * abs(z)), i === 0 ? 1.7 : 1.02);
    }
    dot(x, y, 8 * scale, copper, hot * 0.4);
    dot(x, y, 5.3 * scale, copper, hot);
    dot(x, y, 2.65 * scale, white, hot);
  }
  if (!still) {
    line(Math.max(0, end - 16), end, 0, "#ffda9f", 1 - focus, narrow ? 1.85 : 2.36, true);
  }
  if (!still && hy > top && hy < height) {
    let settle = ease((head - points.length + 14) / 13),
      r = narrow ? 4 : 5.6;
    for (let j = 3; j > 0; j--) {
      path();
      c.arc(hx, hy, r * (1 + j * 0.68 + settle * j * 0.46), 0, T);
      stroke(copper, ((1 - focus) * 0.5) / j, 0.9);
    }
    dot(hx, hy, r, copper, 1 - focus);
    dot(hx - r * 0.16, hy - r * 0.16, r * 0.55, white, 1 - focus);
  }
}

// The page is native. Only the ink has inertia. A short critically damped approach
// blends trackpad deltas, without making a wheel notch or a reverse feel stepped.
let inkY = scrollY,
  velocity = 0,
  lastTime = 0,
  lastNative = scrollY,
  alive = false;
function advance(now, room, boxes) {
  const y = scrollY,
    dt = Math.min(0.02, Math.max(0, (now - (lastTime || now)) / 1000));
  lastTime = now;
  const priorScroll = lastNative,
    jump = abs(y - lastNative);
  lastNative = y;
  if (reduce.matches) {
    inkY = y;
    velocity = 0;
    return true;
  }
  // A skipped drawing can be cued locally. A drawing shared between frames
  // CANNOT be re-cued, even after thousands of pixels of excess wheel travel.
  const span = room + boxes[1].height;
  let bound = 0,
    overlap = false,
    range = span;
  for (let i = 1; i <= 5; i++) {
    let b = boxes[i];
    if (b.bottom < innerHeight - room - 6 || b.top > innerHeight + 6) continue;
    range = Math.min(range, room + b.height);
    const shift = priorScroll - y;
    if (b.bottom - shift < innerHeight - room - 6 || b.top - shift > innerHeight + 6) continue;
    overlap = true;
    bound = Math.max(bound, y > inkY ? innerHeight - b.top : b.bottom - (innerHeight - room));
  }
  // Clip travel only where every surviving drawing is pinned at 0 or 1.
  if (!overlap && jump > room * 0.65) {
    bound = 0.38 * span;
    velocity = 0;
  } else bound = Math.max(bound, span * 0.58);
  if (abs(y - inkY) > bound) inkY = y - Math.sign(y - inkY) * bound;
  const d = y - inkY;
  if (abs(d) < 0.19 && abs(velocity) < 7) {
    inkY = y;
    velocity = 0;
    return true;
  }
  const k = 23,
    decay = exp(-k * dt),
    next = (velocity + (k * d - velocity) * k * dt) * decay;
  const limit = range * (1.03 + 0.56 * ease((abs(d) / range - 0.16) / 0.33));
  let offset = d - (d + (k * d - velocity) * dt) * decay;
  if (abs(next) > limit || abs(offset) > limit * dt) {
    velocity = Math.sign(next) * limit;
    offset = velocity * dt;
  } else velocity = next;
  inkY += offset;
  return false;
}

const events = new AbortController();
const size = new ResizeObserver(schedule);
function unavailable() {
  alive = false;
  events.abort();
  size.disconnect();
  main.classList.remove("engraved");
  for (const canvas of [...prints, flow]) canvas.remove();
}
function render(now) {
  pending = false;
  if (!alive || document.hidden || !visual.matches) return;
  try {
    draw(now);
  } catch {
    unavailable();
  }
}
function draw(now) {
  let top = header.offsetHeight,
    room = Math.max(1, innerHeight - top),
    ratio = Math.min(devicePixelRatio || 1, 2);
  const boxes = prints.map((el) => el.getBoundingClientRect());
  if (boxes.some((b) => !b.width || !b.height)) return;
  // On very tall displays the jet and drop would overlap. Leave at least a
  // third of each gap for travel (the two beats use 0.069 + 0.145 of a span).
  const spans = boxes.map((b) => room + b.height);
  const center = (i) => boxes[i].top + boxes[i].height / 2;
  for (const i of [3, 4]) {
    const gap = Math.min(center(i) - center(i - 1), center(i + 1) - center(i));
    spans[i] = Math.min(spans[i], 3 * gap);
  }
  const settled = advance(now, room, boxes),
    phases = boxes.map((b, i) =>
      reduce.matches
        ? 0.63
        : i === 0
          ? clamp((top - b.top + 65 + (inkY - scrollY)) / b.height)
          : clamp(0.5 + ((innerHeight + top) / 2 - center(i) + (inkY - scrollY)) / spans[i]),
    );
  for (let i = 0; i < prints.length; i++) {
    let el = prints[i],
      b = boxes[i];
    if (b.bottom < top - 5 || b.top > innerHeight + 5) continue;
    let t = phases[i];
    let width = Math.round(b.width * ratio),
      height = Math.round(b.height * ratio);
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
  }
  thread(boxes, top, ratio, phases, spans);
  if (!settled) schedule();
}

function schedule() {
  if (!pending && alive && visual.matches) {
    pending = true;
    requestAnimationFrame(render);
  }
}
function start() {
  const { signal } = events;
  // The copper path visits the five illustrations in this order, ending on the pin.
  // If the service list changes, keep the original page rather than mislabel the art.
  if (
    !header ||
    !$(".cta .pin") ||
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
  main.append(flow);
  for (const canvas of [...prints, flow]) {
    if (!canvas.getContext("2d")) return unavailable();
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("contextlost", unavailable, { signal });
  }
  [header, main, ...images].forEach((el) => size.observe(el));
  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  document.addEventListener("visibilitychange", schedule, { signal });
  reduce.addEventListener("change", schedule, { signal });
  inkY = lastNative = scrollY;
  alive = true;
  main.classList.add("engraved");
  render(performance.now());
}
function syncDisplay() {
  if (!visual.matches) return;
  if (!plate.src) {
    plate.src = "/pipe-elbow.webp";
    plate.decode().then(start).catch(unavailable);
  } else schedule();
}
visual.addEventListener("change", syncDisplay, { signal: events.signal });
syncDisplay();
