// 开工风险提示与影响范围的回归检查：node --test scripts/check-ai-preflight.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { RISKS, preflight, checklist } from "../status-bridge/src/preflight.mjs";
import { analyzeImpact } from "../status-bridge/src/impact.mjs";
import { prepareRun, checkDocSync, validateConstitution, constitutionMatches } from "../status-bridge/src/pipeline-host.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const ids = (opts) => preflight(opts).map((x) => x.id);

function tempDir(t) {
  const cwd = mkdtempSync(join(tmpdir(), "house-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}
function put(cwd, file, text) {
  mkdirSync(join(cwd, dirname(file)), { recursive: true });
  writeFileSync(join(cwd, file), text);
}

test("每条风险都有会触发它的需求样例和验证方法", () => {
  const seen = new Set();
  for (const r of RISKS) {
    assert.ok(!seen.has(r.id), `重复的风险 id：${r.id}`);
    seen.add(r.id);
    assert.ok(r.risk && r.verify && r.owner, `${r.id} 缺少说明`);
    assert.ok(r.examples.length > 0, `${r.id} 至少要有一句需求样例`);
    for (const doc of r.docs) assert.ok(existsSync(join(root, doc)), `${r.id} 引用的文档不存在：${doc}`);
    for (const ex of r.examples) assert.ok(ids({ spec: ex }).includes(r.id), `「${ex}」没有触发 ${r.id}`);
  }
});

test("Jade 常说的需求能命中对应风险", () => {
  assert.deepEqual(ids({ spec: "帮我改一下刘海阴影" }), ["shading", "hair"]);
  assert.ok(ids({ spec: "晚上换上睡衣，在客厅沙发上一起看电影" }).includes("motion"));
  assert.ok(ids({ spec: "晚上换上睡衣，在客厅沙发上一起看电影" }).includes("scene"));
  assert.ok(ids({ spec: "AI 记住我的喜好" }).includes("private"));
  assert.ok(ids({ spec: "多 AI 一起做" }).includes("handoff"));
  assert.ok(ids({ spec: "", plannedFiles: ["client/src/villaResidents.ts"] }).includes("motion"));
});

test("常见误报已排除", () => {
  assert.deepEqual(ids({ spec: "修正拼写" }), []);
  assert.ok(!ids({ plannedFiles: ["client/src/house/chairBack.ts"] }).includes("hair"), "chair 不是头发");
  assert.ok(!ids({ spec: "fix the chair" }).includes("hair"));
  assert.ok(!ids({ spec: "move it to the right" }).includes("motion"), "right 不是 rig");
  assert.ok(!ids({ spec: "修一下交接文档的错别字" }).includes("handoff"));
  assert.deepEqual(ids({ spec: "Fix hairShader banding" }).includes("hair"), true);
});

test("视觉任务没有命中具体领域时补一条整体画面检查", () => {
  assert.deepEqual(ids({ visual: true }), ["visual"]);
  assert.ok(!ids({ spec: "刘海", visual: true }).includes("visual"));
});

test("提示不复制需求原文", () => {
  const items = preflight({ spec: "刘海 private-example 私聊内容", visual: true });
  assert.doesNotMatch(JSON.stringify(items) + checklist(items), /private-example|私聊内容/);
});

test("影响范围：找出直接、间接引用者和覆盖它的检查脚本", (t) => {
  const cwd = tempDir(t);
  put(cwd, "client/src/house/chairBack.ts", "export const back = 1;\n");
  put(cwd, "client/src/house/furniture.ts", 'import { back } from "./chairBack";\nexport const f = back;\n');
  put(cwd, "client/src/scene.tsx", 'import { f } from "./house/furniture";\n');
  put(cwd, "scripts/check-furniture.mjs", 'import { f } from "../client/src/house/furniture.ts";\n');
  put(cwd, "status-bridge/src/a.mjs", 'const w = new URL("./b.mjs", import.meta.url);\n');
  put(cwd, "status-bridge/src/b.mjs", "export {};\n");
  const r = analyzeImpact({ cwd, plannedFiles: ["client/src/house/chairBack.ts", "client/src/new.ts", "status-bridge/src/b.mjs"] });
  assert.deepEqual(r.files[0].dependents, ["client/src/house/furniture.ts", "client/src/scene.tsx"]);
  assert.deepEqual(r.checks, ["scripts/check-furniture.mjs"]);
  assert.equal(r.files[1].exists, false);
  assert.deepEqual(r.files[2].dependents, ["status-bridge/src/a.mjs"]);
  const dir = analyzeImpact({ cwd, plannedFiles: ["client/src/house"] });
  assert.ok(dir.files[0].dependents.includes("client/src/scene.tsx"));
  assert.ok(r.blindSpots.length > 0);
});

test("命令行 tier-check 输出风险和影响范围", (t) => {
  const state = tempDir(t);
  const report = JSON.parse(execFileSync(process.execPath, [join(root, "status-bridge/scripts/pipeline.mjs"),
    "tier-check", "client/src/Workbench.tsx", "--spec=工作台派活", "--state-dir=" + state], { cwd: root, encoding: "utf8" }));
  assert.deepEqual(report.preflight.map((x) => x.id), ["ui", "dispatch"]);
  assert.equal(report.impact.files[0].file, "client/src/Workbench.tsx");
  assert.ok(report.impact.files[0].exists);
  const plain = execFileSync(process.execPath, [join(root, "status-bridge/scripts/pipeline.mjs"),
    "tier-check", "--visual", "--spec=刘海阴影与后发亮条", "--plain", "--state-dir=" + state], { cwd: root, encoding: "utf8" });
  assert.match(plain, /转灯/);
  assert.match(plain, /不加高光条、描线/);
});

test("真实开工准备把同一份提醒交给施工和评审", (t) => {
  const cwd = tempDir(t);
  put(cwd, ".aihouse/RUBRIC.json", "{}");
  const { dir, rubric } = prepareRun({ cwd, id: "sample", context: { spec: "工作台派活", builder: "example",
    plannedFiles: ["client/src/Workbench.tsx"], rubric: "keep-me" }, card: { id: "local" }, baseSha: "a".repeat(40) });
  const rules = readFileSync(join(dir, "RULES.md"), "utf8");
  const saved = JSON.parse(readFileSync(join(dir, "construction.json"), "utf8"));
  assert.match(rules, /允许工作台独立派活/);
  assert.doesNotMatch(rules, /绝不恢复派活/);
  assert.match(rubric, /keep-me/);
  assert.deepEqual(saved.preflight.map((x) => x.id), ["ui", "dispatch"]);
  assert.ok(saved.impact && Array.isArray(saved.impact.files));
  for (const { verify } of saved.preflight) assert.ok(rules.includes(verify) && rubric.includes(verify));
});

test("WORKFLOW.md 与开工说明的核心条款逐字一致，条数不变的改动也能发现", (t) => {
  const source = readFileSync(join(root, "WORKFLOW.md"), "utf8");
  assert.ok(constitutionMatches(validateConstitution(source).articles), "当前 WORKFLOW.md 与 CORE_CONSTITUTION 不一致");
  const cwd = tempDir(t);
  writeFileSync(join(cwd, "WORKFLOW.md"), source.replace("允许工作台独立派活", "旧版规则"));
  assert.ok(checkDocSync({ cwd }).reminders.some((x) => x.includes("核心条款")));
});
