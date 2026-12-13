import { CITIES } from "./shapes";
import { OUTSIDE, ZIPS } from "./points";

// The original seven Census polygons stop south of Williamsburg. Use a city pin
// for both ZIPs, not invented boundaries or a precise location for 23188.
export const williamsburgPoint = OUTSIDE["23185"];
const [x, y] = OUTSIDE["23185"];
export const pins = [...CITIES, { name: "Williamsburg", slug: "williamsburg", label: [x, y] }];
export const coveredPoints: Record<string, number[]> = {
  ...ZIPS,
  "23185": [x, y, 300],
  "23188": [x, y, 300],
};
