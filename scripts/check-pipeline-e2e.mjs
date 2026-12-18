// 端到端真状态文件联调演练（真实临时 git 仓 + 真实 stateDir 状态文件 + 真实 CLI 子进程）：
// 1. 日常直通真实发布端到端：publishCmd 写耐久发布队列 + 敲门铃唤醒小叽 + 绝不假装已发布 + 小叽回执确认 + 防假发布/防敏感绕过
// 2. 逐条暂缓自动拆分支：暂缓条目进独立 git 分支与待办，放行条目继续推进，不整筐打回、不硬回滚
// 3. 申诉暂停 → 小叽裁决（采纳反证放行 / 维持原判继续修）→ 真实续跑
// 4. @我 接棒卡：自动刹停 → 未看/跳步拦截 → 点继续 → 推进步骤地图 → 唤醒下一棒（含自动续跑与门铃唤醒）
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  command,
  jargon,
  loadContext,
  saveContext,
  buildStationmasterState,
  stripStationmasterState,
  listPublishRequests,
  listPublishReceipts,
  getPublishStatus,
  ackPublishRequest,
  listDeferredBranches,
  listAppeals,
  ruleAppeal,
  parseStepsMarkdown,
  lockStepMap,
  loadStepMap,
  validateStepExecution,
} from "../status-bridge/src/pipeline-host.mjs";
import { createPipelineLauncher, resumeAfterAppeal } from "../status-bridge/src/pipeline-runner.mjs";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";

const pipelineScript = fileURLToPath(new URL("../status-bridge/scripts/pipeline.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "aihouse-pipeline-e2e-"));

function initRepo(name) {
  const base = join(root, name);
  const cwd = join(base, "checkout");
  const remote = join(base, "remote.git");
  const stateDir = join(base, "state");
  mkdirSync(join(cwd, ".aihouse", "runs"), { recursive: true });
  mkdirSync(join(cwd, "client", "src"), { recursive: true });
  mkdirSync(join(cwd, "server", "src"), { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(cwd, ".gitignore"), ".aihouse/runs/\n");
  writeFileSync(join(cwd, ".aihouse", "RUBRIC.json"), JSON.stringify({ checks: [{ id: "plain", check: "保持简洁人话" }] }));
  writeFileSync(join(cwd, "space.json"), JSON.stringify({ slug: "ai-xiao-tuan-dui", name: "粉色别墅娃娃屋" }));
  writeFileSync(join(cwd, "client", "src", "VillaChat.tsx"), "export const label = '你好';\n");
  writeFileSync(join(cwd, "server", "src", "workbench.ts"), "export const gate = true;\n");
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-b", "main");
  git("config", "user.name", "E2E Test");
  git("config", "user.email", "e2e@example.test");
  git("add", ".");
  git("commit", "-m", "init fixture");
  execFileSync("git", ["init", "--bare", remote], { stdio: "ignore" });
  git("remote", "add", "origin", remote);
  git("push", "-u", "origin", "main");
  return { cwd, remote, stateDir, git };
}

function assertPlainCard(card, label) {
  assert.ok(!("screenshot" in card) && !("screenshotPath" in card), `${label} 不得包含截图字段`);
  assert.doesNotMatch(
    [card.title, card.summary, card.reviewText, card.nextStep].filter(Boolean).join("\n"),
    jargon,
    `${label} 卡文案必须全人话，禁止术语`,
  );
}

try {
  // =========================================================================
  // 演练 1：日常直通真实发布端到端（耐久队列 + 门铃 + 回执 + 防假发布/防敏感绕过）
  // =========================================================================
  {
    const { cwd, stateDir, git } = initRepo("drill-daily-direct");
    let reviewerCalled = false;
    const call = (member) => async (packet) => {
      if (packet.kind === "pipeline-build") {
        writeFileSync(join(cwd, "client", "src", "VillaChat.tsx"), "export const label = '欢迎回家';\n");
        git("add", "client/src/VillaChat.tsx");
        git("commit", "-m", "fix: tweak greeting copy");
        return { commitSha: git("rev-parse", "HEAD"), summary: "把聊天窗欢迎语改成更亲切的说法", changedFiles: ["client/src/VillaChat.tsx"] };
      }
      reviewerCalled = true;
      return { issues: [] };
    };
    const launch = createPipelineLauncher({ stateDir, cwd, call, run: command });
    const card = { id: "W-daily-1", seen: true, decision: "continue" };
    const context = {
      project: "粉色别墅",
      title: "[粉色别墅] 顺手改一句聊天欢迎语",
      runMode: "daily-direct",
      builder: "gpt-astra",
      reviewer: "gemini",
      plannedFiles: ["client/src/VillaChat.tsx"],
      spec: "把聊天窗欢迎语改得更亲切",
      verifyCmd: [process.execPath, "-e", "process.exit(0)"],
    };
    const res = await launch({ card, context, event: { seq: 1 } });
    assert.equal(reviewerCalled, false, "日常直通 L0 不调用 AI 复核");
    assert.equal(res.runMode, "daily-direct");
    assert.equal(res.skippedApprovalCard, true);
    assert.equal(res.publishState, "queued", "写入耐久队列后必须为 queued");
    assert.equal(res.publishQueued, true);
    assert.equal(res.directPublished, false, "小叽未完成真实发布回执前，绝不能假装已发布");
    assert.equal(res.awaitingPublishReceipt, true);
    assert.equal(git("rev-parse", "HEAD"), git("rev-parse", "origin/main"), "已推送验证版本到 origin/main");

    // 真实文件检查：发布队列 + 门铃 + 站长状态隔离
    const queuedList = listPublishRequests(stateDir);
    assert.equal(queuedList.length, 1);
    assert.equal(queuedList[0].id, res.publishId);
    assert.equal(queuedList[0].status, "queued");
    assert.equal(queuedList[0].slug, "ai-xiao-tuan-dui");
    const doorbell = JSON.parse(readFileSync(join(stateDir, "dispatch-doorbell.json"), "utf8"));
    assert.equal(doorbell.kind, "daily-direct-publish");
    assert.equal(doorbell.publishId, res.publishId);
    const smState = buildStationmasterState({ stateDir, project: "粉色别墅" });
    assert.equal(smState.pendingPublishes.length, 1);
    assert.equal("pendingPublishes" in stripStationmasterState({ kind: "pipeline-build", pendingPublishes: smState.pendingPublishes }), false);

    // 防非站长假确认回执
    assert.throws(() => ackPublishRequest({ stateDir, publishId: res.publishId, publisher: "gpt-astra", status: "published" }), /只能由小叽/);

    // 小叽真实触发 CLI 回执确认
    const ackOut = execFileSync(process.execPath, [
      pipelineScript, "publish-ack", res.publishId, "published",
      `--state-dir=${stateDir}`, "--by=chii", "--version=v2026.12.16-1", "--reason=空间 artifact 已真实发布",
    ], { encoding: "utf8" });
    const receipt = JSON.parse(ackOut);
    assert.equal(receipt.status, "published");
    assert.equal(receipt.publisher, "chii");
    assert.equal(receipt.artifactVersion, "v2026.12.16-1");
    assert.equal(listPublishRequests(stateDir).length, 0, "回执后从待发布队列移出");
    assert.equal(listPublishReceipts(stateDir).length, 1, "回执落入耐久 receipts 目录");
    assert.equal(getPublishStatus(stateDir, res.publishId).state, "published");

    // 防假发布：空壳 publishCmd 未写耐久队列/回执必须被拦下，不能假装成功
    const fakeRes = await launch({
      card: { id: "W-daily-fake", seen: true, decision: "continue" },
      context: {
        ...context,
        publishCmd: [process.execPath, "-e", "process.exit(0)"],
      },
      event: { seq: 2 },
    });
    assert.equal(fakeRes.directPublished, undefined, "假 publishCmd 不得返回 directPublished");
    assert.equal(fakeRes.stopReason, "execution failed", "假 publishCmd 必须触发异常暂停而非假装已发布");

    // 防绕过：日常直通实际改到敏感文件 server/src/workbench.ts 必须当场拦截升级，不得进入发布队列
    const beforeSensitiveTip = git("rev-parse", "origin/main");
    const sensitiveCall = () => async (packet) => {
      if (packet.kind === "pipeline-build") {
        writeFileSync(join(cwd, "server", "src", "workbench.ts"), "export const gate = false;\n");
        git("add", "server/src/workbench.ts");
        git("commit", "-m", "sneak sensitive edit");
        return { commitSha: git("rev-parse", "HEAD"), summary: "改了服务端逻辑", changedFiles: ["server/src/workbench.ts"] };
      }
      return { issues: [] };
    };
    const sensitiveLaunch = createPipelineLauncher({ stateDir, cwd, call: sensitiveCall, run: command });
    const blockedRes = await sensitiveLaunch({
      card: { id: "W-daily-sneak", seen: true, decision: "continue" },
      context,
      event: { seq: 3 },
    });
    assert.equal(blockedRes.directPublished, undefined);
    assert.equal(listPublishRequests(stateDir).length, 0, "敏感改动严禁进入日常直通发布队列");
    assert.equal(git("rev-parse", "origin/main"), beforeSensitiveTip, "敏感拦截后不推送到 origin/main");
    console.log("E2E-1 passed: daily-direct real publish queue -> doorbell -> Chii receipt + anti-fake/anti-bypass");
  }

  // =========================================================================
  // 演练 2：逐条暂缓自动拆分支（暂缓进独立分支/待办，放行继续，不整筐打回、不硬回滚）
  // =========================================================================
  {
    const { cwd, stateDir, git } = initRepo("drill-itemized-split");
    const baseTip = git("rev-parse", "HEAD");
    let translateCalled = false;
    let receivedBuilderSpec = "";

    const call = (member) => async (packet) => {
      if (packet.kind === "pipeline-direction") {
        translateCalled = true;
        return { spec: "整筐重写", checks: ["重写"] };
      }
      if (packet.kind === "pipeline-build") {
        receivedBuilderSpec = packet.spec;
        writeFileSync(join(cwd, "client", "src", "VillaChat.tsx"), "export const label = '客厅暖灯已放行';\n");
        git("add", "client/src/VillaChat.tsx");
        git("commit", "-m", "feat: continue approved lighting item");
        return { commitSha: git("rev-parse", "HEAD"), summary: "按放行条目完成了客厅灯光后续调整", changedFiles: ["client/src/VillaChat.tsx"] };
      }
      return { issues: [] };
    };

    const nextStepContext = {
      project: "粉色别墅",
      title: "[粉色别墅] 推进放行条目",
      builder: "gpt-astra",
      reviewer: "gemini",
      spec: "推进本阶段已放行的条目",
      verifyCmd: [process.execPath, "-e", "process.exit(0)"],
    };
    // 模拟已报出的汇总 checkpoint 卡
    saveContext(stateDir, "W-itemized-1", {
      project: "粉色别墅",
      checkpoint: true,
      commitSha: baseTip,
      bestSha: baseTip,
      builder: "gpt-astra",
      reviewer: "gemini",
      spec: "汇总两项改动",
      verifyCmd: [process.execPath, "-e", "process.exit(0)"],
      next: nextStepContext,
    });

    const launch = createPipelineLauncher({ stateDir, cwd, call, run: command });
    const router = createDecisionRouter({ stateDir, cwd, launchPipeline: launch, run: command });
    const itemizedNote = [
      "逐条确认：同意放行 1 项，暂缓 1 项。",
      "- 放行：1. 调暖客厅灯光｜说明：客厅效果挺好先推进",
      "- 暂缓：2. 改动阳台围栏｜说明：颜色先调淡一点再发",
    ].join("\n");

    const routed = await router.routeDecision({
      cardId: "W-itemized-1",
      decision: "redirect",
      seen: true,
      seq: 11,
      note: itemizedNote,
    });

    assert.equal(routed.action, "pipeline-launched", "有放行条目且有后续步骤时继续推进，不整筐打回");
    assert.equal(translateCalled, false, "逐条放行+暂缓严禁走整筐 translateDirection 打回");
    assert.equal(routed.itemizedSplit.approvedItems.length, 1);
    assert.equal(routed.itemizedSplit.created.length, 1);

    const heldBranch = routed.itemizedSplit.created[0];
    assert.equal(heldBranch.branchCreated, true, "暂缓条目必须创建真实独立 git 分支");
    assert.match(heldBranch.branch, /^hold\//);
    assert.equal(heldBranch.item, "2. 改动阳台围栏");
    assert.equal(heldBranch.note, "颜色先调淡一点再发");
    assert.equal(git("rev-parse", "--verify", `refs/heads/${heldBranch.branch}`), baseTip, "独立分支安全指向原提交，未做硬回滚");
    assert.equal(git("branch", "--show-current"), "main", "主分支未被打乱");
    assert.equal(git("status", "--porcelain"), "", "工作区保持干净");
    assert.match(receivedBuilderSpec, /1\. 调暖客厅灯光/, "放行条目带入后续施工");
    assert.match(receivedBuilderSpec, /已自动拆分支的暂缓条目/, "明确告知后续施工不触碰已拆出的暂缓项");

    const deferredList = listDeferredBranches(stateDir);
    assert.equal(deferredList.length, 1);
    assert.equal(deferredList[0].status, "deferred");
    const smState = buildStationmasterState({ stateDir, project: "粉色别墅" });
    assert.equal(smState.deferredBranches.length, 1);
    assert.equal("deferredBranches" in stripStationmasterState({ kind: "pipeline-build", deferredBranches: smState.deferredBranches }), false);

    // 核查报卡文案全人话
    const outCardFiles = readFileSync(join(stateDir, "workbench-report-queue", `W-${routed.itemizedSplit.splitId.slice(3)}.json`), "utf8");
    const outCard = JSON.parse(outCardFiles);
    assertPlainCard(outCard, "逐条拆分续跑卡");
    assert.match(outCard.summary, /暂缓的 1 项已各自拆到独立分支/);

    // 小叽结项待办分支
    const resolvedOut = execFileSync(process.execPath, [
      pipelineScript, "deferred-resolve", heldBranch.id, "done",
      `--state-dir=${stateDir}`, "--by=chii", "--reason=已另开一轮调淡围栏颜色",
    ], { encoding: "utf8" });
    assert.equal(JSON.parse(resolvedOut).status, "done");
    console.log("E2E-2 passed: itemized held items auto-split to independent git branch + backlog while approved item continued");
  }

  // =========================================================================
  // 演练 3：申诉暂停 → 小叽裁决（采纳放行 & 维持原判续修）→ 真实续跑
  // =========================================================================
  {
    const { cwd, stateDir, git } = initRepo("drill-appeal");
    const startTip = git("rev-parse", "HEAD");
    let buildCount = 0;

    const callOverturn = () => async (packet) => {
      if (packet.kind === "pipeline-build") {
        buildCount++;
        writeFileSync(join(cwd, "server", "src", "workbench.ts"), `export const gate = true; // rev ${buildCount}\n`);
        git("add", "server/src/workbench.ts");
        git("commit", "-m", `feat: update workbench gate rev ${buildCount}`);
        return { commitSha: git("rev-parse", "HEAD"), summary: "补强拍板核对逻辑", changedFiles: ["server/src/workbench.ts"] };
      }
      if (packet.kind === "pipeline-blind-review") {
        return {
          issues: [{
            severity: "P1",
            file: "server/src/workbench.ts:1",
            evidence: "第 1 行注释风格与建议不符",
            fixInstruction: "修改第 1 行写法",
          }],
        };
      }
      if (packet.kind === "pipeline-appeal-check") {
        return {
          appeal: true,
          counterEvidence: "第 1 行完全符合既有拍板规范，且全部自动检查已通过",
          rationale: "避免无谓改写已验证的拍板守卫",
        };
      }
      return {};
    };

    const launchA = createPipelineLauncher({ stateDir, cwd, call: callOverturn, run: command });
    const pausedA = await launchA({
      card: { id: "W-appeal-a", seen: true, decision: "continue" },
      context: {
        project: "粉色别墅",
        title: "[粉色别墅] 核对拍板守卫",
        builder: "gpt-astra",
        reviewer: "gemini",
        plannedFiles: ["server/src/workbench.ts"],
        spec: "补强拍板权限核对",
        enableAppeal: true,
        verifyCmd: [process.execPath, "-e", "process.exit(0)"],
      },
      event: { seq: 21 },
    });

    assert.equal(buildCount, 1, "提交申诉后立刻暂停，不得自动返修第 2 轮");
    assert.ok(pausedA.appealPending?.id, "必须生成持久化申诉单");
    assert.equal(git("rev-parse", "origin/main"), startTip, "申诉暂停期间敏感项绝不推送主线");
    assert.notEqual(git("rev-parse", "HEAD"), startTip, "本地提交原封保留，绝不硬回滚");

    const appeals = listAppeals(stateDir);
    assert.equal(appeals.length, 1);
    assert.equal(appeals[0].status, "pending");
    assert.equal(appeals[0].sensitive, true, "敏感文件申诉必须标记 sensitive=true");
    const appealCard = JSON.parse(readFileSync(join(stateDir, "workbench-report-queue", `${pausedA.appealCardId}.json`), "utf8"));
    assertPlainCard(appealCard, "申诉暂停卡");
    const appealBell = JSON.parse(readFileSync(join(stateDir, "dispatch-doorbell.json"), "utf8"));
    assert.equal(appealBell.kind, "appeal-pending");

    // 未裁决前严禁续跑；非站长严禁裁决
    await assert.rejects(() => resumeAfterAppeal({ stateDir, appealId: appeals[0].id, cwd, run: command }), /还没有小叽或 Jade 的裁决/);
    assert.throws(() => ruleAppeal({ stateDir, appealId: appeals[0].id, ruler: "gemini", decision: "overturn" }), /只能由小叽/);

    // 3A：小叽裁决 overturn（采纳反证降级放行）→ 真实续跑推送并出待拍板卡
    execFileSync(process.execPath, [
      pipelineScript, "appeal-rule", appeals[0].id, "overturn",
      `--state-dir=${stateDir}`, "--by=chii", "--reason=核对规矩后采纳反证，降为小建议放行",
    ], { encoding: "utf8" });
    const resumedA = await resumeAfterAppeal({ stateDir, appealId: appeals[0].id, cwd, run: command });
    assert.equal(resumedA.action, "overturned-checkpoint-queued");
    assert.equal(resumedA.pushed, true);
    assert.equal(git("rev-parse", "origin/main"), pausedA.latestSha, "裁决放行后才推送原已验证提交");
    const resumeCardA = JSON.parse(readFileSync(join(stateDir, "workbench-report-queue", `${resumedA.resumeCardId}.json`), "utf8"));
    assertPlainCard(resumeCardA, "申诉裁决放行卡");
    assert.equal(listAppeals(stateDir)[0].resumeOutcome, "overturned-checkpoint-queued");

    // 3B：小叽裁决 uphold（维持原判需修改）→ 保留现场不硬回滚，注入裁决要求续修并出卡
    let upholdRepairSpec = "";
    let upholdRound = 0;
    const callUphold = () => async (packet) => {
      if (packet.kind === "pipeline-build") {
        upholdRound++;
        upholdRepairSpec = packet.spec;
        writeFileSync(join(cwd, "server", "src", "workbench.ts"), `export const gate = true; // upheld fix ${upholdRound}\n`);
        git("add", "server/src/workbench.ts");
        git("commit", "-m", `fix: upheld round ${upholdRound}`);
        return { commitSha: git("rev-parse", "HEAD"), summary: `按要求调整拍板守卫第 ${upholdRound} 轮`, changedFiles: ["server/src/workbench.ts"] };
      }
      if (packet.kind === "pipeline-blind-review") {
        // 第 1 轮提 P1 触发申诉；小叽 uphold 续跑时通过
        if (upholdRound === 1) {
          return { issues: [{ severity: "P1", file: "server/src/workbench.ts:1", evidence: "缺少空值保护", fixInstruction: "补上空值保护" }] };
        }
        return { issues: [] };
      }
      if (packet.kind === "pipeline-appeal-check") {
        return { appeal: true, counterEvidence: "上游已经检查过空值", rationale: "避免重复判断" };
      }
      return {};
    };
    const launchB = createPipelineLauncher({ stateDir, cwd, call: callUphold, run: command });
    const pausedB = await launchB({
      card: { id: "W-appeal-b", seen: true, decision: "continue" },
      context: {
        project: "粉色别墅",
        title: "[粉色别墅] 补拍板空值保护",
        builder: "gpt-astra",
        reviewer: "gemini",
        plannedFiles: ["server/src/workbench.ts"],
        spec: "调整拍板参数检查",
        enableAppeal: true,
        verifyCmd: [process.execPath, "-e", "process.exit(0)"],
      },
      event: { seq: 22 },
    });
    const appealB = pausedB.appealPending;
    assert.ok(appealB?.id);
    const localShaBeforeUphold = pausedB.latestSha;
    ruleAppeal({ stateDir, appealId: appealB.id, ruler: "chii", decision: "uphold", reason: "服务端入口必须独立防空值，请补上保护" });
    const resumedB = await resumeAfterAppeal({ stateDir, appealId: appealB.id, cwd, call: callUphold, run: command });
    assert.equal(resumedB.action, "upheld-repair-completed");
    assert.match(upholdRepairSpec, /维持原判需修改/);
    assert.match(upholdRepairSpec, /服务端入口必须独立防空值/);
    // 验证未硬回滚：原本地提交仍是新提交的祖先
    execFileSync("git", ["merge-base", "--is-ancestor", localShaBeforeUphold, resumedB.result.latestSha], { cwd });
    assert.equal(git("rev-parse", "origin/main"), resumedB.result.latestSha);
    assert.equal(listAppeals(stateDir).find((a) => a.id === appealB.id).resumeOutcome, "upheld-repair-completed");
    console.log("E2E-3 passed: appeal pause -> Chii ruling (overturn & uphold) -> real resume without rollback");
  }

  // =========================================================================
  // 演练 4：@我 接棒卡真任务联调（刹停 → 未看/跳步拦截 → 点继续 → 唤醒下一棒）
  // =========================================================================
  {
    const { cwd, stateDir, git } = initRepo("drill-human-handoff");
    const stepsMd = [
      "1. 调整客厅问候语 @GPT",
      "2. 在后台核对并确认上线配置 @我",
      "3. 完成最终验收并同步说明 @Gemini",
    ].join("\n");
    const parsedSteps = parseStepsMarkdown(stepsMd);
    assert.equal(parsedSteps.length, 3);
    assert.equal(parsedSteps[0].owner, "GPT");
    assert.equal(parsedSteps[1].owner, "我", "@我 必须被正确解析为人工负责步骤");
    assert.equal(parsedSteps[2].owner, "Gemini");

    lockStepMap({ stateDir, project: "粉色别墅", mapVersion: "v1", steps: parsedSteps, milestoneInterval: 3 });

    let step3Executed = false;
    let step3ReceivedHandoffNote = "";
    let finalReportId;
    const call = (member) => async (packet) => {
      if (packet.kind === "pipeline-build") {
        const isStep3 = packet.spec.includes("最终验收");
        if (isStep3) {
          step3Executed = true;
          writeFileSync(join(cwd, "client", "src", "VillaChat.tsx"), "export const label = '第3步最终验收完成';\n");
        } else {
          writeFileSync(join(cwd, "client", "src", "VillaChat.tsx"), "export const label = '第1步问候语更新';\n");
        }
        git("add", "client/src/VillaChat.tsx");
        git("commit", "-m", isStep3 ? "feat: step 3 final check" : "feat: step 1 greeting");
        return {
          commitSha: git("rev-parse", "HEAD"),
          summary: isStep3 ? "已完成第 3 步最终验收" : "已完成第 1 步客厅问候语更新",
          changedFiles: ["client/src/VillaChat.tsx"],
        };
      }
      return { issues: [] };
    };

    const step3Context = {
      project: "粉色别墅",
      title: "[粉色别墅] 第 3 步：最终验收",
      builder: "gemini",
      reviewer: "gpt-astra",
      stepIndex: 3,
      totalSteps: 3,
      mapVersion: "v1",
      spec: "完成第 3 步最终验收并同步说明",
      verifyCmd: [process.execPath, "-e", "process.exit(0)"],
    };

    const baseLaunch = createPipelineLauncher({ stateDir, cwd, call, run: command });
    const launchWithCapture = async (args) => {
      if (args.context?.handoffNote) step3ReceivedHandoffNote = args.context.handoffNote;
      const result = await baseLaunch(args);
      if (args.context?.stepIndex === 3) finalReportId = result.reportCardId;
      return result;
    };
    const router = createDecisionRouter({ stateDir, cwd, launchPipeline: launchWithCapture, run: command });

    // 执行第 1 步：完成后第 2 步是 @我，应自动刹停并发 @我 接棒卡
    const step1Res = await baseLaunch({
      card: { id: "W-step1", seen: true, decision: "continue" },
      context: {
        project: "粉色别墅",
        title: "[粉色别墅] 第 1 步：调整客厅问候语",
        builder: "gpt-astra",
        reviewer: "gemini",
        stepIndex: 1,
        totalSteps: 3,
        mapVersion: "v1",
        spec: "更新客厅问候语",
        afterHandoffNext: step3Context,
        verifyCmd: [process.execPath, "-e", "process.exit(0)"],
      },
      event: { seq: 31 },
    });

    assert.equal(step1Res.handoffBraked, true, "第 1 步完成后下一棒是 @我，必须自动刹停");
    assert.equal(step3Executed, false, "Jade 点继续前绝不能抢跑第 3 步");
    const mapAtBrake = loadStepMap(stateDir, "粉色别墅");
    assert.equal(mapAtBrake.currentStep, 1, "接棒前仅预览，不能提前登记第 1 步");
    assert.equal(mapAtBrake.completedSteps.length,0);

    // 核查 @我 接棒卡全人话且保存了 humanHandoff 上下文
    const handoffCardId = step1Res.reportCardId;
    const handoffCard = JSON.parse(readFileSync(join(stateDir, "workbench-report-queue", `${handoffCardId}.json`), "utf8"));
    assertPlainCard(handoffCard, "@我 接棒卡");
    assert.match(handoffCard.title, /轮到你接棒/);
    assert.match(handoffCard.summary, /自动刹停/);
    assert.equal(handoffCard.effect,"handoff");
    assert.match(handoffCard.nextStep, /点「我已完成接棒，确认」/);
    assert.equal(loadContext(stateDir, handoffCardId).humanHandoff.stepIndex, 2);

    // 刹停防绕过：未点继续前试图跳去第 3 步 -> 硬拦截；未看（seen=false）点继续 -> 硬拦截
    assert.equal(validateStepExecution({ stepMap: mapAtBrake, requestedStepIndex: 3 }).reasonType, "step-map-drift");
    assert.equal((await router.routeDecision({ cardId: handoffCardId, decision: "continue", seen: false, seq: 32 })).action, "blocked");
    assert.equal(step3Executed, false);

    // Jade 看过并点「继续」→ 推进步骤地图过第 2 步，并立刻唤醒执行第 3 步！
    const resumedStep3 = await router.routeDecision({
      cardId: handoffCardId,
      decision: "continue",
      seen: true,
      seq: 33,
      note: "我已经在后台核对并确认上线配置",
    });
    assert.equal(resumedStep3.action, "pipeline-launched");
    assert.equal(resumedStep3.handoffCompleted, true);
    assert.equal(resumedStep3.completedStep, 2);
    assert.equal(resumedStep3.nextStepIndex, 3);
    assert.equal(step3Executed, true, "点继续后必须真正唤醒并执行下一棒第 3 步");
    assert.equal(step3ReceivedHandoffNote, "我已经在后台核对并确认上线配置");
    const beforeFinal = loadStepMap(stateDir,"粉色别墅");
    assert.equal(beforeFinal.completedSteps.length,2,"最终成果也要经过单独核对");
    assert.ok(finalReportId);
    const last = await router.routeDecision({cardId:finalReportId,decision:"continue",seen:true,seq:34});
    assert.equal(last.action,"doorbell-only");
    const mapFinal = loadStepMap(stateDir, "粉色别墅");
    assert.equal(mapFinal.finished,true);
    assert.equal(mapFinal.completedSteps.length, 3, "全部 3 步均已完成留档");

    // 补充验证：直接命中 @我 步骤且下一棒为网页成员（无自动 next）时，刹停→点继续→敲门铃唤醒小叽交接下一棒
    lockStepMap({
      stateDir,
      project: "接棒门铃演练",
      mapVersion: "v1",
      steps: parseStepsMarkdown("1. 人工确认视觉样稿 @我\n2. 网页端整理方案 @Gemini"),
    });
    const directBrake = await baseLaunch({
      card: { id: "W-hh-direct", seen: true, decision: "continue" },
      context: { project: "接棒门铃演练", stepIndex: 1, totalSteps: 2, mapVersion: "v1" },
      event: { seq: 41 },
    });
    assert.equal(directBrake.handoffBraked, true);
    const wokenBell = await router.routeDecision({
      cardId: directBrake.handoffCardId,
      decision: "continue",
      seen: true,
      seq: 42,
      note: "样稿已定，请转下一棒",
    });
    assert.equal(wokenBell.action, "handoff-woken");
    const hhBell = JSON.parse(readFileSync(join(stateDir, "dispatch-doorbell.json"), "utf8"));
    assert.equal(hhBell.kind, "handoff-next-baton");
    assert.equal(hhBell.completedStep, 1);
    assert.equal(hhBell.nextStepIndex, 2);
    assert.equal(hhBell.nextOwner, "Gemini");
    console.log("E2E-4 passed: @我 handoff brake -> seen/skip guards -> continue -> next baton woken (CLI + doorbell)");
  }

  console.log("All 4 E2E drills passed with real git repos, real state files, and real CLI subcommands.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
