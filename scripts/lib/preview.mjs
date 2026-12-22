// Serves dist/ with `astro preview` for the length of a script, then stops it.
// Astro 7 allows one preview server at a time, so an already-running preview
// (on any port) is reused, but only when every file in this checkout's dist/ comes
// back from it byte for byte: another worktree's preview, or any other server on
// the port, is refused. A dev server is never accepted: checks must run on the
// production build. FM_PORT=<port> replaces the default 4321, so two checkouts
// can run their checks side by side.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const isDev = (html) => html.includes("/@vite/client");
let built = null;
const ours = (html) => html === (built ??= fs.readFileSync("dist/index.html", "utf8"));

// Cheap look at the home page only, used while waiting for the server to start.
async function probe(base) {
  try {
    const res = await fetch(base);
    if (!res.ok) return null;
    const html = await res.text();
    return isDev(html) ? "dev" : ours(html) ? "preview" : "other";
  } catch {
    return null;
  }
}

// Compares all of dist/ with what the server returns, 8 files at a time, and
// throws on the first difference. Pages are requested by folder, as a visitor does.
async function assertSameBuild(base) {
  const files = fs.readdirSync("dist", { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative("dist", path.join(e.parentPath, e.name)).replaceAll(path.sep, "/"));
  let next = 0;
  let wrong = null;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (!wrong && next < files.length) {
      const file = files[next++];
      // encodeURI, because the preview server does not decode an escaped & or +.
      const url = `${base}/${encodeURI(file.replace(/(^|\/)index\.html$/, "$1")).replace(/[?#]/g, encodeURIComponent)}`;
      const served = await fetch(url).then(async (res) => (res.ok ? Buffer.from(await res.arrayBuffer()) : null)).catch(() => null);
      if (!served?.equals(fs.readFileSync(path.join("dist", file)))) wrong ??= file;
    }
  }));
  if (wrong) throw new Error(`${base} serves a different build than this checkout's dist/: dist/${wrong} is missing there or differs. Stop that server or pick another port.`);
}

export const defaultPort = Number(process.env.FM_PORT) || 4321;

export async function startPreview(port = defaultPort) {
  if (!fs.existsSync("dist/index.html")) throw new Error("no production build: dist/index.html is missing. Run `npm run build` first.");
  const base = `http://localhost:${port}`;
  const found = await probe(base);
  if (found === "dev") throw new Error(`${base} is an Astro dev server; stop it or pick another port. Checks need the production build (astro preview).`);
  if (found === "preview") {
    await assertSameBuild(base);
    return { base, stop() {} };
  }
  if (found === "other") throw new Error(`${base} serves a different site or build than this checkout's dist/; stop it or pick another port.`);

  const child = spawn("npx", ["astro", "preview", "--port", String(port)], { shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const stop = () => {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill();
  };
  for (let i = 0; i < 80; i++) {
    if ((await probe(base)) === "preview") {
      try {
        await assertSameBuild(base);
      } catch (err) {
        stop();
        throw err;
      }
      return { base, stop };
    }
    const other = out.match(/already running[\s\S]*?URL:\s*(http:\/\/\S+?)\/?\s/);
    if (other) {
      const url = other[1].replace(/\/$/, "");
      if ((await probe(url)) === "preview") {
        await assertSameBuild(url);
        return { base: url, stop() {} };
      }
      throw new Error(`another astro preview server is running at ${url} but does not serve this checkout's dist/; stop it first`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`astro preview did not start on ${base}:\n${out}`);
}
