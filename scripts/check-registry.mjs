// 检查登记护栏：每个 check-*.mjs 必须登记在 registry.json，
// 登记的也必须真实存在——不许再有没人跑的孤儿检查。
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const reg = JSON.parse(readFileSync(new URL("./registry.json", import.meta.url), "utf8"));
const files = readdirSync(new URL(".", import.meta.url))
  .filter(f => (f.startsWith("check-") || f.startsWith("suite-")) && f.endsWith(".mjs")).map(f => f.slice(0, -4));
const registered = [...reg.gate, ...reg.neighborhood];
assert.equal(new Set(registered).size, registered.length, "registry 有重复登记");
for (const f of files) assert.ok(registered.includes(f), `${f} 未登记到 scripts/registry.json`);
for (const r of registered) assert.ok(files.includes(r), `registry 登记了不存在的 ${r}`);
console.log(`check-registry ok: gate ${reg.gate.length}, neighborhood ${reg.neighborhood.length}`);
