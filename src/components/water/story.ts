// Where the camera is, where the glass stands and how high the water is, for one place in the
// scroll. Pure: the same place always gives the same picture. Lengths are in flange radii (the
// drain's outer ring is 1).
type V3 = [number, number, number];
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const sm = (a: number, b: number, v: number) => {
  const u = clamp01((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const smoother = (a: number, b: number, v: number) => {
  const u = clamp01((v - a) / (b - a));
  return u * u * u * (u * (6 * u - 15) + 10);
};
// A smooth curve through [place, value] keys that never overshoots a key.
function track(keys: number[][]) {
  const n = keys.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d[i] = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (p: number) => {
    if (p <= keys[0][0]) return keys[0][1] + (p - keys[0][0]) * m[0];
    if (p >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (p > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (p - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return keys[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + keys[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  };
}

// Where the sight line to the drain's flange, z in front of its middle, crosses the glass.
function bent(eyeY: number, eyeZ: number, glass: number, z: number) {
  let lo = 0, hi = eyeY;
  for (let i = 0; i < 24; i++) {
    const y = (lo + hi) / 2, s = 0.8 * Math.sin(Math.atan2(eyeY - y, eyeZ - glass));
    if (y - ((glass - z) * s) / Math.sqrt(1 - s * s) > 0.02) hi = y;
    else lo = y;
  }
  return lo;
}

const TAN = 0.42, RAD = Math.PI / 180;
// How steeply the camera looks down on the drain: from the side, then from above.
const LOW = 29 * RAD, HIGH = 57 * RAD;
// Places on the scroll, in heights of the pinned picture since the end of the Services content
// reached its bottom edge. The level is in heights of the camera before it tips.
const level = track([[-0.3, 1.3], [-0.1, 1.06], [0.2, 0.8], [0.45, 0.6], [0.62, 0.505], [0.76, 0.42], [0.88, 0.335], [1, 0.25], [1.14, 0.16], [1.27, 0.075], [1.36, 0.036], [1.45, 0.012], [1.52, -0.02], [1.6, -0.068]]);
const dip = track([[0.36, 0], [0.5, 0.012], [0.62, 0.03], [0.84, 0.045], [1.05, 0.055], [1.26, 0.08], [1.36, 0.055], [1.46, 0.018], [1.53, 0]]);

export interface Stage { w: number; h: number; inset: number } // CSS px; inset: the part of h under the phone's bottom bar
export interface Drift {
  scale: number; // canvas pixels per CSS pixel
  phase: number; // the rise's wave clock
  swell: number; // wave height at the glass, CSS px
  light: number; // 0 while the rise has not reached the band, then 1
  glow: number; // where the surface stands above, CSS px from the bottom of the pinned copper picture
  reach: number; // how far down the light carries, CSS px
  join: number; // the band's edge above that picture's bottom, CSS px
  soft: number; // how far shafts and bubbles fade there
  shift: number; // this canvas's bottom above that picture's bottom, CSS px
  hang: number; // how far the drain lags behind the page as it leaves, CSS px
  t: number; // seconds of movement so far
}

// One frame's message for the worker: everything the shaders need for one place and one moment.
export function picture(T: number, { w, h, inset }: Stage, o: Drift) {
  const seen = h - inset, across = Math.min(0.36 * seen, 0.6 * w), dist = h / (across * TAN);
  // The camera tips over the drain, which stays put: whatever the pitch, the lens is shifted so
  // the drain lands on the same spot at the same size.
  const look = mix(LOW, HIGH, smoother(0.6, 1.15, T)), pitch = HIGH * smoother(0.62, 1.17, T);
  const shift = Math.tan(look - pitch), at = mix(0.78, 0.57, smoother(0.58, 1.2, T)) * seen + o.hang * sm(1.1, 1.4, T);
  const c = Math.cos(pitch), s = Math.sin(pitch), fw: V3 = [0, -s, -c], up: V3 = [0, c, -s];
  const eye: V3 = [0, dist * (s + shift * c), dist * (c - shift * s)];
  const tall = dist * Math.tan(LOW), L = level(T) * tall, aim = 1 - (2 * at) / h;
  // The glass slides toward the viewer, so its front leaves the picture at the bottom.
  const glass = mix(1.5, 3.1, sm(0.68, 1.1, T));
  const deep = (y: number) => (y - eye[1]) * fw[1] + (glass - eye[2]) * fw[2];
  // Where a height on the glass is in the picture, CSS px from the bottom.
  const onGlass = (y: number) => (((((y - eye[1]) * up[1] + (glass - eye[2]) * up[2]) / deep(y) + shift) / TAN + aim + 1) * h) / 2;
  const line = deep(L) < 0.5 || T > 1.2 ? -99 : onGlass(L);
  // The drain is seen through the glass and through the top of the water, and water bends the two
  // views apart: together they look like two drains. So the top shows it only once the line has
  // come down past the flange's near edge behind the glass.
  let through = 1;
  if (line > -99) {
    const rim = onGlass(bent(eye[1], eye[2], glass, 1)), size = onGlass(bent(eye[1], eye[2], glass, -1)) - rim;
    // In a very low window the line is still in the picture when it is given up above: be done by then.
    through = Math.max(sm(rim, rim - 0.4 * size, line), sm(1, 1.15, T));
  }
  const a = Math.max(0, dip(T)) * dist * 0.15, core = 0.085 * (1 - sm(0.95, 1.2, T)), reach = 0.02 + tall * 0.75 * sm(0.38, 0.58, T) ** 2;
  const run = 5 * T, clear = sm(0.06, 0.62, T);
  const cw = Math.max(1, Math.round(w * o.scale)), ch = Math.max(1, Math.round(h * o.scale));
  // Which programs draw which rows: only the ones this place needs.
  const row = (y: number) => Math.max(0, Math.min(ch, Math.round(y * o.scale))), edge = o.swell + 5, low = row(line - edge), high_ = row(line + edge);
  const draw: [string, number, number, number, number][] = [], add = (name: string, from: number, to: number, l = 0, r = cw) => draw.push([name, from, to, l, r]);
  // The columns the tube of air and the mouth can reach.
  const left = Math.max(0, Math.round(cw / 2 - 0.45 * across * o.scale)), right = cw - left;
  if (low < ch) {
    add("dry", low, ch);
    if (L > -0.24 || line > -edge) {
      add("shape", low, ch);
      add("wet", low, ch);
      add("sheen", low, ch);
      if (a > 0) add("hole", Math.max(low, row(h - at - across)), Math.max(low, row(Math.max(h - at, line) + across)), left, right);
    }
  }
  if (high_ > 0) {
    const side = clear > 0 || low < ch;
    add(side ? "side" : "deep", 0, high_);
    if (a > 0) add("tube", 0, high_, left, right);
  }
  const fine = Math.max(1, o.scale);
  return {
    type: "frame", w: cw, h: ch, draw, line, t: o.t + run * 0.2, net: clear > 0 && L > 0, shape: [Math.ceil(cw / fine), Math.ceil(ch / fine)],
    u: {
      uSize: [cw, ch, o.scale, h],
      uEye: eye, uUp: up, uFw: fw,
      uAim: [TAN, aim, shift, glass],
      uLine: [line, o.swell, 1 - sm(0.3, 0.62, T), o.reach],
      uWave: [o.phase, o.light, clear, Math.min(o.glow, line + o.shift)],
      uSea: [L, a, mix(Math.max(a / reach, 0.0005), 0.02, sm(0.72, 1.02, T)), core],
      uFlow: [run + o.t * 0.55, o.t + run * 0.4, sm(0.5, 1.02, T) * (1 - 0.55 * sm(1.44, 1.58, T)), mix(0.2, 0.36, sm(0.8, 1.2, T))],
      uEnd: [0.8 * sm(1.05, 1.15, T) * (1 - sm(1.42, 1.95, T)), sm(1.36, 1.54, T), 0.8 * (1 - sm(1.3, 1.6, T)), sm(1.3, 1.42, T) * (1 - sm(1.46, 1.58, T))],
      uJoin: [o.join, o.soft, through],
      uDim: [0.35 * o.reach * (1 - sm(-0.25, 0.1, T))],
      uMore: [o.shift, mix(0.42, 0.85, sm(0.6, 1.1, T)), o.t * 0.9 + run * 0.8, reach],
    } as Record<string, number[]>,
  };
}
