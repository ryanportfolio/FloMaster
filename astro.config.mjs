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

function copperSceneIntegration() {
  const VIRTUAL_ID = "virtual:copper-scene-url";
  const RESOLVED_ID = "\0" + VIRTUAL_ID;
  let isDev = false;
  let built = null;

  async function ensureBuilt() {
    if (built) return built;
    const entry = fileURLToPath(new URL("./src/components/copper/scene.ts", import.meta.url));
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
          b.onResolve({ filter: /\.frag\?raw$/ }, (args) => ({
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
    built = { code, rel: `_astro/scene.${hash}.js`, url: `/_astro/scene.${hash}.js` };
    return built;
  }

  return {
    name: "copper-scene-chunk",
    hooks: {
      "astro:config:setup"({ command, updateConfig }) {
        isDev = command === "dev";
        updateConfig({
          vite: {
            plugins: [{
              name: "virtual-copper-scene-url",
              resolveId(id) {
                if (id === VIRTUAL_ID) return RESOLVED_ID;
              },
              async load(id) {
                if (id !== RESOLVED_ID) return;
                if (isDev) return `export default "/src/components/copper/scene.ts";`;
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
  integrations: [copperSceneIntegration()],
  build: {
    // Small static site: inlining the CSS removes the only render-blocking request.
    inlineStylesheets: "always",
  },
});
