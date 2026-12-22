import { OUTSIDE, ZIPS } from "./points";

// Covered ZIP map points, kept separate from shapes.ts so the client chart bundle does not pull in
// full Census city SVG polygons.
export const williamsburgPoint = OUTSIDE["23185"];
const [x, y] = williamsburgPoint;
export const coveredPoints: Record<string, number[]> = {
  ...ZIPS,
  "23185": [x, y, 300],
  "23188": [x, y, 300],
};
