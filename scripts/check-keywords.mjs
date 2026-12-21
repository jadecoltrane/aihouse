// 关键词单一源护栏（2026-12-21 统一）：词表只在
// server/src/keywords.mjs 定义，preflight / pipeline-host /
// actions 派生；别处再手抄一份就挂。派生结果与统一前逐词一致
// 由样本回归盯着（漏一个词静默不触发是最怕的）。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  APPEARANCE_WORDS, ESCALATION_KEYWORDS, HANDBOOK_KEYWORDS,
  RISK_KEYWORDS, SENSITIVE_PATHS, SENSITIVE_WORDS, wordsPattern,
} from "../server/src/keywords.mjs";
import { RISKS, preflight } from "../status-bridge/src/preflight.mjs";
import {
  DEFAULT_SENSITIVE_POLICY, DOMAIN_HANDBOOKS,
  appearancePolicy, determineReviewTier, selectDomainHandbooks,
} from "../status-bridge/src/pipeline-host.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

// 词表本身：非空、无重复
for (const [name, list] of [
  ["ESCALATION", ESCALATION_KEYWORDS], ["SENSITIVE", SENSITIVE_WORDS],
  ["APPEARANCE.zh", APPEARANCE_WORDS.zh], ["APPEARANCE.en", APPEARANCE_WORDS.en],
]) {
  assert.ok(list.length > 0, name + " 为空");
  assert.equal(new Set(list).size, list.length, name + " 有重复词");
}
for (const [id, table] of Object.entries(RISK_KEYWORDS)) {
  assert.ok(table.zh.length && table.paths.length, id + " 词表或路径为空");
}
for (const [id, table] of Object.entries(HANDBOOK_KEYWORDS)) {
  assert.ok(table.words.length && table.paths.length, id + " 词表或路径为空");
}

// 派生一致：preflight 风险词 = 表中 zh+en，路径同表
for (const risk of RISKS) {
  const table = RISK_KEYWORDS[risk.id];
  assert.ok(table, risk.id + " 不在关键词表里");
  assert.deepEqual(risk.keywords.map((k) => k.w), [...table.zh, ...table.en]);
  assert.deepEqual(risk.paths, table.paths);
}
// 手册与敏感策略派生一致
for (const hb of DOMAIN_HANDBOOKS) {
  assert.deepEqual(hb.pathPatterns, HANDBOOK_KEYWORDS[hb.id].paths);
  assert.equal(hb.specPattern.source, wordsPattern(HANDBOOK_KEYWORDS[hb.id].words).source);
}
assert.deepEqual(DEFAULT_SENSITIVE_POLICY.pathPatterns, SENSITIVE_PATHS);
assert.equal(DEFAULT_SENSITIVE_POLICY.specPattern.source, wordsPattern(SENSITIVE_WORDS).source);

// 行为样本：统一前能触发的现在还触发
assert.ok(preflight({ spec: "客厅沙发换个颜色" }).some((x) => x.id === "scene"));
assert.ok(preflight({ spec: "刘海阴影有点脏" }).some((x) => x.id === "hair"));
assert.ok(preflight({ plannedFiles: ["drizzle/0031_x.sql"] }).some((x) => x.id === "private"));
assert.ok(selectDomainHandbooks({ spec: "夜景灯光调整" }).some((x) => x.id === "villa-appearance"));
assert.ok(selectDomainHandbooks({ spec: "审级护栏" }).some((x) => x.id === "workflow-engine"));
assert.equal(determineReviewTier({ spec: "改数据库迁移", plannedFiles: ["server/src/schema.ts"] }).tier, "L2");
assert.ok(appearancePolicy({ title: "夜景太暗", spec: "", directionNote: "" }));
assert.ok(appearancePolicy({ title: "饱和度", spec: "", directionNote: "" }));
assert.equal(appearancePolicy({ title: "普通任务", spec: "", directionNote: "" }), null);
assert.ok(ESCALATION_KEYWORDS.includes("需要拍板"));

// 别处不许再手抄：三处消费方不得出现词表字面量
// 2026-12-21 pipeline-host 拆分后词表消费方在 host/ 子模块，逐个查。
for (const path of ["status-bridge/src/preflight.mjs", "status-bridge/src/host/tiering.mjs", "status-bridge/src/host/member-routing.mjs", "server/src/actions.ts"]) {
  const src = read(path);
  assert.ok(src.includes("keywords.mjs"), path + " 没从单一源导入");
  assert.doesNotMatch(src, /夜景\|夜色\|specPattern: \/[^/]*\|/, path + " 又手抄了词表正则");
}
assert.doesNotMatch(read("server/src/actions.ts"), /ESCALATION_KEYWORDS = \[/);
console.log("check-keywords ok");
