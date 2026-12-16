// 多 AI 流水线第 1+2 步检查：三条护栏 + routeDecision 三分支（假注入，不调模型）
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPipeline, assertCardGate, createQueuedReporter } from "../status-bridge/src/pipeline-runner.mjs";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";

import { prepareRun, translateDirection, captureInternal, loadContext, appearancePolicy, validAppearanceSweep } from "../status-bridge/src/pipeline-host.mjs";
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
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "continue", seen:true, seq: 1 })).action, "pipeline-launched");
assert.equal(launched.card.seen, true);
assert.equal((await router.routeDecision({ cardId: "W-unknown", decision: "continue", seen:true, seq: 2 })).action, "doorbell-only");
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "redirect", note: "改方向", seen:true, seq: 3 })).action, "pipeline-launched");
assert.equal(launched.card.decision,"redirect");
assert.equal(launched.event.note,"改方向");
assert.equal((await router.routeDecision({ cardId: "W-1", decision: "pause", seq: 4 })).action, "recorded");

console.log("pipeline-runner: 三护栏 + 自动分发三分支通过。");

assert.equal((await router.routeDecision({cardId:"W-1",decision:"continue",seen:false,seq:5})).action,"blocked");
assert.equal((await router.routeDecision({cardId:"W-1",decision:"continue",seen:true,seq:1})).action,"already-claimed");
const cwd=mkdtempSync(join(tmpdir(),"pipeline-repo-"));
mkdirSync(join(cwd,".aihouse"));
writeFileSync(join(cwd,".aihouse","RUBRIC.json"),JSON.stringify({checks:[{id:"existing",check:"保留原有设计"}]}));
const context={builder:"gpt-astra",reviewer:"gemini",spec:"改花园",visual:true,screenshotCmd:["capture","{output}"]};
assert.equal(appearancePolicy({spec:"摆放新书"}),null);
assert.ok(appearancePolicy({spec:"外墙色调太暗"}));
assert.equal(validAppearanceSweep({reference:"参考",sharedControl:"共享",inspected:["甲","甲"],exceptions:[]}),false);
const revised=await translateDirection({context,note:"颜色再淡点",id:"test",cwd,call:()=>async packet=>{
  assert.match(packet.appearancePolicy.standard,/anti-whack-a-mole/);
  assert.match(packet.instruction,/不扩大授权/);
  return {spec:"降低颜色饱和度",checks:["比原来的颜色淡"]};
}});
assert.equal(JSON.parse(readFileSync(join(cwd,".aihouse","RUBRIC.json"),"utf8")).checks.length,2);
const {dir}=prepareRun({cwd,id:"test",context:revised,card,baseSha:"abc"});
assert.ok(existsSync(join(dir,"RULES.md")));
const shot=await captureInternal({context,dir,iter:1,cwd,run:async argv=>{writeFileSync(argv[1],Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(32)]));return {passed:true};}});
assert.ok(shot.passed && shot.screenshotPath.startsWith(dir));
const noShot=await captureInternal({context,dir,iter:2,cwd,run:async()=>({passed:true})});
assert.equal(noShot.passed,false);
const queued=await createQueuedReporter({stateDir,card,event:{seq:9},context})( {...reported,screenshot:shot.screenshotPath,screenshotPath:shot.screenshotPath});
const queuedReport=JSON.parse(readFileSync(join(stateDir,"workbench-report-queue",queued+".json"),"utf8"));
assert.ok(!("screenshot" in queuedReport)&&!("screenshotPath" in queuedReport));
assert.equal(loadContext(stateDir,queued).checkpoint,true);
assert.equal((await router.routeDecision({cardId:queued,decision:"continue",seen:true,seq:10})).action,"doorbell-only");
console.log("direction, rules, internal capture, receipt and no-next gate passed");
