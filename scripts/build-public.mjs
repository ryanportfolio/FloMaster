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
import { build as esbuild } from "esbuild";
import { prices } from "../src/data/prices.js";

const site = "https://flomastersva.com";
// The only pages kept out of search. Any other hidden page, or one of these left visible, stops the build.
const hiddenPages = ["404.html", "appointment", "book/confirmed"];
const fail = (problems) => {
  console.error("Public build refused:\n- " + problems.join("\n- "));
  process.exit(1);
};

// The facts themselves, loaded as code (not matched as text), so no layout of the file can hide a row.
const bundle = await esbuild({ entryPoints: ["src/data/facts.ts"], bundle: true, write: false, format: "esm", logLevel: "error", define: { "import.meta.env.PUBLIC_BUILD": '"0"' } });
const { facts, clearedPhotos } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`);
const rows = Object.entries(facts ?? {}).map(([key, row]) => ({ key, ...row }));
const unread = rows.filter((row) => typeof row.value !== "string" || !row.code || !["open", "confirmed"].includes(row.status));
if (!rows.length || unread.length) fail([`facts in src/data/facts.ts that can't be read: ${unread.map((row) => row.key).join(", ") || "all"}`]);
const open = rows.filter((row) => row.status === "open");
const isOpen = (key) => open.some((row) => row.key === key);

const r = spawnSync("npx", ["astro", "build"], { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, PUBLIC_BUILD: "1" } });
if (r.status !== 0) process.exit(r.status ?? 1);

const files = () => fs.readdirSync("dist", { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
const isText = (f) => /\.(html|js|css|svg|json|xml|txt)$/.test(f);

// Astro also copies the originals of imported photos that no page uses, stand-ins included.
const texts = files().filter(isText).map((f) => fs.readFileSync(f, "utf8")).join("\n");
for (const f of files()) if (/\.(jpe?g|png|webp|avif)$/.test(f) && path.basename(path.dirname(f)) === "_astro" && !texts.includes(path.basename(f))) fs.rmSync(f);

// Words that state an open fact in some form other than its value.
const claims = {
  contractorLicense: [/2705-?\d*/],
  contractorClass: [/\bClass A\b/i, /jobs of any size/i],
  insurance: [/\binsured\b/i, /\binsurance\b/i],
  bonded: [/\bbonded\b/i],
  laborWarranty: [/\bwarrant(y|ies)\b/i, /\bmy guarantee\b/i],
  rating: [/\b4\.9\b(?! ?[\d-])/],
  reviewCount: [/\b86 reviews\b/i],
  payment: [/\bcheck or cash\b/i],
  diagnosticFee: [/diagnostic fee/i],
  priceRanges: [/\bFrom ?\$ ?\d/i, /\bPriced on site\b/i, ...Object.values(prices).flat().map((p) => p.range)],
  pricingModel: [/\bflat price\b/i, /\bhourly meter\b/i],
  quoting: [/\bin writing\b/i, /\bwritten, flat\b/i],
  zipList: [/\bYes, I cover\b/i, /\bin my (service )?area\b/i],
  // These have no value of their own, or one too short to search for.
  reviewSource: [/\b(Google|Yelp|Nextdoor|Angi) reviews?\b/i, /\breviews? (on|from) (Google|Yelp|Nextdoor|Angi)\b/i],
  windows: [/\barrival windows?\b/i, /\btwo-hour windows?\b/i],
  workPromises: [/\bdrop cloths?\b/i, /\bthe old part\b/i, /\bperson who shows up\b/i, /\bno call center\b/i, /\byou get me\b/i],
  commercialOffer: [/\bcertificate of insurance\b/i, /\bitemized invoice\b/i, /\bscheduled around you/i, /\bwithin one working day\b/i, /\bfor your records\b/i],
  // "Gas: turn the dial" on the emergency page is safety advice, not an offer of gas work.
  serviceList: [/\bgas (lines?|valves?|units?|venting|fitting|work|and electric)\b/i, /\bwith video\b/i],
};
// Lines that say "in writing" on the strength of another fact. Once that fact is confirmed, exactly
// these lines are allowed; any other "in writing" is still the open quoting promise.
const allowed = [
  ...(isOpen("pricingModel") ? [] : [facts.pricingModel.value, "You get the price in writing first", "You get a flat price in writing, before I start", "You get a written, flat price before I start"]),
  ...(isOpen("laborWarranty") ? [] : ["Labor warranty In writing"]),
].map((line) => new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"), "gi"));
const always = [/Sample review/i, /AI-generated stand-in/i, /Replace with (a )?real photo/i];

// One spelling for every character: entities (decimal, hex, named) and script escapes decoded, curly quotes made straight.
const named = { quot: '"', apos: "'", nbsp: " ", lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', amp: "&" };
const char = (code) => code <= 0x10ffff ? String.fromCodePoint(code) : " ";
const plain = (s) => s
  .replace(/&#x([\da-f]{1,6});|\\u([\da-f]{4})/gi, (_, a, b) => char(parseInt(a ?? b, 16)))
  .replace(/&#(\d{1,7});/g, (_, d) => char(Number(d)))
  .replace(/&(quot|apos|nbsp|lsquo|rsquo|ldquo|rdquo|amp);/gi, (_, n) => named[n.toLowerCase()])
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ");
const inline = /<\/?(a|abbr|b|em|i|mark|small|span|strong|sub|sup)\b[^>]*>/gi;
// A file's text, read three ways, because removing tags can glue two words together and replacing
// them with spaces can cut one in half: all tags removed, all tags as spaces, and as a reader sees
// it (inline tags removed, the rest as spaces). A page's attributes and scripts are read as well.
const textsOf = (f) => {
  const s = fs.readFileSync(f, "utf8");
  if (!f.endsWith(".html")) return [plain(s)];
  const attrs = [...s.matchAll(/\s(?:content|alt|aria-label|title|data-[\w-]+)="([^"]*)"/g)].map((m) => m[1]);
  const scripts = [...s.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const body = s.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ");
  return [body.replace(/<[^>]+>/g, ""), body.replace(/<[^>]+>/g, " "), body.replace(inline, "").replace(/<[^>]+>/g, " "), [...attrs, ...scripts].join("\n")].map(plain);
};
const found = new Set();
// What is left in dist/_astro is on a page. A built copy keeps its source's name up to the first dot.
const standIns = new Set(fs.readdirSync("src/assets/photos").filter((f) => !clearedPhotos.includes(f)).map((f) => f.split(".")[0]));
for (const f of files()) if (path.basename(path.dirname(f)) === "_astro" && !isText(f) && standIns.has(path.basename(f).split(".")[0])) found.add(`${f}: a stand-in photo (not in clearedPhotos, src/data/facts.ts)`);
for (const f of files()) {
  // The street index and the engravings hold only street names, numbers and paths.
  if (!isText(f) || f.endsWith(".css") || /[\\/](streets|plate)[\\/]/.test(f)) continue;
  for (const s of textsOf(f)) {
    const lower = s.toLowerCase();
    const promises = allowed.reduce((t, line) => t.replace(line, " "), s);
    for (const { key, code, value } of open) {
      // Short values ("None", "86", "Bonded") would match unrelated code; the claims cover those.
      if (value.length > 6 && lower.includes(plain(value).toLowerCase())) found.add(`${f}: ${code} ${key}: "${value}"`);
      for (const c of claims[key] ?? []) {
        // Bundled scenes are full of bare decimals.
        if (key === "rating" && !f.endsWith(".html")) continue;
        const hit = typeof c === "string" ? s.includes(c) && c : (key === "quoting" ? promises : s).match(c)?.[0];
        if (hit) found.add(`${f}: ${code} ${key}: "${hit}"`);
      }
    }
    for (const c of always) if (c.test(s)) found.add(`${f}: ${c}`);
  }
}

const pages = files().filter((f) => f.endsWith(".html"));
const urls = [], hidden = [];
for (const f of pages) {
  const s = fs.readFileSync(f, "utf8");
  const route = path.relative("dist", f).replaceAll(path.sep, "/").replace(/\/?index\.html$/, "");
  const metas = s.match(/<meta\b[^>]*>/gi) ?? [];
  if (metas.some((m) => /name=["']?(robots|googlebot)\b/i.test(m) && /\b(noindex|none)\b/i.test(m))) { hidden.push(route); continue; }
  const canonical = s.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const wanted = `${site}/${route}`;
  if (canonical !== wanted) found.add(`${f}: canonical is ${canonical}, expected ${wanted}`);
  urls.push(wanted);
}
for (const p of hiddenPages) if (!hidden.includes(p)) found.add(`/${p} must be kept out of search (noindex)`);
for (const p of hidden) if (!hiddenPages.includes(p)) found.add(`/${p} is hidden from search but isn't in hiddenPages`);
if (found.size) {
  fs.rmSync("dist", { recursive: true, force: true });
  fail([...found]);
}

fs.writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.sort().map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
// Utility pages and api/ are kept out by noindex. A crawler has to be able to read that, so nothing is disallowed.
fs.writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
console.log(`Public build done: ${urls.length} pages for search engines, ${hidden.length} kept out.`);
console.log(`Left out until confirmed: ${open.map((row) => row.key).join(", ")}`);
