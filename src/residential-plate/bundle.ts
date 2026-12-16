import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const DIR = path.resolve(process.cwd(), "src", "residential-plate");

function compactGlsl(source: string): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.replace(/\/\/.*$/, "").trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      out.push(line);
    } else {
      out.push(line.replace(/\s+/g, " ").replace(/\s*([,;(){}])\s*/g, "$1"));
    }
  }
  return out.join("\n") + "\n";
}

const fragPlugin = {
  name: "compact-frag",
  setup(b: import("esbuild").PluginBuild) {
    b.onLoad({ filter: /\.frag$/ }, async (args) => {
      const text = await fs.promises.readFile(args.path, "utf8");
      return { contents: compactGlsl(text), loader: "text" as const };
    });
  },
};

export async function bundleInline(entryFile: string): Promise<string> {
  const result = await build({
    entryPoints: [path.join(DIR, entryFile)],
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2022"],
    write: false,
    plugins: [fragPlugin],
  });
  const code = result.outputFiles[0]?.text ?? "";
  return code.replace(/<\/script/gi, "<\\/script");
}
