// Shared segment layout between the plate worker (pack.mjs) and main-thread live stream (live.mjs).
export const FLOATS = 14;

export function write(f, b, i, p, q, s) {
  const o = i * FLOATS, k = o * 4;
  f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = q[0]; f[o + 3] = q[1];
  b[k + 16] = Math.min(255, p[2] * 170); b[k + 17] = Math.min(255, q[2] * 170); b[k + 18] = s.hash * 255; b[k + 19] = s.ink;
  f[o + 5] = s.d; f[o + 6] = s.flag + 8 * s.id;
  if (p.length > 5 && p[6] >= 0) {
    f[o + 7] = p[3] * s.r; f[o + 8] = p[4] * s.r; f[o + 9] = q[3] * s.r; f[o + 10] = q[4] * s.r;
    f[o + 11] = p[5] / s.r; f[o + 12] = p[6]; f[o + 13] = q[6];
  } else {
    f[o + 7] = f[o + 8] = f[o + 9] = f[o + 10] = f[o + 11] = 0; f[o + 12] = f[o + 13] = -1;
  }
}
