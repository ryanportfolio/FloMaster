// Service area: Hampton Roads and Williamsburg and their ZIP codes. The city of all 66 ZIPs was
// checked against GeoNames postal data on 2026-12-23 (not against USPS). Which ZIPs Antonio covers,
// and which only sometimes, is still open (zipList fact), so the public build names the city and
// asks the visitor to call or request a visit to confirm. "sometimes" holds edge ZIPs that get "Call me to check".
export const cities = ["Chesapeake", "Hampton", "Newport News", "Norfolk", "Portsmouth", "Suffolk", "Virginia Beach", "Williamsburg"] as const;

import { zips as coverage, sometimes } from "./coverage.js";
export const zips = coverage as Record<string, (typeof cities)[number]>;
export { sometimes };
