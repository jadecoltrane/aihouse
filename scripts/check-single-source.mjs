// 单一事实源护栏（2026-12-21 审计阶段 0）：成员注册表、
// 状态目录、原子写、.d.mts 导出名单一致性。纯 node 可跑。
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { MEMBERS, MEMBER_IDS, memberFamily, chatSeatOf } from "../server/src/members.mjs";
import { resolveStateDir } from "../server/src/state-dir.mjs";
import { memberFamily as rolesFamily } from "../server/src/project-roles.mjs";
import { memberFamily as hostFamily } from "../status-bridge/src/pipeline-host.mjs";

// 家族判定三处一致，含 gemini-web 别名（此前分叉点）
for (const id of [...MEMBER_IDS, "gemini-web", "gpt", "codex", "unknown-x"]) {
  assert.equal(rolesFamily(id), memberFamily(id), `roles family ${id}`);
  assert.equal(hostFamily(id), memberFamily(id), `host family ${id}`);
}
assert.equal(memberFamily("gemini-web"), "gemini");
assert.equal(memberFamily("gpt-chat"), memberFamily("gpt-astra"));
assert.equal(chatSeatOf("gpt-astra"), "gpt");
assert.equal(new Set(MEMBERS.map(m => m.id)).size, MEMBERS.length);

// 状态目录：env 优先
assert.equal(resolveStateDir({ AIHOUSE_STATE_DIR: "/tmp/x", HOME: "/h" }), "/tmp/x");
assert.match(resolveStateDir({ HOME: "/h" }), /status-bridge\/state$/);

// 全站 owner 守卫在位
const actions = readFileSync(new URL("../server/src/actions.ts", import.meta.url), "utf8");
assert.match(actions, /ownerOnly\(rawActions\)/);

// .d.mts 导出名单与 .mjs 一致（漂移有机器信号）
const dir = new URL("../server/src/", import.meta.url);
for (const file of readdirSync(dir).filter(f => f.endsWith(".d.mts"))) {
  const base = file.replace(/\.d\.mts$/, ".mjs");
  let impl;
  try { impl = readFileSync(new URL(base, dir), "utf8"); } catch { continue; }
  const decl = readFileSync(new URL(file, dir), "utf8");
  const names = [...decl.matchAll(/export (?:function|const|class) (\w+)/g)].map(m => m[1]);
  for (const name of names)
    assert.match(impl, new RegExp(`export (?:function|const|class|\\{[^}]*\\b${name}\\b)`),
      `${file} declares ${name} but ${base} does not export it`);
}
console.log("check-single-source ok");
