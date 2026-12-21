// 项目角色表与工作台派活：node --test scripts/check-workbench-team.mjs（Node 24，无模型、无网络、不碰 app.db）
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_PROJECT_ROLES, PROJECT_ROLES, checkProjectRoles, normalizeProjectRoles, runMembersFromRoles,
} from "../server/src/project-roles.mjs";
import { readProjectRoles, writeProjectRoles } from "../server/src/project-roles-store.mjs";
import { assertContext, fillRunMembers, memberFamily } from "../status-bridge/src/pipeline-host.mjs";
import {
  dispatchBrief, dispatchImpact, isLive, newRequestId, stopLabel, validateDispatch, canRetry,
} from "../client/src/workbenchDispatch.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "workbench-team-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("默认分工可用：复核和施工、架构不同家族，小叽不进自动流程", () => {
  assert.deepEqual(checkProjectRoles(DEFAULT_PROJECT_ROLES), []);
  for (const id of ["builder", "architect"])
    assert.notEqual(memberFamily(DEFAULT_PROJECT_ROLES[id]), memberFamily(DEFAULT_PROJECT_ROLES.reviewer));
  assert.equal(PROJECT_ROLES.length, 5);
});

test("角色表校验写成人话", () => {
  assert.match(checkProjectRoles({ ...DEFAULT_PROJECT_ROLES, builder: "chii" })[0], /小叽负责统筹/);
  assert.match(checkProjectRoles({ ...DEFAULT_PROJECT_ROLES, reviewer: "gpt-astra" })[0], /不同家族/);
  assert.match(checkProjectRoles({ ...DEFAULT_PROJECT_ROLES, builder: "grok", architect: "gemini", reviewer: "gemini" })[0], /架构/);
  assert.deepEqual(checkProjectRoles({ ...DEFAULT_PROJECT_ROLES, artist: "chii" }), [], "技术美术可以由小叽兼任");
  assert.deepEqual(normalizeProjectRoles('{"builder":"gemini","x":"y","reviewer":"nobody"}'),
    { ...DEFAULT_PROJECT_ROLES, builder: "gemini" });
  assert.deepEqual(normalizeProjectRoles("坏数据"), DEFAULT_PROJECT_ROLES);
  assert.equal(runMembersFromRoles(DEFAULT_PROJECT_ROLES, { hard: true }).builder, "gpt-astra");
});

test("主机角色表：私有文件、默认回退、拒绝同家族复核", (t) => {
  const dir = temp(t);
  assert.equal(readProjectRoles(dir, "粉色别墅").source, "default");
  writeProjectRoles(dir, "粉色别墅", { ...DEFAULT_PROJECT_ROLES, builder: "gemini", reviewer: "grok" });
  const saved = readProjectRoles(dir, "粉色别墅");
  assert.equal(saved.source, "saved");
  assert.equal(saved.roles.builder, "gemini");
  assert.equal(statSync(join(dir, "workbench-project-roles.json")).mode & 0o777, 0o600);
  assert.throws(() => writeProjectRoles(dir, "粉色别墅", { ...DEFAULT_PROJECT_ROLES, reviewer: "gpt-chat" }), /不同家族/);
  assert.equal(readProjectRoles(dir, "粉色别墅").roles.builder, "gemini", "失败的写入不覆盖旧分工");
});

test("开工登记按项目角色表补齐成员，施工单写明的优先", (t) => {
  const dir = temp(t);
  writeProjectRoles(dir, "粉色别墅", { ...DEFAULT_PROJECT_ROLES, builder: "gpt-astra", reviewer: "gemini", translator: "grok" });
  const filled = fillRunMembers({ project: "粉色别墅", spec: "改客厅灯光", verifyCmd: ["bun", "run", "typecheck"] }, dir);
  assert.equal(filled.builder, "gpt-astra");
  assert.equal(filled.reviewer, "gemini");
  assert.equal(filled.translator, "grok");
  assert.deepEqual(filled.roleSource, { source: "saved", filled: ["builder", "reviewer", "translator"] });
  assertContext(filled);
  assert.equal(fillRunMembers({ project: "粉色别墅", spec: "x", builder: "grok" }, dir).builder, "grok");
  assert.equal(fillRunMembers({ spec: "x" }, dir).builder, undefined, "没写项目就不猜成员");
  assert.equal(fillRunMembers({ project: "新项目", spec: "x", hard: true }, dir).builder, "gpt-astra");

  const order = join(dir, "order.json");
  writeFileSync(order, JSON.stringify({ project: "粉色别墅", title: "调整花园的颜色", spec: "只调整指定花园区域。", visual: false, verifyCmd: ["bun", "run", "typecheck"], maxIters: 3 }));
  const out = execFileSync(process.execPath, [join(root, "status-bridge/scripts/pipeline.mjs"), "register", "W-TEAM-1", order, "--state-dir=" + dir],
    { cwd: root, encoding: "utf8" });
  assert.match(out, /施工：gpt-astra｜复核：gemini（按项目角色表补齐）/);
  const ctx = JSON.parse(readFileSync(join(dir, "workbench-card-context", "W-TEAM-1.json"), "utf8"));
  assert.equal(ctx.builder, "gpt-astra");
});

test("迁移可从头执行；同一请求号只能建一单，旧行请求号为空不冲突", () => {
  const db = new DatabaseSync(":memory:");
  const files = readdirSync(join(root, "drizzle")).filter((f) => f.endsWith(".sql")).sort();
  const journal = JSON.parse(read("drizzle/meta/_journal.json")).entries.map((e) => e.tag + ".sql");
  assert.deepEqual(journal, files, "每个迁移文件都要登记在 _journal.json");
  for (const f of files) for (const sql of read("drizzle/" + f).split("--> statement-breakpoint")) if (sql.trim()) db.exec(sql);
  const insert = db.prepare(`INSERT INTO dispatch_tasks (id, member_id, task, state, risk, brief, result, created_at, updated_at, revision, request_id, project)
    VALUES (?, 'gemini', 't', 'ready', '', '', '', 0, 0, 0, ?, '')`);
  insert.run("T-1", null);
  insert.run("T-2", null);
  insert.run("T-3", "D-same");
  assert.throws(() => insert.run("T-4", "D-same"), /UNIQUE/);
  db.exec(`INSERT INTO workbench_projects (id, name, created_at, updated_at) VALUES ('P-1', '测试', 0, 0)`);
  assert.equal(db.prepare("SELECT roles_json FROM workbench_projects").get().roles_json, "{}");
});

test("派活的校验、确认页文案和回执按钮", () => {
  assert.match(validateDispatch("", "gemini"), /写下/);
  assert.match(validateDispatch("x".repeat(121), "gemini"), /最多 120/);
  assert.match(validateDispatch("写欢迎语", "nobody"), /接收成员/);
  assert.equal(validateDispatch(" 写欢迎语 ", "gemini"), "");
  assert.equal(dispatchBrief("粉色别墅", " 写欢迎语 "), "[粉色别墅] 写欢迎语");
  assert.equal(dispatchBrief("", "写欢迎语"), "写欢迎语");
  assert.match(dispatchImpact("chii").join(""), /小叽预检后才执行/);
  assert.match(dispatchImpact("gemini").join(""), /立即开始执行/);
  for (const m of ["chii", "gemini"]) assert.match(dispatchImpact(m).join(""), /不会批准发布/);
  const id = newRequestId();
  assert.match(id, /^[A-Za-z0-9_-]{8,80}$/, "请求号要符合服务端格式");
  assert.notEqual(id, newRequestId());
  assert.equal(stopLabel("ready"), "取消");
  assert.equal(stopLabel("running"), "申请停止");
  assert.equal(stopLabel("stopping"), null);
  assert.equal(stopLabel("done"), null);
  assert.ok(isLive("running") && !isLive("done"));
  assert.ok(canRetry("failed") && !canRetry("running"));
});

test("界面与服务端接线：确认后才提交，带请求号；同号去重", () => {
  const panel = read("client/src/WorkbenchTeam.tsx");
  assert.equal(panel.match(/api\.createDispatchTask\(/g)?.length, 1, "只有确认派发一个提交入口");
  assert.match(panel, /createDispatchTask\(\{[^}]*requestId/);
  assert.match(panel, /stage === "confirm"[\s\S]*确认派发/);
  const wb = read("client/src/Workbench.tsx");
  assert.match(wb, /<DispatchPanel projects=\{projects\}\/>/, "首页有派发任务");
  assert.match(wb, /<ProjectRoles /, "项目页有角色分工");
  const server = read("server/src/dispatch-tasks.ts");
  assert.match(server, /requestId:z\.string\(\)\.trim\(\)\.min\(8\)\.max\(80\)/);
  assert.match(server, /sameRequest\(prior/);
  assert.match(read("server/src/workbench.ts"), /privileged: \[privileged\.workbenchProjectRoles, privileged\.workbenchQueueExport\]/);
});
