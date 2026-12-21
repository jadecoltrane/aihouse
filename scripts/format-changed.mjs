// 只格式化本次改动（相对 HEAD 的已暂存+未暂存）里的代码文件，
// 不全仓重排版。用法：node scripts/format-changed.mjs [--check]
import { execFileSync } from "node:child_process";
const check = process.argv.includes("--check");
const out = execFileSync("git", ["diff", "--name-only", "HEAD"], { encoding: "utf8" });
const staged = execFileSync("git", ["diff", "--name-only", "--cached"], { encoding: "utf8" });
const files = [...new Set([...out.split("\n"), ...staged.split("\n")])]
  .filter((f) => /\.(ts|tsx|mjs|js|json|css)$/.test(f) && !f.startsWith("client/src/house/"));
if (!files.length) { console.log("format-changed: 没有可格式化的改动文件"); process.exit(0); }
execFileSync("bun", ["x", "prettier", check ? "--check" : "--write", ...files], { stdio: "inherit" });
