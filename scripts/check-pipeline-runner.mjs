// 多 AI 流水线第 1+2 步检查：三条护栏 + routeDecision 三分支（假注入，不调模型）
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPipeline, assertCardGate } from "../status-bridge/src/pipeline-runner.mjs";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";

const card = { id: "W-test", seen: true, decision: "continue" };

// 护栏 2：未看 / 未拍板硬拦截
assert.throws(() => assertCardGate({ seen: false, decision: "continue" }), /not seen/);
assert.throws(() => assertCardGate({ seen: true, decision: "pause" }), /not approved/);

// 护栏 1+3：指标恶化停机报卡、不回滚、报卡无 screenshot、截图只进盲审
let reported = null;
let reviewerSawScreenshot = false;
const rounds = [
  { sha: "aaa111", issues: [{ severity: "P1", file: "a.ts", fixInstruction: "把 a 处改对" }] },
  { sha: "bbb222", issues: [{ severity: "P0", file: "a.ts", fixInstruction: "这里改错了，改回去" }] },
];
const result = await runPipeline({
  card,
  title: "测试这一轮",
  builder: async ({ iter }) => ({ commitSha: rounds[iter - 1].sha, summary: `第 ${iter} 轮的改动` }),
  verify: async () => ({ passed: true, log: "ok", screenshotPath: ".aihouse/runs/x/iter.png" }),
  reviewer: Object.assign(
    async ({ iter, screenshotPath }) => {
      if (screenshotPath) reviewerSawScreenshot = true;
      return { issues: rounds[iter - 1].issues };
    },
    { member: "gemini" },
  ),
  reportCard: async (payload) => { reported = payload; },
});
assert.equal(result.history.length, 2, "恶化在第 2 轮停机");
assert.match(result.stopReason, /比前面还差/);
assert.equal(result.best.commitSha, "aaa111", "推荐版本是最优轮");
assert.equal(reported.commitSha, "bbb222", "卡上填最新现场，不回滚");
assert.ok(!("screenshot" in reported), "护栏3：报卡 payload 无 screenshot");
assert.ok(reviewerSawScreenshot, "截图只传给盲审");
assert.match(reported.summary, /最好的是第 1 轮/);
assert.match(reported.nextStep, /点「继续」/);
// 卡文案人话：标题/说明/评审/下一步不许有术语
assert.doesNotMatch(
  [reported.title, reported.summary, reported.reviewText, reported.nextStep].join("\n"),
  /pipeline|typecheck|import|commit|verify|penalty|\bP[012]\b|盲审|流水线|返修/i,
  "卡文案不许有术语",
);

// 干净通过：一轮出卡即停，不串联
let cleanReports = 0;
const clean = await runPipeline({
  card,
  builder: async () => ({ commitSha: "ccc333" }),
  verify: async () => ({ passed: true, log: "" }),
  reviewer: async () => ({ issues: [] }),
  reportCard: async () => { cleanReports++; },
});
assert.equal(clean.history.length, 1);
assert.equal(cleanReports, 1, "只报一张卡");

// routeDecision 三分支
const stateDir = mkdtempSync(join(tmpdir(), "pipeline-check-"));
writeFileSync(join(stateDir, "workbench-cards-meta.json"), JSON.stringify({ "W-1": { builder: "gpt-astra", reviewer: "gemini" } }));
let launched = null;
const router = createDecisionRouter({ stateDir, launchPipeline: async (x) => { launched = x; } });
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "continue", seq: 1 })).action, "pipeline-launched");
assert.equal(launched.card.seen, true);
assert.equal((await router.routeDecision({ cardId: "W-unknown", decision: "continue", seq: 2 })).action, "doorbell-only");
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "redirect", note: "改方向", seq: 3 })).action, "redirect-queued");
assert.equal(JSON.parse(readFileSync(join(stateDir, "workbench-redirects.json"), "utf8"))[0].note, "改方向");
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "pause", seq: 4 })).action, "recorded");

console.log("pipeline-runner: 三护栏 + 自动分发三分支通过。");
