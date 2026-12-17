import path from "node:path";
import { build, transformSync } from "esbuild";

// Astro executes static prerender chunks from dist/.prerender/chunks/, so import.meta.url
// does not point into src/ during `astro build`; resolve relative to the project root instead.
const DIR = path.resolve(process.cwd(), "src", "scripts");
const bundleCache = new Map<string, Promise<string>>();
const minifyCache = new Map<string, string>();

export function bundleInlineScript(entryFile: string): Promise<string> {
  const run = () =>
    build({
      entryPoints: [path.join(DIR, entryFile)],
      bundle: true,
      minify: true,
      format: "iife",
      target: ["es2022"],
      write: false,
    }).then((result) => (result.outputFiles[0]?.text ?? "").replace(/<\/script/gi, "<\\/script"));

  if (import.meta.env.DEV) return run();

  let pending = bundleCache.get(entryFile);
  if (!pending) {
    pending = run().catch((err) => {
      bundleCache.delete(entryFile);
      throw err;
    });
    bundleCache.set(entryFile, pending);
  }
  return pending;
}

export function minifyInlineJs(key: string, source: string): string {
  const run = () =>
    transformSync(source, { minify: true, loader: "js" }).code.trim().replace(/<\/script/gi, "<\\/script");
  if (import.meta.env.DEV) return run();
  let cached = minifyCache.get(key);
  if (cached === undefined) {
    cached = run();
    minifyCache.set(key, cached);
  }
  return cached;
}
