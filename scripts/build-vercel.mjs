// Vercel's build command (vercel.json). A production deployment gets the public build; every other
// deployment gets the review build, which stays hidden from search engines.
import { spawnSync } from "node:child_process";

const script = process.env.VERCEL_ENV === "production" ? "build:public" : "build";
console.log(`VERCEL_ENV=${process.env.VERCEL_ENV ?? "(unset)"}: npm run ${script}`);
process.exitCode = spawnSync("npm", ["run", script], { stdio: "inherit", shell: process.platform === "win32" }).status ?? 1;
