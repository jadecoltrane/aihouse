// 开工前的影响范围：按源码里的相对 import 找出谁引用了计划改动的文件，
// 以及哪些现有检查脚本会覆盖它们。只读文件，不执行任何代码。
// 动态拼接的路径、资源 URL 和配置引用看不到，结果里会注明。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOTS = ["client/src", "server/src", "status-bridge/src", "status-bridge/scripts", "status-bridge/test", "scripts", "room"];
const SOURCE = /\.(?:ts|tsx|mjs|js|cjs)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", ".space-build", "assets"]);
// 也认 new URL("./x.mjs", import.meta.url)：状态桥常用它启动子进程。
const IMPORT_RX = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+|\brequire\s*\(\s*|\bnew\s+URL\s*\(\s*)["']([^"']+)["']/gm;
const EXTS = ["", ".ts", ".tsx", ".mjs", ".js", ".cjs", "/index.ts", "/index.tsx", "/index.mjs", "/index.js"];
const isCheck = (f) => /^scripts\/check-[^/]+\.mjs$/.test(f) || /\.test\.mjs$/.test(f);

function walk(cwd, dir, out) {
  let entries;
  try { entries = readdirSync(join(cwd, dir), { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const rel = dir + "/" + e.name;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(cwd, rel, out); }
    else if (SOURCE.test(e.name)) out.push(rel);
  }
}

function resolveImport(cwd, fromFile, spec, known) {
  if (!spec.startsWith(".")) return null;
  const base = relative(cwd, resolve(cwd, dirname(fromFile), spec)).replaceAll("\\", "/");
  const stems = [base];
  if (/\.(?:js|mjs)$/.test(base)) stems.push(base.replace(/\.m?js$/, ""));
  for (const stem of stems) for (const ext of EXTS) if (known.has(stem + ext)) return stem + ext;
  // 资源（glb、css、图片）按原路径记录，便于查“谁用了这个模型”。
  return existsSync(join(cwd, base)) ? base : null;
}

/** 建立反向引用表：被引用文件 -> 引用它的文件集合。 */
export function buildReverseGraph(cwd) {
  const files = [];
  for (const r of ROOTS) walk(cwd, r, files);
  const known = new Set(files);
  const reverse = new Map();
  for (const f of files) {
    let text;
    try { text = readFileSync(join(cwd, f), "utf8"); } catch { continue; }
    for (const m of text.matchAll(IMPORT_RX)) {
      const target = resolveImport(cwd, f, m[1], known);
      if (!target || target === f) continue;
      if (!reverse.has(target)) reverse.set(target, new Set());
      reverse.get(target).add(f);
    }
  }
  return { files: known, reverse };
}

/**
 * plannedFiles 可以是文件或目录。depth 为向上追溯引用的层数（默认 2）。
 * 返回每个文件的引用者、建议运行的检查脚本，以及看不到的部分。
 */
export function analyzeImpact({ cwd, plannedFiles = [], depth = 2, maxList = 12 } = {}) {
  const planned = (Array.isArray(plannedFiles) ? plannedFiles : [])
    .filter((f) => typeof f === "string" && f.trim())
    .map((f) => f.trim().replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/$/, ""));
  if (!cwd || !planned.length) return { files: [], checks: [], blindSpots: [] };
  const graph = buildReverseGraph(cwd);
  const checks = new Set();
  const results = [];
  for (const p of planned) {
    let exists = false;
    let targets = [p];
    try {
      const st = statSync(join(cwd, p));
      exists = true;
      if (st.isDirectory()) targets = [...graph.files].filter((f) => f.startsWith(p + "/"));
    } catch { /* 新文件 */ }
    const seen = new Set(targets);
    let frontier = targets;
    const dependents = [];
    for (let level = 0; level < depth && frontier.length; level++) {
      const next = [];
      for (const t of frontier) for (const d of graph.reverse.get(t) ?? []) {
        if (seen.has(d)) continue;
        seen.add(d);
        next.push(d);
        if (isCheck(d)) checks.add(d); else dependents.push(d);
      }
      frontier = next;
    }
    if (isCheck(p)) checks.add(p);
    dependents.sort();
    results.push({ file: p, exists, dependentCount: dependents.length, dependents: dependents.slice(0, maxList) });
  }
  return {
    files: results,
    checks: [...checks].sort().slice(0, 20),
    blindSpots: ["动态拼接的路径、配置里的文件名和运行时加载的资源不会出现在引用表里。"],
  };
}
