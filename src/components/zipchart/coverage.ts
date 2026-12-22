import { CITIES } from "./shapes";
import { williamsburgPoint, coveredPoints } from "./covered";

// The original seven Census polygons stop south of Williamsburg. Use a city pin
// for both ZIPs, not invented boundaries or a precise location for 23188.
export { williamsburgPoint, coveredPoints };
const [x, y] = williamsburgPoint;
export const pins = [...CITIES, { name: "Williamsburg", slug: "williamsburg", label: [x, y] }];
