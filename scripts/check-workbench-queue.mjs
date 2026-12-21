// 协作队列导出 + 多仓库提交动态（Jade 2026-12-21 批准）：
// 工作台单一源生成人话队列，缺登记明说不猜；提交动态
// 项目-仓库对应只从工作台派生、每条标项目名。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildQueueMarkdown, normalizeRepo } from "../server/src/workbench/queue-markdown.mjs";

assert.equal(normalizeRepo("jadecoltrane/aihouse"), "jadecoltrane/aihouse");
assert.equal(normalizeRepo("https://github.com/jadecoltrane/Daily-English.git"), "jadecoltrane/Daily-English");
assert.equal(normalizeRepo(""), "");
assert.equal(normalizeRepo("本地文件夹"), "");

const md = buildQueueMarkdown([
  { name: "粉色别墅", status: "active", archiveState: "ongoing", summary: "别墅与工作台",
    repo: "jadecoltrane/aihouse", currentStep: 5, totalSteps: 6, currentOwner: "chii",
    steps: [{ index: 5, title: "新流程真任务联调", owner: "gpt-chat" }],
    roles: { builder: "gpt-chat", architect: "gpt-astra", artist: "gemini", reviewer: "grok", translator: "gemini" },
    pauseReason: "" },
  { name: "没登记的项目", status: "paused", archiveState: "ongoing", summary: "",
    repo: "", currentStep: 1, totalSteps: 2, currentOwner: "gemini",
    steps: [{ index: 1, title: "想清楚再说" }],
    roles: { builder: "gpt-chat", architect: "gpt-astra", artist: "gemini", reviewer: "grok", translator: "gemini" },
    pauseReason: "等 Jade 有空" },
], Date.UTC(2026, 11, 21, 14, 40));
assert.match(md, /workbench-queue:generated:start/);
assert.match(md, /生成来源：粉色别墅工作台/);
assert.match(md, /只读不手改/);
assert.match(md, /## 粉色别墅（进行中）/);
assert.match(md, /仓库：`jadecoltrane\/aihouse`/);
assert.match(md, /下一步：第 5\/6 步：新流程真任务联调/);
assert.match(md, /负责人：GPT 普通档/);
assert.match(md, /缺登记（工作台没填仓库，不猜）/);
assert.match(md, /暂停原因：等 Jade 有空/);

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const workbench = read("server/src/workbench.ts");
assert.match(workbench, /projectRepos\(projects\)/);
assert.match(workbench, /missingRepo/);
assert.ok((workbench.match(/await exportWorkbenchQueue\(ctx\)/g) ?? []).length >= 4,
  "登记/更新/报步/拍板后都要自动导出队列");
const privileged = read("server/src/privileged.ts");
assert.match(privileged, /workbenchQueueExport: \{/);
assert.match(privileged, /Meta\/collaboration\/协作队列\.md/);
assert.match(privileged, /历史手维护内容（首次导出时保留）/);
assert.match(privileged, /no-clone/);
const ui = read("client/src/workbench/RecentCommits.tsx");
assert.match(ui, /c\.project/);
assert.match(ui, /没登记仓库/);
assert.match(ui, /重新导出/);
console.log("Workbench queue export + multi-repo commits OK");
