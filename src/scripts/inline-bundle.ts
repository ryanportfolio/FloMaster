import path from "node:path";
import { build } from "esbuild";

const DIR = path.resolve(process.cwd(), "src", "scripts");
const cache = new Map<string, Promise<string>>();

export function bundleInlineScript(entryFile: string): Promise<string> {
  let pending = cache.get(entryFile);
  if (!pending) {
    pending = build({
      entryPoints: [path.join(DIR, entryFile)],
      bundle: true,
      minify: true,
      format: "iife",
      target: ["es2022"],
      write: false,
    }).then((result) => (result.outputFiles[0]?.text ?? "").replace(/<\/script/gi, "<\\/script"));
    cache.set(entryFile, pending);
  }
  return pending;
}
