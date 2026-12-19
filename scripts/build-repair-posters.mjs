// Renders the "Repair first" drawing's settled state from the live WebGL scene into
// public/repair/repair.webp, with a transparent background so it sits on the paper
// exactly like the canvas. It stands in when WebGL is missing and in print.
// Run after `npm run build` whenever src/components/repair/ changes: node scripts/build-repair-posters.mjs
import fs from "node:fs";
import sharp from "sharp";
import { launchPlacedChrome } from "./lib/launch-chrome.mjs";
import { startPreview } from "./lib/preview.mjs";

const server = await startPreview(4321);
const browser = await launchPlacedChrome({ place: "offscreen", args: ["--mute-audio"], purpose: "repair posters" });
try {
  // Reduced motion: the scene draws the settled state at once.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(`${server.base}/?tags=off`, { waitUntil: "load" });
  await page.addStyleTag({ content: "html, body, main, section { background: transparent !important; } .rf-tag { visibility: hidden !important; }" });
  await page.evaluate(() => document.querySelector("#repair-first").scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => document.querySelector("#repair-first").hasAttribute("data-live"), null, { timeout: 60000 });
  fs.mkdirSync("public/repair", { recursive: true });
  await page.waitForTimeout(500);
  const png = await page.locator(".rf-stage").screenshot({ omitBackground: true });
  const out = "public/repair/repair.webp";
  const info = await sharp(png).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(out);
  console.log(out, `${info.width}x${info.height}`, `${(info.size / 1024).toFixed(1)} KB`);
  await ctx.close();
} finally {
  await browser.close();
  server.stop();
}
