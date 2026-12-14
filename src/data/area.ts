// Service area: Hampton Roads and Williamsburg and their ZIP codes (zipList fact). The ZIP lists
// were written from memory and have NOT been checked against USPS data; the
// owner confirms, trims or extends them. "sometimes" holds edge ZIPs that get
// "Call me to check".
export const cities = ["Chesapeake", "Hampton", "Newport News", "Norfolk", "Portsmouth", "Suffolk", "Virginia Beach", "Williamsburg"] as const;

import { zips as coverage, sometimes } from "./coverage.js";
export const zips = coverage as Record<string, (typeof cities)[number]>;
export { sometimes };
