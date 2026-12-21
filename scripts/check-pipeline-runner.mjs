// 多 AI 流水线第 1+2 步检查：三条护栏 + routeDecision 三分支（假注入，不调模型）
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  runPipeline, assertCardGate, createQueuedReporter, countVerifyErrors, detectRegression,
  isBetterRound, buildMilestoneReportPayload, buildStepChangeRequestPayload, buildExceptionPausePayload,
  buildHumanHandoffPayload,
} from "../status-bridge/src/pipeline-runner.mjs";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";

import {
  prepareRun, translateDirection, captureInternal, loadContext, appearancePolicy,
  validAppearanceSweep, checkBlastRadius, evaluateFastTrack, checkWriteLock,
  checkDocSync, resolveAutoMember, writeHeartbeat, clearHeartbeat,
  determineReviewTier, determineRunMode, selectDomainHandbooks, validateConstitution,
  CORE_CONSTITUTION, MAX_CONSTITUTION_ARTICLES, buildStationmasterState,
  stripStationmasterState, parseDecisionNotes,
  evaluateEvidenceIssues, fileAppeal, listAppeals, ruleAppeal,
  parseStepsMarkdown, lockStepMap, loadStepMap, validateStepExecution, checkMilestoneGate, advanceStepMap,
  listProjects, registerProject, updateProjectProgress,
  isHumanOwner, enqueuePublishRequest, getPublishStatus, ackPublishRequest,
  splitItemizedDecision, listDeferredBranches,
} from "../status-bridge/src/pipeline-host.mjs";
const card = { id: "W-test", seen: true, decision: "continue" };

// 护栏 2：未看 / 未拍板硬拦截
assert.throws(() => assertCardGate({ seen: false, decision: "continue" }), /not seen/);
assert.throws(() => assertCardGate({ seen: true, decision: "pause" }), /not approved/);

// 护栏 1+3：指标恶化停机报卡、不回滚、报卡无 screenshot、截图只进盲审
let reported = null;
let reviewerSawScreenshot = false;
const rounds = [
  { sha: "aaa111", issues: [{ severity: "P1", file: "a.ts:10", evidence: "自动检查第 10 行报错", fixInstruction: "把 a 处改对" }] },
  { sha: "bbb222", issues: [{ severity: "P0", file: "a.ts:10", evidence: "自动检查第 10 行崩溃", fixInstruction: "这里改错了，改回去" }] },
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
assert.equal(result.history.length, 2, "硬伤变多在第 2 轮停机");
assert.match(result.stopReason, /硬伤反而比前面更多了/);
assert.equal("penalty" in result.history[0], false, "已彻底废除综合打分/扣分字段");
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
const queued=await createQueuedReporter({stateDir,card,event:{seq:9},context})( {...reported,screenshot:shot.screenshotPath,screenshotPath:shot.screenshotPath},{bestSha:"aaa111",iterHistory:result.history});
const queuedReport=JSON.parse(readFileSync(join(stateDir,"workbench-report-queue",queued+".json"),"utf8"));
assert.ok(!("screenshot" in queuedReport)&&!("screenshotPath" in queuedReport));
assert.equal(loadContext(stateDir,queued).checkpoint,true);
assert.equal(loadContext(stateDir,queued).bestSha,"aaa111");
assert.equal((await router.routeDecision({cardId:queued,decision:"continue",seen:true,seq:10})).action,"doorbell-only");
console.log("direction, rules, internal capture, receipt and no-next gate passed");

// 缺陷 1：结构化交接单（本步目标、实际改动清单、关键取舍理由、相关规矩条款）
let receivedHandoff = null;
await runPipeline({
  card,
  spec: "调整工作台心跳条样式",
  relevantRules: ["工作台全用人话，不堆术语"],
  builder: async () => ({
    commitSha: "ddd444",
    summary: "加了顶部心跳条",
    changedFiles: ["client/src/Workbench.tsx"],
    tradeoffs: ["沿用手账纸面色，不另起配色体系"],
  }),
  verify: async () => ({ passed: true, log: "" }),
  reviewer: async ({ handoff }) => {
    receivedHandoff = handoff;
    return { issues: [] };
  },
});
assert.equal(receivedHandoff.goal, "调整工作台心跳条样式");
assert.deepEqual(receivedHandoff.changedFiles, ["client/src/Workbench.tsx"]);
assert.deepEqual(receivedHandoff.tradeoffs, ["沿用手账纸面色，不另起配色体系"]);
assert.deepEqual(receivedHandoff.relevantRules, ["工作台全用人话，不堆术语"]);

// 缺陷 2：硬指标优先（报错数增加、审稿标新回归、单轮改动行数暴增）且零术语
assert.equal(countVerifyErrors("a.ts:1:1 - error TS2304: Cannot find name\nFAILED test"), 2);
const errStop = await runPipeline({
  card,
  builder: async ({ iter }) => ({ commitSha: iter === 1 ? "e111111" : "e222222", summary: "修报错", diffLines: 20 }),
  verify: async ({ iter }) => ({ passed: false, errorCount: iter === 1 ? 1 : 3, log: "error TS1" }),
  reviewer: async () => ({ issues: [{ severity: "P1", file: "a.ts:1", evidence: "error TS1", fixInstruction: "把报错修掉" }] }),
});
assert.equal(errStop.history.length, 2);
assert.match(errStop.stopReason, /报错变多了/);
assert.doesNotMatch(errStop.payload.summary, /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修/i);

const regStop = detectRegression({
  history: [],
  best: { iter: 1, errorCount: 0, diffLines: 20, p0: 0, p1: 1 },
  current: { iter: 2, errorCount: 0, diffLines: 30, p0: 0, p1: 1, newRegressions: 1, recurringIssues: 0 },
});
assert.equal(regStop.regressed, true);
assert.match(regStop.reason, /引入了 1 处新问题/);

const diffSpike = detectRegression({
  history: [],
  best: { iter: 1, errorCount: 0, diffLines: 25, p0: 0, p1: 1 },
  current: { iter: 2, errorCount: 0, diffLines: 800, p0: 0, p1: 1, newRegressions: 0, recurringIssues: 0 },
});
assert.equal(diffSpike.regressed, true);
assert.match(diffSpike.reason, /行数突然暴增/);

// 缺陷 3：爆炸半径上限（默认 5 文件 + 目录边界）
assert.equal(checkBlastRadius({ changedFiles: ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts"] }).ok, true);
assert.equal(checkBlastRadius({ changedFiles: ["1.ts", "2.ts", "3.ts", "4.ts", "5.ts", "6.ts"] }).ok, false);
assert.equal(checkBlastRadius({ changedFiles: ["client/src/Workbench.tsx", "server/src/schema.ts"], allowedDirs: ["client/src"] }).ok, false);

// 缺陷 4：直通车硬门槛 + 写锁检测 + 轻量文档同步检查（含 RULES <= 20 上限）
assert.equal(evaluateFastTrack({ changedFiles: ["client/src/Workbench.tsx"], spec: "改一个按钮文案" }).allowed, true);
assert.equal(evaluateFastTrack({ changedFiles: ["a", "b", "c", "d"], spec: "改四处" }).upgradeRequired, true);
assert.equal(evaluateFastTrack({ changedFiles: ["server/src/schema.ts"], spec: "加字段" }).upgradeRequired, true);
const lockDir = mkdtempSync(join(tmpdir(), "pipeline-lock-"));
assert.equal(checkWriteLock(lockDir).locked, false);
writeFileSync(join(lockDir, "workbench-pipeline.lock"), JSON.stringify({ pid: process.pid, cardId: "W-1", seq: 1 }));
const lockInfo = checkWriteLock(lockDir);
assert.equal(lockInfo.locked, true);
assert.equal(lockInfo.pidAlive, true);
assert.equal(existsSync(join(lockDir, "workbench-pipeline.lock")), true, "检查写锁绝不自动删锁");
const docRepo = mkdtempSync(join(tmpdir(), "pipeline-docs-"));
writeFileSync(
  join(docRepo, "WORKFLOW.md"),
  ["<!-- CORE-CONSTITUTION-START -->", ...Array.from({ length: MAX_CONSTITUTION_ARTICLES + 1 }, (_, i) => `${i + 1}. 规矩 ${i + 1}`), "<!-- CORE-CONSTITUTION-END -->"].join("\n"),
);
const syncCheck = checkDocSync({ cwd: docRepo, changedFiles: ["status-bridge/src/pipeline-runner.mjs"] });
assert.equal(syncCheck.docSyncNeeded, true);
assert.equal(syncCheck.rulesOverCap, true);

// 缺陷 5：角色分层、网页自动降级命令行备胎、额度冷却拦截
const futureQuota = { AIHOUSE_GPT_ASTRA_QUOTA_UNTIL: new Date(Date.now() + 3600_000).toISOString() };
// 2026-12-17 起 GPT 普通档走命令行，直接由本人施工，不再降级到 Astra。
const gptChat = resolveAutoMember({ member: "gpt-chat", otherMember: "gemini", env: {}, requireConfiguredCli: false });
assert.equal(gptChat.ok, true);
assert.equal(gptChat.resolved, "gpt-chat");
assert.equal(gptChat.degradedFrom, null);
const degraded = resolveAutoMember({ member: "gemini-web", otherMember: "gpt-astra", env: {}, requireConfiguredCli: false });
assert.equal(degraded.ok, true);
assert.equal(degraded.resolved, "gemini");
assert.equal(degraded.degradedFrom, "gemini-web");
const blockedByQuota = resolveAutoMember({ member: "gpt-astra", otherMember: "gemini", env: futureQuota, requireConfiguredCli: false });
assert.equal(blockedByQuota.ok, false);
assert.equal(blockedByQuota.reason, "quota");
const sameFamilyBlocked = resolveAutoMember({ member: "gemini-web", otherMember: "gemini", env: {}, requireConfiguredCli: false });
assert.equal(sameFamilyBlocked.ok, false);

// 缺陷 6 + 新组二：心跳/GPS 坐标条合并为一行 + 逐条确认/申请退回入口
writeHeartbeat(stateDir, { project: "粉色别墅", member: "gemini", stage: "正在评审", iter: 1, maxIters: 3, stepIndex: 2, totalSteps: 6, reviewTier: "L2", title: "测试", startedAt: Date.now(), timeoutMs: 900000 });
const hbSaved = JSON.parse(readFileSync(join(stateDir, "workbench-heartbeat.json"), "utf8"));
assert.equal(hbSaved.active, true);
assert.equal(hbSaved.project, "粉色别墅");
assert.equal(hbSaved.stepIndex, 2);
assert.equal(hbSaved.totalSteps, 6);
assert.equal(hbSaved.reviewTier, "L2");
clearHeartbeat(stateDir);
assert.equal(existsSync(join(stateDir, "workbench-heartbeat.json")), false);
// 2026-12-21 Workbench 拆分后源码断言读主体+workbench/ 四模块拼接，断言不减。
const wbSource = ["../client/src/Workbench.tsx","../client/src/workbench/shared.ts","../client/src/workbench/Card.tsx","../client/src/workbench/ProjectForm.tsx","../client/src/workbench/ProjectCard.tsx"]
  .map(f => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
assert.match(wbSource, /ProjectProgressCard/);
assert.doesNotMatch(wbSource, /WorkbenchGpsBar|WorkbenchHeartbeatBar/, "进度只在项目详情展示");
assert.match(wbSource, /parseSummaryItems/);
assert.match(wbSource, /退回旧版/);

// 补充硬规则第一组：改前分流定审级（L0/L1/L2，敏感强制 L2，只升不降，降级需小叽/Jade 拍板）
const l0Tier = determineReviewTier({ mode: "fast-track", plannedFiles: ["client/src/Workbench.tsx"], spec: "微调按钮文案" });
assert.equal(l0Tier.tier, "L0");
const l1Tier = determineReviewTier({ mode: "internal", plannedFiles: ["client/src/Workbench.tsx"], spec: "优化卡片折叠交互" });
assert.equal(l1Tier.tier, "L1");
const sensitiveTier = determineReviewTier({ mode: "fast-track", plannedFiles: ["server/src/privileged.ts"], spec: "小改一行" });
assert.equal(sensitiveTier.tier, "L2");
assert.equal(sensitiveTier.isSensitive, true);
const autoUpgrade = determineReviewTier({ mode: "fast-track", lockedTier: "L0", changedFiles: ["status-bridge/src/pipeline-runner.mjs"], spec: "改文案" });
assert.equal(autoUpgrade.tier, "L2");
assert.equal(autoUpgrade.upgradedFrom, "L0");
const selfDowngradeDenied = determineReviewTier({ mode: "formal", lockedTier: "L2", requestedTier: "L1", plannedFiles: ["client/src/Workbench.tsx"], spec: "常规调整" });
assert.equal(selfDowngradeDenied.downgradeBlocked, true);
assert.equal(selfDowngradeDenied.tier, "L2");
const chiiDowngradeOk = determineReviewTier({ mode: "formal", lockedTier: "L2", requestedTier: "L1", plannedFiles: ["client/src/Workbench.tsx"], spec: "常规调整", downgradeApprovedBy: "chii" });
assert.equal(chiiDowngradeOk.downgradeBlocked, false);
assert.equal(chiiDowngradeOk.tier, "L1");
const sensitiveDowngradeDenied = determineReviewTier({ mode: "formal", lockedTier: "L2", requestedTier: "L1", plannedFiles: ["server/src/workbench.ts"], spec: "改拍板逻辑", downgradeApprovedBy: "chii" });
assert.equal(sensitiveDowngradeDenied.downgradeBlocked, true);
assert.equal(sensitiveDowngradeDenied.tier, "L2");

// L0 直通运行：只跑机器检查，不调用 AI reviewer
let l0ReviewerCalled = false;
const l0Run = await runPipeline({
  card,
  reviewTier: "L0",
  builder: async () => ({ commitSha: "l000001", summary: "改了错别字", changedFiles: ["client/src/Workbench.tsx"] }),
  verify: async () => ({ passed: true, log: "" }),
  reviewer: async () => { l0ReviewerCalled = true; return { issues: [] }; },
});
assert.equal(l0ReviewerCalled, false, "L0 直通只需机器检查，不走 AI 评审");
assert.equal(l0Run.history.length, 1);

// 举证制 + 无罪推定 PASS + 分级处置（无证据 P1 自动降 P2 放行，P2/P3 不阻塞不返修）
const evEval = evaluateEvidenceIssues([
  { severity: "P1", fixInstruction: "我觉得颜色可以再好看一点", evidence: "感觉不太好" },
  { severity: "P3", fixInstruction: "变量命名可以更顺口" },
]);
assert.equal(evEval.blockingIssues.length, 0);
assert.equal(evEval.downgradedNoEvidence.length, 1);
assert.equal(evEval.innocentPass, true);
const innocentRun = await runPipeline({
  card,
  reviewTier: "L2",
  builder: async () => ({ commitSha: "pass001", summary: "调了样式" }),
  verify: async () => ({ passed: true, log: "" }),
  reviewer: async () => ({
    issues: [
      { severity: "P1", fixInstruction: "感觉还可以更精致一点" },
      { severity: "P2", fixInstruction: "注释可以顺手补一句" },
      { severity: "P3", fixInstruction: "空行可以少一行" },
    ],
  }),
});
assert.equal(innocentRun.history.length, 1, "无证据 P1 自动降 P2，P2/P3 不返修，一轮无罪推定放行");
assert.equal(innocentRun.stopReason, null);
assert.equal(innocentRun.downgradedNoEvidenceCount, 1);
assert.equal(innocentRun.advisoryIssues.length, 3);
assert.equal(isBetterRound({ verifyPassed: true, errorCount: 0, p0: 0, p1: 0, newRegressions: 0 }, { verifyPassed: true, errorCount: 0, p0: 0, p1: 1, newRegressions: 0 }), true);

// 干活 AI 申诉 + 小叽裁决（申诉期间不自动返修、不自动放行，裁决落盘）
const appealState = mkdtempSync(join(tmpdir(), "pipeline-appeal-"));
const appealedRun = await runPipeline({
  card,
  reviewTier: "L2",
  stateDir: appealState,
  isSensitive: true,
  builder: async () => ({ commitSha: "app001", summary: "调整权限校验" }),
  verify: async () => ({ passed: true, log: "" }),
  reviewer: async () => ({
    issues: [{ severity: "P1", file: "server/src/workbench.ts:28", evidence: "第 28 行未拦截某词", fixInstruction: "补拦截规则" }],
  }),
  onAppeal: async () => ({
    counterEvidence: "该词属于业务正常用语，已在 RULES.md 第 5 条明确允许",
    rationale: "避免误杀正常人话卡片",
  }),
});
assert.equal(appealedRun.history.length, 1, "申诉后立刻停下不自动返修");
assert.ok(appealedRun.appealPending && appealedRun.appealPending.status === "pending");
const appeals = listAppeals(appealState);
assert.equal(appeals.length, 1);
assert.throws(() => ruleAppeal({ stateDir: appealState, appealId: appeals[0].id, ruler: "gpt-astra", decision: "overturn" }), /只能由小叽/);
const ruled = ruleAppeal({ stateDir: appealState, appealId: appeals[0].id, ruler: "chii", decision: "overturn", reason: "核对规矩后采纳反证" });
assert.equal(ruled.status, "overturned");
assert.equal(ruled.ruling.ruler, "chii");

// 补充硬规则第二组：锁死步骤地图 + 里程碑强制汇报卡（默认 3 步） + 强制暂停异常卡
const mapState = mkdtempSync(join(tmpdir(), "pipeline-map-"));
const parsedSteps = parseStepsMarkdown([
  "1. 准备配置 @GPT",
  "2. 接入审级分流 @GPT",
  "3. 落地举证制 @GPT",
  "4. 接入工作台 GPS 条 @GPT",
  "5. 全量核验 @Gemini",
].join("\n"));
assert.equal(parsedSteps.length, 5);
const lockedMap = lockStepMap({ stateDir: mapState, project: "粉色别墅", mapVersion: "v1", steps: parsedSteps, milestoneInterval: 3 });
assert.equal(lockedMap.totalSteps, 5);
assert.equal(validateStepExecution({ stepMap: lockedMap, requestedStepIndex: 1, mapVersion: "v1" }).ok, true);
assert.equal(validateStepExecution({ stepMap: lockedMap, requestedStepIndex: 3, mapVersion: "v1" }).reasonType, "step-map-drift", "禁止跳步");
assert.equal(validateStepExecution({ stepMap: lockedMap, requestedStepIndex: 6, mapVersion: "v1" }).reasonType, "step-overflow", "超步强制拦截");
assert.equal(validateStepExecution({ stepMap: lockedMap, requestedStepIndex: 1, mapVersion: "v2" }).reasonType, "step-map-drift", "禁止私自换地图版本");
assert.equal(validateStepExecution({ stepMap: lockedMap, requestedSteps: [...parsedSteps, { id: "S6", title: "私自加步" }] }).reasonType, "step-map-drift", "禁止私自加步骤");

advanceStepMap(mapState, "粉色别墅", { completedStep: 1, summary: "完成配置" });
advanceStepMap(mapState, "粉色别墅", { completedStep: 2, summary: "完成审级" });
const afterThree = advanceStepMap(mapState, "粉色别墅", { completedStep: 3, summary: "完成举证" });
assert.equal(afterThree.completedSinceMilestone, 3);
assert.equal(afterThree.milestonePendingApproval, true);
assert.equal(checkMilestoneGate({ completedSinceMilestone: 3, milestoneInterval: 3 }).mustReport, true);
assert.equal(validateStepExecution({ stepMap: afterThree, requestedStepIndex: 4 }).reasonType, "milestone-unreported", "里程碑未汇报拍板禁止继续");

// 里程碑汇报卡、改道申请卡、异常暂停卡均全人话且无 screenshot
const mCard = buildMilestoneReportPayload({ project: "粉色别墅", stepIndex: 3, totalSteps: 5, completedSummaries: ["完成前 3 步"], upcomingSteps: ["接入 GPS 条"] });
const cCard = buildStepChangeRequestPayload({ project: "粉色别墅", currentStep: 3, totalSteps: 5, proposedChange: "在第 4 步前补一次核对", reason: "发现额外依赖" });
const eCard = buildExceptionPausePayload({ project: "粉色别墅", reasonType: "step-timeout", stepIndex: 3, totalSteps: 5, detail: "这一步跑超过 15 分钟了" });
for (const cardObj of [mCard, cCard, eCard]) {
  assert.ok(!("screenshot" in cardObj));
  assert.doesNotMatch(
    [cardObj.title, cardObj.summary, cardObj.reviewText, cardObj.nextStep].join("\n"),
    /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修/i,
    "里程碑/改道/异常卡必须全人话无术语",
  );
}
// 第三轮新增校验：三层规则架构（宪法 ≤7 条 + 领域手册按需挂载 + 站长实时状态隔离）
assert.equal(MAX_CONSTITUTION_ARTICLES, 7, "瘦身后核心宪法上限应为 7 条");
assert.ok(CORE_CONSTITUTION.length >= 1 && CORE_CONSTITUTION.length <= MAX_CONSTITUTION_ARTICLES, "内置核心宪法必须 ≤7 条");
assert.doesNotMatch(CORE_CONSTITUTION.join("\n"), /2026-12-19/, "核心宪法不得夹带临时冷却日期");
const workflowMd = readFileSync(new URL("../WORKFLOW.md", import.meta.url), "utf8");
assert.doesNotMatch(workflowMd, /2026-12-19/, "WORKFLOW.md 不得写死临时冷却日期");
assert.doesNotMatch(workflowMd, /docs\/PLAN\.md|docs\/RULES\.md/, "WORKFLOW.md 不得引用不存在的 docs/PLAN.md 或 docs/RULES.md");
const constCheck = validateConstitution(workflowMd);
assert.equal(constCheck.ok, true, `WORKFLOW.md 核心宪法校验应通过：${constCheck.error}`);
assert.ok(constCheck.count <= MAX_CONSTITUTION_ARTICLES, `WORKFLOW.md 核心宪法条数 (${constCheck.count}) 不得超过 ${MAX_CONSTITUTION_ARTICLES} 条`);
const overConst = validateConstitution(Array.from({ length: MAX_CONSTITUTION_ARTICLES + 1 }, (_, i) => `${i + 1}. 规则 ${i + 1}`).join("\n"));
assert.equal(overConst.ok, false, "超过 7 条宪法必须被机器拦截");

// 第二层：领域手册按需挂载（干哪类活只挂哪本，不全员塞满）
const villaBooks = selectDomainHandbooks({ plannedFiles: ["client/src/house/salon.ts"], visual: true, spec: "调整客厅夜景亮度" });
assert.equal(villaBooks.some((h) => h.id === "villa-appearance"), true);
assert.equal(villaBooks.some((h) => h.id === "workflow-engine"), false, "别墅外观任务不应挂载流程引擎手册");
const engineBooks = selectDomainHandbooks({ plannedFiles: ["status-bridge/src/pipeline-runner.mjs"], spec: "更新双模式护栏" });
assert.equal(engineBooks.some((h) => h.id === "workflow-engine"), true);
assert.equal(engineBooks.some((h) => h.id === "villa-appearance"), false, "流程引擎任务不应挂载别墅外观手册");
const uiGuide = "docs/specs/07-villa-functional-ui.md";
for (const file of ["VillaPhone.tsx", "DailyChat.tsx", "Agenda.tsx", "roomJournal.css", "workbench/ProjectCard.tsx"]) {
  const ui = selectDomainHandbooks({ plannedFiles: ["client/src/" + file] }).find((h) => h.id === "ui-craft");
  assert.ok(ui?.docs.includes(uiGuide), file + " must mount the UI/UE handbook");
}
assert.ok(selectDomainHandbooks({ spec: "按 UE 规范核对" }).some((h) => h.id === "ui-craft"));
assert.ok(!villaBooks.some((h) => h.id === "ui-craft"), "纯场景不自动挂手机手册");
const prepConstruction = JSON.parse(readFileSync(join(dir, "construction.json"), "utf8"));
assert.ok(Array.isArray(prepConstruction.mountedHandbooks), "construction.json 必须记录挂载的领域手册");
assert.ok(prepConstruction.runMode === "major-project" || prepConstruction.runMode === "daily-direct", "construction.json 必须锁定模式");

// 第三层：实时状态只给站长（小叽），成员请求包剥离全局实时状态
const smState = buildStationmasterState({ stateDir: mapState, project: "粉色别墅", env: {} });
assert.equal(smState.audience, "stationmaster-only");
assert.equal(smState.owner, "chii");
assert.equal(smState.stepMap.totalSteps, 5);
assert.equal(smState.quotaCooldown["gpt-astra"].blocked, false, "未设动态环境变量时不得写死旧冷却日期");
assert.equal(smState.quotaCooldown["gpt-astra"].until, null);
const stripped = stripStationmasterState({ kind: "pipeline-build", spec: "ok", stepMap: smState.stepMap, writeLock: smState.writeLock, appeals: [], quotaCooldown: smState.quotaCooldown });
assert.equal("stepMap" in stripped, false, "成员包不得含全局 stepMap");
assert.equal("writeLock" in stripped, false, "成员包不得含全局 writeLock");
assert.equal("appeals" in stripped, false, "成员包不得含全局 appeals");
assert.equal("quotaCooldown" in stripped, false, "成员包不得含额度状态");

// 两种运行模式互斥（大项目模式 vs 日常直通模式）+ 单向升级 + 不绕过敏感 L2
const dailyOk = determineRunMode({ runMode: "daily-direct", plannedFiles: ["client/src/VillaChat.tsx"], spec: "改一个按钮错别字" });
assert.equal(dailyOk.runMode, "daily-direct");
assert.equal(dailyOk.directPublishAllowed, true);
assert.equal(dailyOk.reviewTier, "L0");

const dailySensitive = determineRunMode({ runMode: "daily-direct", plannedFiles: ["server/src/workbench.ts"], spec: "改拍板校验" });
assert.equal(dailySensitive.runMode, "major-project", "敏感目录强制升级大项目模式");
assert.equal(dailySensitive.directPublishAllowed, false, "敏感改动严禁日常直通直发");
assert.equal(dailySensitive.reviewTier, "L2");

const dailyTooMany = determineRunMode({ runMode: "daily-direct", lockedRunMode: "daily-direct", changedFiles: ["a.ts", "b.ts", "c.ts", "d.ts"], spec: "小改" });
assert.equal(dailyTooMany.runMode, "major-project", "执行中超 3 文件自动升级大项目模式");
assert.equal(dailyTooMany.upgradedFrom, "daily-direct");
assert.equal(dailyTooMany.directPublishAllowed, false);

const dailyNewProj = determineRunMode({ runMode: "daily-direct", isNewProject: true, plannedFiles: ["a.ts"], spec: "新项目" });
assert.equal(dailyNewProj.runMode, "major-project", "新项目强制大项目模式");

const dailyMultiStep = determineRunMode({ runMode: "daily-direct", totalSteps: 3, plannedFiles: ["a.ts"], spec: "多步" });
assert.equal(dailyMultiStep.runMode, "major-project", "多步任务强制大项目模式");

const blockedDowngrade = determineRunMode({ runMode: "daily-direct", lockedRunMode: "major-project", plannedFiles: ["a.ts"], spec: "改文案" });
assert.equal(blockedDowngrade.downgradeBlocked, true, "未获 Jade 拍板禁止从大项目降为日常直通");

const jadeDowngradeNonSensitive = determineRunMode({ runMode: "daily-direct", lockedRunMode: "major-project", plannedFiles: ["a.ts"], spec: "改文案", downgradeApprovedBy: "jade" });
assert.equal(jadeDowngradeNonSensitive.downgradeBlocked, false);
assert.equal(jadeDowngradeNonSensitive.runMode, "daily-direct");

const jadeDowngradeSensitive = determineRunMode({ runMode: "daily-direct", lockedRunMode: "major-project", plannedFiles: ["server/src/privileged.ts"], spec: "改权限", downgradeApprovedBy: "jade" });
assert.equal(jadeDowngradeSensitive.downgradeBlocked, true, "敏感项即使申请也不得降为日常直通");

// 逐条勾选与退回旧版附一句话说明解析
const parsedItemized = parseDecisionNotes("逐条确认：同意放行 1 项，暂缓 1 项。\n- 放行：1. 调暖客厅灯光｜说明：这个效果挺好\n- 暂缓：2. 改动阳台围栏｜说明：先调淡一点再发");
assert.equal(parsedItemized.kind, "itemized");
assert.equal(parsedItemized.approvedItems.length, 1);
assert.equal(parsedItemized.approvedItems[0].note, "这个效果挺好");
assert.equal(parsedItemized.heldItems.length, 1);
assert.equal(parsedItemized.heldItems[0].note, "先调淡一点再发");

const parsedRollback = parseDecisionNotes("拍板申请退回：请小叽安全退回到最好的是第 1 轮（版本 aaa1112）并保留现场，不要自动强行覆盖工作区。｜原因：第二版颜色太暗了");
assert.equal(parsedRollback.kind, "rollback-request");
assert.equal(parsedRollback.rollbackReason, "第二版颜色太暗了");

// 第四轮新增校验：日常直通耐久发布队列与回执 + 逐条暂缓拆分支 + @我 接棒卡解析与文案
const pubState = mkdtempSync(join(tmpdir(), "pipeline-pub-"));
assert.throws(
  () => enqueuePublishRequest({ stateDir: pubState, cardId: "W-sens", seq: 1, commitSha: "abc1234", changedFiles: ["server/src/workbench.ts"], spec: "改拍板" }),
  /拒绝进入日常直通发布队列/,
  "敏感文件严禁直接入日常直通发布队列",
);
const queuedPub = enqueuePublishRequest({
  stateDir: pubState,
  cardId: "W-ok",
  seq: 1,
  commitSha: "abc1234",
  changedFiles: ["client/src/VillaChat.tsx"],
  spec: "改一个按钮错别字",
});
assert.equal(queuedPub.status, "queued");
assert.equal(getPublishStatus(pubState, queuedPub.id).state, "queued");
assert.throws(() => ackPublishRequest({ stateDir: pubState, publishId: queuedPub.id, publisher: "gemini", status: "published" }), /只能由小叽/);
const ackedPub = ackPublishRequest({ stateDir: pubState, publishId: queuedPub.id, publisher: "chii", status: "published", artifactVersion: "v1" });
assert.equal(ackedPub.status, "published");
assert.equal(getPublishStatus(pubState, queuedPub.id).state, "published");

// @我 / @小叽 步骤解析与接棒卡全人话
const hhSteps = parseStepsMarkdown("1. 调整文案 @GPT\n2. 核对配置 @我\n3. 收口发布 @小叽");
assert.equal(hhSteps[1].owner, "我");
assert.equal(isHumanOwner(hhSteps[1].owner), true);
assert.equal(hhSteps[2].owner, "小叽");
const hhCard = buildHumanHandoffPayload({
  project: "粉色别墅",
  stepIndex: 2,
  totalSteps: 3,
  stepTitle: "核对配置",
  previousSummary: "已完成文案调整",
  nextStepTitle: "收口发布",
  nextOwner: "小叽",
});
assert.ok(!("screenshot" in hhCard));
assert.doesNotMatch(
  [hhCard.title, hhCard.summary, hhCard.reviewText, hhCard.nextStep].join("\n"),
  /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修/i,
  "@我 接棒卡必须全人话无术语",
);

// 逐条暂缓拆分幂等与站长状态隔离 + 退回申请只敲门铃不硬回滚
const splitState = mkdtempSync(join(tmpdir(), "pipeline-split-"));
const split1 = await splitItemizedDecision({
  stateDir: splitState,
  cwd: null,
  cardId: "W-split",
  seq: 5,
  project: "粉色别墅",
  commitSha: "deadbee",
  parsedDecision: parsedItemized,
});
assert.equal(split1.created.length, 1);
assert.equal(listDeferredBranches(splitState).length, 1);
const split2 = await splitItemizedDecision({
  stateDir: splitState,
  cwd: null,
  cardId: "W-split",
  seq: 5,
  project: "粉色别墅",
  commitSha: "deadbee",
  parsedDecision: parsedItemized,
});
assert.equal(split2.alreadySplit, true, "同事件重复拆分支必须幂等");
assert.equal(listDeferredBranches(splitState).length, 1);
const splitSm = buildStationmasterState({ stateDir: splitState, project: "粉色别墅" });
assert.equal(splitSm.deferredBranches.length, 1);
assert.equal("deferredBranches" in stripStationmasterState({ kind: "pipeline-build", deferredBranches: splitSm.deferredBranches, pendingPublishes: [] }), false);
assert.equal("pendingPublishes" in stripStationmasterState({ kind: "pipeline-build", pendingPublishes: [] }), false);
const rbRes = await router.routeDecision({
  cardId: "W-1",
  decision: "redirect",
  seen: true,
  seq: 99,
  note: "拍板申请退回：请小叽安全退回到最好的是第 1 轮（版本 aaa1112）并保留现场，不要自动强行覆盖工作区。｜原因：太暗了",
});
assert.equal(rbRes.action, "rollback-requested", "退回旧版申请只能通知小叽安全处理，绝不自动启动施工或硬回滚");

// 第五轮新增校验：项目台账（新建项目 / 录入已有项目与当前步骤 / 调步与 step-map 同步 / GPS 待命显示）
const projState = mkdtempSync(join(tmpdir(), "pipeline-proj-"));
const createdProj = registerProject({
  stateDir: projState,
  name: "新作品集",
  repo: "jadecoltrane/Portfolio",
  summary: "整理年度代表项目并导出作品集",
  origin: "new",
  runMode: "daily-direct", // 新建项目必须被护栏强制锁为大项目模式
  steps: ["调研参考", "补齐截图", "排版导出"],
  currentStep: 1,
});
assert.equal(createdProj.runMode, "major-project", "新建项目必须强制走大项目模式");
assert.equal(createdProj.currentStep, 1);
assert.equal(createdProj.totalSteps, 3);

const importedProj = registerProject({
  stateDir: projState,
  name: "粉色别墅",
  repo: "jadecoltrane/aihouse",
  summary: "粉色法式别墅与协作工作台",
  origin: "imported",
  status: "active",
  steps: ["平面布局", "三层空房", "法式软装", "协作流程", "真任务联调", "扩展玩法"],
  currentStep: 5,
});
assert.equal(importedProj.currentStep, 5);
assert.equal(importedProj.totalSteps, 6);
const importedMap = loadStepMap(projState, "粉色别墅");
assert.equal(importedMap.currentStep, 5, "录入已有项目必须同步写入对应 step-map 当前步");
assert.equal(importedMap.completedSteps.length, 4, "录入第 5 步时前 4 步自动记为已完成");
assert.equal(listProjects(projState).length, 2);

const movedProj = updateProjectProgress({ stateDir: projState, name: "粉色别墅", currentStep: 6, status: "active" });
assert.equal(movedProj.currentStep, 6);
assert.equal(loadStepMap(projState, "粉色别墅").currentStep, 6, "调步必须同步更新 step-map");

const projSm = buildStationmasterState({ stateDir: projState, project: "粉色别墅" });
assert.equal(projSm.projects.length, 2, "站长实时状态应能看到全部已登记项目");
assert.equal("projects" in stripStationmasterState({ kind: "pipeline-build", projects: projSm.projects }), false, "成员请求包不得泄漏全局项目台账");

// Match the current two-shelf workbench contract in check-workbench-step2.
const wbTsx = wbSource;
assert.match(wbTsx, /wb-proj-step-now[\s\S]*project.currentStep/);
assert.match(wbTsx, /ProjectRegisterForm[\s\S]*新建项目/);
assert.doesNotMatch(wbTsx, /录入已有项目|CompanionStrip/);
assert.match(wbTsx, /ProjectProgressCard[\s\S]*设为当前步/, "工作台应支持查看步骤地图与调整当前步");
assert.match(wbTsx, /wb-stripe[\s\S]*wb-stripe-label/, "卡片色条应三段式且带色盲友好文字标签");
assert.match(wbTsx, /<MemberHead/);
assert.doesNotMatch(wbTsx, /createDispatchTask|dispatchTask|派活按钮|派给ta/i, "工作台不得恢复派活入口");
assert.match(wbTsx, /wb-item-note[\s\S]*wb-rollback-input/, "逐条勾选与退回旧版应支持一句话说明");
assert.match(wbTsx, /groupHistoryByStep[\s\S]*wb-step-group/, "历史记录应按步骤折叠归档");

console.log("All guardrails (6 defects + tiering/evidence/appeal/no-score + locked step-map/GPS/milestone/exception + 3-layer rules/dual-mode/UI + project registry) passed");
