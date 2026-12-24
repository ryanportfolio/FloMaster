// The public build: PUBLIC_BUILD=1 (no tags, no noindex, open facts and AI photos left out), then
// robots.txt and sitemap.xml. Unconfirmed content is stopped twice:
// 1. While rendering. Reading an open fact's value (guard() in src/data/facts.ts), showing it
//    through <Fact>, or placing an AI stand-in through <Photo> throws and ends the build.
// 2. Afterwards. Everything in dist/ is searched for open facts' values, listed prices, sample
//    reviews and the claims below, and the build is deleted if one is found.
// Usage: npm run build:public
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { prices } from "../src/data/prices.js";

const site = "https://flomastersva.com";
const fail = (problems) => {
  console.error("Public build refused:\n- " + problems.join("\n- "));
  process.exit(1);
};

const source = fs.readFileSync("src/data/facts.ts", "utf8").split("export const photoFacts")[0];
const rows = [...source.matchAll(/^  (\w+): f\("(P\d+)", "[^"]*", "([^"]*)"[^\n]*$/gm)]
  .map(([row, key, code, value]) => ({ key, code, value, open: !row.includes('"confirmed"') }));
const declared = source.match(/^  \w+: f\(/gm).length;
if (rows.length !== declared) fail([`only ${rows.length} of ${declared} facts could be read from src/data/facts.ts, so the rest would go unchecked`]);
const open = rows.filter((row) => row.open);

const r = spawnSync("npx", ["astro", "build"], { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, PUBLIC_BUILD: "1" } });
if (r.status !== 0) process.exit(r.status ?? 1);

const files = () => fs.readdirSync("dist", { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
const isText = (f) => /\.(html|js|css|svg|json|xml|txt)$/.test(f);

// Astro also copies the originals of imported photos that no page uses, stand-ins included.
const texts = files().filter(isText).map((f) => fs.readFileSync(f, "utf8")).join("\n");
for (const f of files()) if (/\.(jpe?g|png|webp|avif)$/.test(f) && path.basename(path.dirname(f)) === "_astro" && !texts.includes(path.basename(f))) fs.rmSync(f);

// Words that state an open fact in some form other than its value.
const claims = {
  contractorLicense: [/2705-?\d*/, /2705-000000/],
  contractorClass: [/\bClass A\b/i, /jobs of any size/i],
  insurance: [/\binsured\b/i, /\binsurance\b/i],
  bonded: [/\bbonded\b/i],
  laborWarranty: [/\bwarrant(y|ies)\b/i, /\bmy guarantee\b/i],
  rating: [/\b4\.9\b(?! ?[\d-])/],
  reviewCount: [/\b86 reviews\b/i],
  payment: [/\bcheck or cash\b/i],
  diagnosticFee: [/diagnostic fee/i],
  priceRanges: [/\bFrom \$\d/, ...Object.values(prices).flat().filter((p) => p.range.includes("$")).map((p) => p.range)],
  quoting: [/\bin writing\b/i, /\bwritten, flat\b/i],
  zipList: [/\bYes, I cover\b/],
};
const always = [/Sample review/i, /AI-generated stand-in/i, /Replace with (a )?real photo/i];
// A page's words with tags removed (so a phrase split by markup still matches), its text attributes and its scripts.
const textOf = (f) => {
  const s = fs.readFileSync(f, "utf8");
  if (!f.endsWith(".html")) return s;
  const attrs = [...s.matchAll(/\s(?:content|alt|aria-label|title|data-[\w-]+)="([^"]*)"/g)].map((m) => m[1]);
  const scripts = [...s.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const words = s.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, "");
  return [words, ...attrs, ...scripts].join("\n").replace(/&#39;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
};
const found = new Set();
for (const f of files()) {
  // The street index and the engravings hold only street names, numbers and paths.
  if (!isText(f) || f.endsWith(".css") || /[\\/](streets|plate)[\\/]/.test(f)) continue;
  const s = textOf(f), lower = s.toLowerCase();
  for (const { key, code, value } of open) {
    // Short values ("None", "86", "Bonded") would match unrelated code; the claims cover those.
    if (value.length > 6 && lower.includes(value.toLowerCase())) found.add(`${f}: ${code} ${key}: "${value}"`);
    for (const c of claims[key] ?? []) {
      // Bundled scenes are full of bare decimals.
      if (key === "rating" && !f.endsWith(".html")) continue;
      const hit = typeof c === "string" ? s.includes(c) && c : s.match(c)?.[0];
      if (hit) found.add(`${f}: ${code} ${key}: "${hit}"`);
    }
  }
  for (const c of always) if (c.test(s)) found.add(`${f}: ${c}`);
}

const pages = files().filter((f) => f.endsWith(".html"));
const urls = [];
for (const f of pages) {
  const s = fs.readFileSync(f, "utf8");
  if (s.includes('<meta name="robots" content="noindex')) continue;
  const canonical = s.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const wanted = `${site}/${path.relative("dist", f).replaceAll(path.sep, "/").replace(/\/?index\.html$/, "")}`;
  if (canonical !== wanted) found.add(`${f}: canonical is ${canonical}, expected ${wanted}`);
  urls.push(wanted);
}
for (const p of ["404.html", "book/confirmed", "appointment"]) if (urls.includes(`${site}/${p}`)) found.add(`${p} must stay out of search (noindex)`);
if (found.size) {
  fs.rmSync("dist", { recursive: true, force: true });
  fail([...found]);
}

fs.writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.sort().map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
// Utility pages and api/ are kept out by noindex. A crawler has to be able to read that, so nothing is disallowed.
fs.writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
console.log(`Public build done: ${urls.length} pages for search engines, ${pages.length - urls.length} kept out.`);
console.log(`Left out until confirmed: ${open.map((row) => row.key).join(", ")}`);
