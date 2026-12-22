// Compares src/components/zipchart/tide.ts with NOAA's published predictions for Sewells Point
// (station 8638610): heights every 6 minutes, and the time and height of every high and low, over
// dates that include both clock changes, a leap day and the last checked year.
// Usage: node scripts/check-tide.mjs [cacheDir]   (needs the network on the first run)
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const cache = process.argv[2] ?? ".tmp/noaa";
fs.mkdirSync(cache, { recursive: true });
await build({ entryPoints: ["src/components/zipchart/tide.ts"], outfile: path.join(cache, "tide.mjs"), format: "esm", bundle: true, logLevel: "error" });
const tide = await import("file:///" + path.resolve(cache, "tide.mjs").replaceAll("\\", "/"));

const API = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&datum=MLLW&station=8638610&units=english&format=json";
async function noaa(name, query) {
  const file = path.join(cache, `${name}.json`);
  if (!fs.existsSync(file)) {
    const j = await (await fetch(`${API}&${query}`)).json();
    if (!j.predictions) throw new Error(`NOAA: ${JSON.stringify(j)}`);
    fs.writeFileSync(file, JSON.stringify(j));
  }
  return JSON.parse(fs.readFileSync(file, "utf8")).predictions;
}

let failed = 0;
const check = (name, ok, note) => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${note}`); };

for (const [a, b] of [["20261220", "20261227"], ["20270312", "20270316"], ["20271105", "20271109"], ["20280228", "20280303"], ["20290701", "20290707"], ["20310115", "20310121"], ["20351010", "20351016"]]) {
  const rows = await noaa(`six-${a}`, `time_zone=gmt&interval=6&begin_date=${a}&end_date=${b}`);
  let max = 0, sum = 0;
  for (const r of rows) { const e = tide.height(Date.parse(r.t.replace(" ", "T") + "Z")) - r.v; max = Math.max(max, Math.abs(e)); sum += e * e; }
  check(`heights ${a} to ${b}`, max <= 0.05, `${rows.length} values, largest difference ${max.toFixed(3)} ft, typical ${Math.sqrt(sum / rows.length).toFixed(3)} ft`);
}

// NOAA lists clock times on Norfolk's clock; ours are put on the same clock before comparing.
const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "short" });
const wall = (ms) => fmt.format(Math.round(ms / 60e3) * 60e3);
const mins = (s) => Date.parse(s.replace(" ", "T") + "Z") / 60e3;
for (const y of [2026, 2027, 2028, 2031, 2035]) {
  const rows = await noaa(`hilo-${y}`, `time_zone=lst_ldt&interval=hilo&begin_date=${y}0101&end_date=${y}1231`);
  const ours = tide.turns(tide.midnight(Date.UTC(y, 0, 1, 12)), tide.midnight(Date.UTC(y, 11, 31, 17), 1));
  const same = rows.length === ours.length;
  let dt = 0, dv = 0, kind = 0; const off = {};
  if (same) rows.forEach((r, i) => {
    const d = Math.abs(mins(wall(ours[i].t)) - mins(r.t));
    off[d] = (off[d] ?? 0) + 1; dt = Math.max(dt, d); dv = Math.max(dv, Math.abs(ours[i].v - r.v));
    if (ours[i].high !== (r.type === "H")) kind++;
  });
  check(`highs and lows ${y}`, same && dt <= 3 && dv <= 0.05 && !kind, `${ours.length} of ${rows.length}, times within ${dt} min (${JSON.stringify(off)}), heights within ${dv.toFixed(3)} ft`);
}
// Days that are 23 and 25 hours long on Norfolk's clock.
const long = (iso) => (tide.midnight(Date.parse(iso), 1) - tide.midnight(Date.parse(iso))) / 3600e3;
check("clock-change days", long("2027-03-14T17:00Z") === 23 && long("2027-11-07T17:00Z") === 25 && long("2026-12-21T17:00Z") === 24, `${long("2027-03-14T17:00Z")}, ${long("2027-11-07T17:00Z")} and ${long("2026-12-21T17:00Z")} hours`);
check("no tide outside the checked years", !tide.known(Date.UTC(2025, 5, 1)) && !tide.known(Date.UTC(2036, 5, 1)) && !tide.known(NaN) && tide.known(Date.UTC(2026, 11, 21)), "2025 and 2036 refused");
console.log(failed ? `${failed} FAILED` : "all passed");
process.exitCode = failed ? 1 : 0;
