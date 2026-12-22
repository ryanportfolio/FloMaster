import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import { build as esbuild } from "esbuild";

function compactGlsl(source) {
  return source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .filter(Boolean)
    .map((l) => (l.startsWith("#") ? l : l.replace(/\s+/g, " ").replace(/\s*([,;(){}])\s*/g, "$1")))
    .join("\n") + "\n";
}

// Bundles one lazy WebGL scene into its own hashed chunk and exposes its URL as a virtual module,
// so the page loads it only when it needs it.
function sceneIntegration(name, srcPath, file) {
  const VIRTUAL_ID = `virtual:${name}-scene-url`;
  const RESOLVED_ID = "\0" + VIRTUAL_ID;
  let isDev = false;
  let built = null;

  async function ensureBuilt() {
    if (built) return built;
    const entry = fileURLToPath(new URL(`./${srcPath}`, import.meta.url));
    const result = await esbuild({
      entryPoints: [entry],
      bundle: true,
      minify: true,
      format: "esm",
      target: ["es2022"],
      write: false,
      plugins: [{
        name: "copper-frag-raw",
        setup(b) {
          b.onResolve({ filter: /\.(frag|vert)\?raw$/ }, (args) => ({
            path: path.resolve(args.resolveDir, args.path.replace(/\?raw$/, "")),
            namespace: "frag-raw",
          }));
          b.onLoad({ filter: /.*/, namespace: "frag-raw" }, async (args) => ({
            contents: compactGlsl(await fs.promises.readFile(args.path, "utf8")),
            loader: "text",
          }));
        },
      }],
    });
    const code = result.outputFiles[0].text;
    const hash = crypto.createHash("sha256").update(code).digest("hex").slice(0, 8);
    built = { code, rel: `_astro/${file}.${hash}.js`, url: `/_astro/${file}.${hash}.js` };
    return built;
  }

  return {
    name: `${name}-scene-chunk`,
    hooks: {
      "astro:config:setup"({ command, updateConfig }) {
        isDev = command === "dev";
        updateConfig({
          vite: {
            plugins: [{
              name: `virtual-${name}-scene-url`,
              resolveId(id) {
                if (id === VIRTUAL_ID) return RESOLVED_ID;
              },
              async load(id) {
                if (id !== RESOLVED_ID) return;
                if (isDev) return `export default ${JSON.stringify("/" + srcPath)};`;
                const out = await ensureBuilt();
                return `export default ${JSON.stringify(out.url)};`;
              },
            }],
          },
        });
      },
      async "astro:build:done"({ dir }) {
        const out = await ensureBuilt();
        const dest = path.join(fileURLToPath(dir), out.rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, out.code, "utf8");
      },
    },
  };
}

export default defineConfig({
  site: "https://flomasters.example",
  trailingSlash: "ignore",
  scopedStyleStrategy: "class",
  integrations: [
    sceneIntegration("copper", "src/components/copper/scene.ts", "scene"),
    sceneIntegration("repair", "src/components/repair/scene.ts", "repair-scene"),
    sceneIntegration("water", "src/components/water/scene.ts", "water-scene"),
    sceneIntegration("flood", "src/components/valve/scene.ts", "valve-scene"),
    sceneIntegration("valve-handle", "src/components/valve/handle.ts", "valve-handle"),
    sceneIntegration("plate", "src/residential-plate/entry.mjs", "pressure-plate"),
    sceneIntegration("plate-worker", "src/residential-plate/worker.mjs", "plate-worker"),
    sceneIntegration("hull-check", "src/components/hull-check.ts", "hull-check"),
    sceneIntegration("callback-form", "src/scripts/callback-form.ts", "callback-form"),
  ],
  build: {
    // Small static site: inlining the CSS removes the only render-blocking request.
    inlineStylesheets: "always",
  },
});
