// The predicted tide at Sewells Point, Norfolk (NOAA station 8638610), worked out here so that no
// visitor's browser asks an outside server and nothing goes stale between builds. The method is
// NOAA's own: a sum of cosines ("harmonic constituents") from NOAA's published constants for the
// station, with the yearly corrections for the moon's 18.6-year cycle (Schureman, "Manual of
// Harmonic Analysis and Prediction of Tides", 1958). scripts/check-tide.mjs compares it with NOAA's
// published predictions. These are predictions: wind and rain move the real water off them.
//
// Constants: https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/8638610/harcon.json
// (read 2026-12-21). Heights are feet above mean lower low water (MLLW), 1983 to 2001 epoch.

const D = Math.PI / 180;
const HOUR = 3600e3;

// Mean sea level above MLLW: 0.412 m on the station's datum sheet.
const Z0 = 1.352;
export const MEAN_HIGH = 2.56; // mean high water, ft above MLLW
export const MEAN_LOW = 0.13; // mean low water, ft above MLLW

// Outside these years the curve has not been compared with NOAA's: no tide is shown.
const FROM = Date.UTC(2026, 0, 1, 5), UNTIL = Date.UTC(2036, 0, 1, 5);
export const known = (ms: number) => ms >= FROM && ms < UNTIL;

// name: [amplitude ft, phase lag deg (GMT), speed deg/hour, V: hour-angle multiple, s, h, p, p1, constant, node rule]
type Row = [number, number, number, number, number, number, number, number, number, string];
const ROWS: Row[] = [
  [1.148, 47.1, 28.984104, 2, -2, 2, 0, 0, 0, "M2"],
  [0.21, 76.2, 30, 2, 0, 0, 0, 0, 0, ""],
  [0.262, 27.5, 28.43973, 2, -3, 2, 1, 0, 0, "M2"],
  [0.167, 199.8, 15.041069, 1, 0, 1, 0, 0, 90, "K1"],
  [0.013, 308.9, 57.96821, 4, -4, 4, 0, 0, 0, "M2 M2"],
  [0.131, 223.8, 13.943035, 1, -2, 1, 0, 0, -90, "O1"],
  [0.007, 3.2, 86.95232, 6, -6, 6, 0, 0, 0, "M2 M2 M2"],
  [0.01, 74.4, 44.025173, 3, -2, 3, 0, 0, 90, "M2 K1"],
  [0.007, 360, 60, 4, 0, 0, 0, 0, 0, ""],
  [0.01, 294.5, 57.423832, 4, -5, 4, 1, 0, 0, "M2 M2"],
  [0.046, 23.2, 28.512583, 2, -3, 4, -1, 0, 0, "M2"],
  [0.003, 254.3, 90, 6, 0, 0, 0, 0, 0, ""],
  [0.033, 47.6, 27.968208, 2, -4, 4, 0, 0, 0, "M2"],
  [0.036, 11.3, 27.895355, 2, -4, 2, 2, 0, 0, "M2"],
  [0.007, 197.2, 16.139101, 1, 2, 1, 0, 0, 90, "OO1"],
  [0.02, 57.2, 29.455626, 2, -1, 0, 1, 0, 180, "M2"],
  [0.036, 101.6, 15, 1, 0, 0, 0, 0, 180, ""],
  [0.01, 243.3, 14.496694, 1, -1, 1, 0, 0, 90, "M1"],
  [0.01, 230.8, 15.5854435, 1, 1, 1, -1, 0, 90, "J1"],
  [0.197, 45.4, 0.0821373, 0, 0, 2, 0, 0, 0, ""],
  [0.285, 150.1, 0.0410686, 0, 0, 1, 0, 0, 0, ""],
  [0.01, 189.5, 13.471515, 1, -3, 3, -1, 0, -90, "O1"],
  [0.036, 209.5, 13.398661, 1, -3, 1, 1, 0, -90, "O1"],
  [0.02, 72, 29.958933, 2, 0, -1, 0, 1, 0, ""],
  [0.003, 322.8, 30.041067, 2, 0, 1, 0, -1, 180, ""],
  [0.007, 171.7, 12.854286, 1, -4, 1, 2, 0, -90, "O1"],
  [0.049, 198, 14.958931, 1, 0, -1, 0, 0, -90, ""],
  [0.003, 62.3, 31.015896, 2, 2, -2, 0, 0, 0, "-M2"],
  [0.01, 113.2, 43.47616, 3, -3, 3, 0, 0, 180, "M3"],
  [0.049, 61.2, 29.528479, 2, -1, 2, -1, 0, 180, "L2"],
  [0.013, 102.1, 42.92714, 3, -4, 3, 0, 0, -90, "M2 M2 -K1"],
  [0.056, 71.8, 30.082138, 2, 0, 2, 0, 0, 0, "K2"],
  [0.003, 81.7, 115.93642, 8, -8, 8, 0, 0, 0, "M2 M2 M2 M2"],
  [0.007, 221.7, 58.984104, 4, -2, 2, 0, 0, 0, "M2"],
];

// Mean longitudes (degrees) of the moon, sun, lunar perigee, lunar node and solar perigee.
const T = (ms: number) => (ms - Date.UTC(2000, 0, 1, 12)) / (36525 * 864e5);
const moon = (t: number) => ({
  s: 218.3164477 + 481267.88123421 * t, h: 280.46646 + 36000.76983 * t,
  p: 83.3532465 + 4069.0137287 * t, N: 125.04452 - 1934.136261 * t, p1: 282.93735 + 1.71946 * t,
});

// Size and phase corrections for the tilt of the moon's path, at the middle of the year.
function nodes(ms: number): Record<string, [number, number]> {
  const m = moon(T(ms)), N = (((m.N % 360) + 540) % 360 - 180) * D, { cos, sin, tan, atan, atan2, sqrt } = Math;
  const I = Math.acos(0.9137 - 0.03569 * cos(N));
  const a = atan(1.01883 * tan(N / 2)), b = atan(0.64412 * tan(N / 2));
  const nu = a - b, xi = N - a - b;
  const s2 = sin(2 * I), ss = sin(I) ** 2, P = m.p * D - xi, t2 = tan(I / 2) ** 2;
  const nu1 = atan2(s2 * sin(nu), s2 * cos(nu) + 0.3347), nu2 = atan2(ss * sin(2 * nu), ss * cos(2 * nu) + 0.0727);
  const fM2 = cos(I / 2) ** 4 / 0.9154, fO1 = (sin(I) * cos(I / 2) ** 2) / 0.38;
  return {
    M2: [fM2, 2 * xi - 2 * nu],
    M3: [fM2 ** 1.5, 3 * xi - 3 * nu],
    O1: [fO1, 2 * xi - nu],
    K1: [sqrt(0.8965 * s2 * s2 + 0.6001 * s2 * cos(nu) + 0.1006), -nu1],
    K2: [sqrt(19.0444 * ss * ss + 2.7702 * ss * cos(2 * nu) + 0.0981), -nu2],
    J1: [s2 / 0.7214, -nu],
    OO1: [(sin(I) * sin(I / 2) ** 2) / 0.0164, -2 * xi - nu],
    L2: [fM2 * sqrt(1 - 12 * t2 * cos(2 * P) + 36 * t2 * t2), 2 * xi - 2 * nu - atan2(sin(2 * P), 1 / (6 * t2) - cos(2 * P))],
    M1: [fO1 * sqrt(2.31 + 1.435 * cos(2 * P)), xi - nu + atan2(0.483 * sin(P), cos(P))],
  };
}

// One year's cosines: [size, start angle, speed per ms]. Angles count from the year's first instant.
type Year = { start: number; w: [number, number, number][] };
const years = new Map<number, Year>();
function yearOf(ms: number): Year {
  const y = new Date(ms).getUTCFullYear();
  let r = years.get(y);
  if (!r) {
    const start = Date.UTC(y, 0, 1), m = moon(T(start)), node = nodes((start + Date.UTC(y + 1, 0, 1)) / 2);
    const w = ROWS.map(([amp, lag, speed, , s, h, p, p1, c, rule]): [number, number, number] => {
      let f = 1, u = 0;
      for (const k of rule.split(" ")) {
        const [kf, ku] = node[k.replace("-", "")] ?? [1, 0];
        f *= kf; u += k[0] === "-" ? -ku : ku;
      }
      return [amp * f, (s * m.s + h * m.h + p * m.p + p1 * m.p1 + c - lag) * D + u, (speed * D) / HOUR];
    });
    years.set(y, (r = { start, w }));
  }
  return r;
}

/** Predicted height, feet above MLLW. */
export function height(ms: number): number {
  const { start, w } = yearOf(ms), t = ms - start;
  let v = Z0;
  for (const [a, o, k] of w) v += a * Math.cos(o + k * t);
  return v;
}

/** How fast the predicted level moves: feet per hour, positive while rising. */
export function rate(ms: number): number {
  const { start, w } = yearOf(ms), t = ms - start;
  let v = 0;
  for (const [a, o, k] of w) v -= a * k * Math.sin(o + k * t);
  return v * HOUR;
}

export interface Turn { t: number; v: number; high: boolean }
/** Every predicted high and low between two times, in order. */
export function turns(from: number, to: number): Turn[] {
  const out: Turn[] = [], step = 10 * 60e3;
  let a = from, ra = rate(a);
  while (a < to) {
    const b = Math.min(to, a + step), rb = rate(b);
    if (ra > 0 !== rb > 0) {
      let lo = a, hi = b;
      while (hi - lo > 1000) { const mid = (lo + hi) / 2; if (rate(mid) > 0 === ra > 0) lo = mid; else hi = mid; }
      const t = (lo + hi) / 2;
      out.push({ t, v: height(t), high: ra > 0 });
    }
    a = b; ra = rb;
  }
  return out;
}

/** The moment a Norfolk clock reads midnight at the start of the day that holds `ms`, `days` later. */
const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
const parts = (ms: number) => Object.fromEntries(clock.formatToParts(ms).map((p) => [p.type, Number(p.value)]));
export function midnight(ms: number, days = 0): number {
  const p = parts(ms), wall = Date.UTC(p.year, p.month - 1, p.day + days);
  // Norfolk is 4 or 5 hours behind; the right guess is the one that reads 0:00.
  for (const h of [4, 5]) { const t = wall + h * HOUR; if (parts(t).hour === 0) return t; }
  return wall + 5 * HOUR;
}
