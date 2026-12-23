// Where the surface stands and how clear the water is, for one place in the scroll. Pure: the same
// place always gives the same picture.
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const sm = (a: number, b: number, v: number) => {
  const u = clamp01((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};
// A smooth curve through [place, value] keys that never overshoots a key.
function track(keys: number[][]) {
  const n = keys.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d[i] = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  m[0] = d[0];
  m[n - 1] = 0;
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

// Places on the scroll, in heights of the pinned picture since the end of the Services content
// reached its bottom edge. The surface, in the same heights from the bottom: it slows all the way
// down and never speeds up, so scrolling on never feels like a jolt.
const surface = track([[-0.3, 1.14], [-0.1, 0.94], [0.2, 0.68], [0.5, 0.48], [0.75, 0.38], [1, 0.35]]);

export interface Stage { w: number; h: number; inset: number } // CSS px; inset: the part of h under the phone's bottom bar
export interface Drift {
  scale: number; // canvas pixels per CSS pixel
  phase: number; // the rise's wave clock
  swell: number; // wave height, CSS px
  light: number; // 0 while the rise has not reached the band, then 1
  glow: number; // where the surface stands above, CSS px from the bottom of the pinned copper picture
  reach: number; // how far down the light carries, CSS px
  join: number; // the band's edge above that picture's bottom, CSS px
  soft: number; // how far shafts and bubbles fade there
  shift: number; // this canvas's bottom above that picture's bottom, CSS px
  t: number; // seconds of movement so far
}

// One frame's message for the worker: everything the shaders need for one place and one moment.
export function picture(T: number, { w, h, inset }: Stage, o: Drift) {
  const line = inset + surface(T) * (h - inset), calm = sm(0.35, 0.95, T), clear = sm(-0.05, 0.62, T);
  // Until the surface and its waves are in the picture there is only the light.
  const name = line - o.swell > h + 4 ? "deep" : "clear";
  return {
    type: "frame", w: Math.max(1, Math.round(w * o.scale)), h: Math.max(1, Math.round(h * o.scale)), draw: name, line, t: o.t + T, net: clear > 0,
    u: {
      uSize: [Math.max(1, Math.round(w * o.scale)), Math.max(1, Math.round(h * o.scale)), o.scale, h],
      uLine: [line, o.swell * mix(1, 0.7, calm), mix(74, 58, calm), o.reach],
      uWave: [o.phase, o.light, clear, Math.min(o.glow, line + o.shift)],
      uJoin: [o.join, o.soft, o.shift],
      uRest: [sm(0.1, 0.7, T), calm, 0.35 * o.reach * (1 - sm(-0.25, 0.1, T))],
    } as Record<string, number[]>,
  };
}
