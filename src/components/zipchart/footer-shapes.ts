import { CITIES } from "./shapes";

// Simplify Census polygons once for the ~250px footer thumbnail (2 SVG units ≈ 0.58 CSS px).
// Keeps src/components/zipchart/shapes.ts full-resolution for /service-area.
function simplifyCity(d: string, tol = 2.0): string {
  const rdp = (pts: [number, number][]): [number, number][] => {
    if (pts.length <= 2) return pts;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let maxD2 = -1, idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const ex = px - (ax + t * dx), ey = py - (ay + t * dy), d2 = ex * ex + ey * ey;
      if (d2 > maxD2) { maxD2 = d2; idx = i; }
    }
    if (maxD2 <= tol * tol) return [pts[0], pts[pts.length - 1]];
    return [...rdp(pts.slice(0, idx + 1)).slice(0, -1), ...rdp(pts.slice(idx))];
  };
  return d.split(/(?=M)/).filter(Boolean).map((sub) => {
    const nums = sub.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length < 6) return "";
    const pts: [number, number][] = [[nums[0], nums[1]]];
    let x = nums[0], y = nums[1];
    for (let i = 2; i + 1 < nums.length; i += 2) { x += nums[i]; y += nums[i + 1]; pts.push([x, y]); }
    const simp = rdp(pts);
    if (simp.length < 3) return "";
    let out = `M${simp[0][0]} ${simp[0][1]}l`;
    let first = true;
    for (let i = 1; i < simp.length; i++) {
      const dx = Math.round(simp[i][0] - simp[i - 1][0]);
      const dy = Math.round(simp[i][1] - simp[i - 1][1]);
      if (!dx && !dy) continue;
      out += (!first && dx >= 0 ? " " : "") + dx + (dy >= 0 ? " " : "") + dy;
      first = false;
    }
    return out + "z";
  }).join("");
}

export const FOOTER_CITIES = CITIES.map((c) => simplifyCity(c.d));
