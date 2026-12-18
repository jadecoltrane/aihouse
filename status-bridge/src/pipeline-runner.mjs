// pipeline-runner.mjs — 多 AI 盲审+自动返修闭环（2026-12-16，Gemini 方案 B 第 1 步）
//
// Build（干净会话）→ Verify（确定性校验，截图只存本地内部路径）→
// Blind Review（不同模型家族零历史会话，强制 JSON issues）→ 有 P0/P1
// 自动返修，最多 maxIters 轮 → 报一张 waiting 工作台卡后停住。
//
// 三条护栏（Jade 拍板，硬性）：
// 1. 禁止自动硬回滚：绝不 git reset --hard / 改写 HEAD。指标恶化或轮次
//    用完 → 停机报卡，保留所有 commit 与现场，推荐版本写进卡里等 Jade 拍板。
// 2. 不越卡点：assertCardGate 前置门禁——卡未被 Jade 看过（seen!==true）
//    或未拍板 continue，硬拦截；返修只在同一张卡内部跑，出卡即停，
//    绝不自动串联下一张卡，不设超时自动继续。
// 3. 截图不发验收：截图只存 .aihouse/runs/<runId>/ 本地、只传盲审会话；
//    报卡 payload 显式 delete screenshot，验收卡只有文字结论+commitSha。
import { inspectAssetChanges } from "../../scripts/check-repo-assets.mjs";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import {
  plain, atomicJson, saveContext, loadContext, runId, assertContext, syncMain, translateDirection,
  prepareRun, captureInternal, memberCaller, command, repoRoot, appearancePolicy,
  validAppearanceSweep, DEFAULT_BLAST_RADIUS_MAX_FILES, DEFAULT_STEP_TIMEOUT_MS,
  DEFAULT_MILESTONE_INTERVAL, TIER_ORDER,
  resolveAutoMember, buildReviewHandoff, extractRelevantRules, sanitizeTradeoffs,
  sanitizeDeferredSiblings, checkBlastRadius, evaluateFastTrack, checkDocSync,
  writeHeartbeat, clearHeartbeat, determineReviewTier, determineRunMode,
  selectDomainHandbooks, stripStationmasterState, parseDecisionNotes,
  evaluateEvidenceIssues, fileAppeal, getAppeal, updateAppeal, loadStepMap, validateStepExecution,
  checkMilestoneGate, previewStep, isHumanOwner, ringDoorbell,
  buildDefaultPublishCmd, getPublishStatus, splitItemizedDecision,
} from "./pipeline-host.mjs";
import { memberEnv } from "./member-adapter.mjs";
import { join } from "node:path";

import { createSpatialHooks } from "./pipeline-spatial.mjs";

export function assertCardGate(card) {
  if (!card || typeof card !== "object") throw Error("pipeline: missing card context");
  if (card.seen !== true) throw Error("pipeline: card not seen by Jade yet; refusing to advance");
  if (!["continue","redirect"].includes(card.decision))
    throw Error("pipeline: card not approved (continue) by Jade; refusing to advance");
}

/**
 * 客观硬指标比较（彻底废除综合打分/扣分）：
 * 仅按确定性优先级比较：机器检查通过 > 确定性报错数更少 > 有证据 P0 更少 > 有证据 P1 更少 > 新回归更少。
 * P2/P3 不影响优劣与放行判定。
 */
export function isBetterRound(current, best) {
  if (!best) return true;
  if (Boolean(current.verifyPassed) !== Boolean(best.verifyPassed)) return Boolean(current.verifyPassed);
  if ((current.errorCount ?? 0) !== (best.errorCount ?? 0)) return (current.errorCount ?? 0) < (best.errorCount ?? 0);
  if ((current.p0 ?? 0) !== (best.p0 ?? 0)) return (current.p0 ?? 0) < (best.p0 ?? 0);
  if ((current.p1 ?? 0) !== (best.p1 ?? 0)) return (current.p1 ?? 0) < (best.p1 ?? 0);
  if ((current.newRegressions ?? 0) !== (best.newRegressions ?? 0)) return (current.newRegressions ?? 0) < (best.newRegressions ?? 0);
  return false;
}

/** 从自动检查日志里统计确定性报错条数（硬指标优先）。 */
export function countVerifyErrors(log) {
  if (typeof log !== "string" || !log.trim()) return 0;
  let count = 0;
  for (const line of log.split("\n")) {
    if (/(?:\berror\s+TS\d+\b|\bFAILED\b|\bAssertionError\b|\bSyntaxError\b|\bTypeError\b|\bReferenceError\b|\bOVERLAP:|^\s*Error:)/i.test(line)) {
      count++;
    }
  }
  return count;
}

function issueSignatures(issues) {
  if (!Array.isArray(issues)) return new Set();
  return new Set(
    issues
      .filter((i) => i.severity === "P0" || i.severity === "P1")
      .map((i) => `${i.file ?? ""}|${i.rubricId ?? ""}|${(i.fixInstruction ?? "").slice(0, 40)}`)
      .filter((s) => s !== "||"),
  );
}

/**
 * 纯客观硬指标退化判据（已废除综合打分/扣分）：
 * 1. 自动检查报错数增加；
 * 2. 评审有证据标出引入新回归（issue.regression === true）；
 * 3. 有证据的必须改问题（P0/P1）反而变多；
 * 4. 同类必须改问题回潮且未减少；
 * 5. 单轮改动行数暴增。
 * 所有返回文案均为人话，不含术语。
 */
export function detectRegression({ history, current, best, diffLimit = 500 }) {
  if (!best || current.iter <= 1) return { regressed: false, reason: null };
  if (current.errorCount > best.errorCount) {
    return {
      regressed: true,
      reason: `第 ${current.iter} 轮自动检查报错变多了（从 ${best.errorCount} 条涨到 ${current.errorCount} 条），我停下来保现场了，改动都留着没动，等你定留哪一版`,
    };
  }
  if (current.newRegressions > 0) {
    return {
      regressed: true,
      reason: `第 ${current.iter} 轮被评审举证标出引入了 ${current.newRegressions} 处新问题，我停下来保现场了，改动都留着没动，等你定留哪一版`,
    };
  }
  if ((current.p0 ?? 0) > (best.p0 ?? 0) || ((current.p0 ?? 0) === (best.p0 ?? 0) && (current.p1 ?? 0) > (best.p1 ?? 0))) {
    return {
      regressed: true,
      reason: `第 ${current.iter} 轮必须改的硬伤反而比前面更多了，我停下来保现场了，改动都留着没动，等你定留哪一版`,
    };
  }
  if (current.recurringIssues > 0 && ((current.p0 ?? 0) + (current.p1 ?? 0)) >= ((best.p0 ?? 0) + (best.p1 ?? 0))) {
    return {
      regressed: true,
      reason: `第 ${current.iter} 轮出现同类硬伤回潮，我停下来保现场了，改动都留着没动，等你定留哪一版`,
    };
  }
  if (
    Number.isFinite(current.diffLines) &&
    current.diffLines > diffLimit &&
    Number.isFinite(best.diffLines) &&
    best.diffLines > 0 &&
    current.diffLines >= best.diffLines * 3
  ) {
    return {
      regressed: true,
      reason: `第 ${current.iter} 轮改动行数突然暴增（${current.diffLines} 行），为了防改动失控我先停下来保现场，等你定留哪一版`,
    };
  }
  return { regressed: false, reason: null };
}

// 卡文案铁律（2026-12-16 Jade 定）：标题/说明/评审/下一步全用人话，
// 写清谁干了什么、检查结果怎样、你点什么会发生什么。禁止术语
// （pipeline/typecheck/import/commit/verify/P0/penalty/盲审/流水线…），
// 术语只留在代码和成员之间的技术文件里，不进给 Jade 看的卡。
export function formatMetricsReport(history, best) {
  const lines = history.map((h) => {
    const problems = [];
    if (h.p0) problems.push(`${h.p0} 个必须改的大问题`);
    if (h.p1) problems.push(`${h.p1} 个要改的问题`);
    if (h.p2) problems.push(`${h.p2} 个小毛病`);
    const extra = [];
    if (h.errorCount > 0) extra.push(`报错 ${h.errorCount} 条`);
    if (h.diffLines > 0) extra.push(`改动约 ${h.diffLines} 行`);
    return (
      `第 ${h.iter} 轮：${h.verifyPassed ? "自动检查通过了" : "自动检查没通过"}` +
      `${extra.length ? `（${extra.join("，")}）` : ""}，` +
      `评审${problems.length ? `挑出 ${problems.join("、")}` : "没挑出问题"}` +
      `${h.summary ? `。这一轮干的是：${plain(h.summary,"已按施工要求修改")}` : ""}`
    );
  });
  if (best && history.length > 1) {
    const tag = typeof best.commitSha === "string" && best.commitSha.length >= 7 ? `（版本 ${best.commitSha.slice(0, 7)}）` : "";
    lines.push(`几轮里最好的是第 ${best.iter} 轮${tag}。我没有自己退回旧版，留哪一版等你定。`);
  }
  return lines.join("\n");
}

const severityWords = { P0: "必须改", P1: "要改", P2: "小建议（不挡放行）", P3: "顺手记下（不挡放行）" };
const tierHumanLabel = { L0: "机器直通检查", L1: "内部复核", L2: "跨家复核" };

/** 里程碑汇报卡（每满 3–4 步强制停下汇报，未看未拍不继续） */
export function buildMilestoneReportPayload({
  actor = "chii",
  project = "粉色别墅",
  stepIndex,
  totalSteps,
  completedSummaries = [],
  upcomingSteps = [],
  latestSha,
  changedFiles = [],
}) {
  const doneList = completedSummaries.length
    ? completedSummaries.map((s, i) => `${i + 1}. ${plain(s, "已完成这一步")}`).join("\n")
    : "最近几步都已按锁定地图完成。";
  const nextList = upcomingSteps.length
    ? upcomingSteps.map((s, i) => `${i + 1}. ${plain(s, "按地图推进下一步")}`).join("\n")
    : "已走到本阶段末尾，等你确认收尾。";
  const payload = {
    actor,
    title: plain(`[${project}] 里程碑汇报：已走到第 ${stepIndex}/${totalSteps} 步`, `[${project}] 阶段里程碑汇报`, 120),
    summary:
      `当前进度：已经走完第 ${stepIndex} 步（共 ${totalSteps} 步），按规矩停下来向你汇报。\n` +
      `这几步做了啥：\n${doneList}\n` +
      `接下来打算做：\n${nextList}`,
    changedFiles,
    reviewBy: "chii",
    reviewText: "按里程碑规矩暂停汇报，等你看过拍板后再往下走。",
    nextStep: "点「继续」我就按锁定路线接着做下面几步；点「改方向」可以调整后续路线；点「先停」就停在这里。没看过没拍板绝不会自己往前跑。",
    commitSha: latestSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

/** 步骤加步/改道申请卡（开工锁死地图后，确需改道必须先申请等 Jade 拍板） */
export function buildStepChangeRequestPayload({
  actor = "chii",
  project = "粉色别墅",
  currentStep,
  totalSteps,
  proposedChange,
  reason,
  latestSha,
}) {
  const payload = {
    actor,
    title: plain(`[${project}] 申请调整路线（当前停在第 ${currentStep}/${totalSteps} 步）`, `[${project}] 申请调整步骤路线`, 120),
    summary:
      `现在停在锁定路线的第 ${currentStep} 步（共 ${totalSteps} 步），没有擅自改道。\n` +
      `想怎么调：${plain(proposedChange, "需要微调后续步骤顺序或增补步骤")}\n` +
      `为什么想调：${plain(reason, "现场发现原路线需要补充调整")}`,
    changedFiles: [],
    reviewBy: "chii",
    reviewText: "开工前路线已锁死，未经你拍板前绝不先斩后奏。",
    nextStep: "点「继续」同意按新路线更新并往下做；点「改方向」告诉我想怎么调；点「先停」保持现状不动。",
    commitSha: latestSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

/** @我 接棒卡：轮到 Jade 亲自操作或拍板时自动刹停，点继续才唤醒下一棒。 */
export function buildHumanHandoffPayload({
  actor = "chii",
  project = "粉色别墅",
  stepIndex,
  totalSteps,
  stepTitle,
  previousSummary = "",
  nextStepTitle = "",
  nextOwner = "",
  commitSha,
  changedFiles = [],
}) {
  const where = Number.isInteger(stepIndex) && Number.isInteger(totalSteps)
    ? `第 ${stepIndex}/${totalSteps} 步`
    : "这一步";
  const cleanTitle = plain(stepTitle, "等你亲自确认", 80);
  const parts = [];
  if (previousSummary) {
    parts.push(`上一步已经完成：${plain(previousSummary, "已完成前置工作", 300)}。`);
  }
  parts.push(`现在轮到你本人接棒：${where}「${cleanTitle}」。`);
  parts.push("团队已经自动刹停在原位，不会替你往下跑。");
  if (nextStepTitle) {
    const ownerLabel = nextOwner ? `${plain(nextOwner, "下一位成员", 30)} 负责：` : "";
    parts.push(`你处理完点「继续」后，将核对接棒进度和后续安排（${ownerLabel}${plain(nextStepTitle, "继续下一步", 80)}）。`);
  }
  const payload = {
    actor,
    title: plain(`[${project}] 轮到你接棒：${where}「${cleanTitle}」`, `[${project}] 轮到你接棒`, 120),
    summary: parts.join("\n"),
    changedFiles,
    reviewBy: "chii",
    reviewText: "这一步标了需要你本人处理或拍板，大家已经刹停在原位，等你发话再继续。",
    nextStep: "你处理完后点「继续」，后台会核对进度和后续安排；如果想改方案点「改方向」；想先歇会点「先停」。你不点，什么都不会自己动。",
    commitSha: commitSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

/** 强制暂停异常卡（超时、超步、返修超 3 轮、里程碑未汇报强行继续等） */
export function buildExceptionPausePayload({
  actor = "chii",
  project = "粉色别墅",
  reasonType,
  stepIndex,
  totalSteps,
  detail,
  changedFiles = [],
  commitSha,
}) {
  const where = Number.isInteger(stepIndex) && Number.isInteger(totalSteps)
    ? `第 ${stepIndex}/${totalSteps} 步`
    : "当前这一步";
  const reasonTitles = {
    "step-timeout": `[${project}] 异常暂停：${where}超时，已保现场`,
    "step-overflow": `[${project}] 异常暂停：超出锁定步数，已拦下`,
    "step-map-drift": `[${project}] 异常暂停：发现偏离锁定路线，已停在原步`,
    "repair-limit": `[${project}] 异常暂停：连改三轮仍有硬伤，已保现场`,
    "milestone-unreported": `[${project}] 异常暂停：到了里程碑还没汇报拍板，已拦下`,
    "appeal-pending": `[${project}] 暂停等待裁决：成员对评审结论提出申诉`,
  };
  const payload = {
    actor,
    title: plain(reasonTitles[reasonType] ?? `[${project}] 异常暂停：${where}已停下保现场`, `[${project}] 异常暂停，已保现场`, 120),
    summary:
      `卡在哪里：${where}。\n` +
      `发生了什么：${plain(detail, "触发了保护规则，已自动暂停")}\n` +
      `现场状态：所有改动都原封不动留在本机，没有删文件，也没有自动退回旧版，绝不会自己硬往下跑。`,
    changedFiles,
    reviewBy: "chii",
    reviewText: "已按保护规矩强制暂停，等你看过现场再定下一步。",
    nextStep: "请你选一个：点「改方向」写明怎么处理或改道；点「先停」就彻底停在这里；核对妥当后再点「继续」。",
    commitSha: commitSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

// 报卡 payload：护栏 3 在这里写死——screenshot 永远不进卡。
export function buildReportPayload({
  actor, title, history, best, latestSha, reviewer, issues, advisoryIssues = [],
  downgradedNoEvidenceCount = 0, reviewTier = "L2", stopReason, changedFiles = [],
  visualUnverified = false, reviewSkipped = false, appealPending = null,
}) {
  const tierNote = tierHumanLabel[reviewTier] ? `本次按规则走的是：${tierHumanLabel[reviewTier]}。` : "";
  const advisoryNote = advisoryIssues.length
    ? `\n另顺手记下 ${advisoryIssues.length} 条不影响放行的小建议（不挡这一版继续${downgradedNoEvidenceCount ? `，其中 ${downgradedNoEvidenceCount} 条因缺少明确依据已自动归为小建议` : ""}）。`
    : "";
  const appealNote = appealPending
    ? `\n施工成员对评审意见提出了反证申诉，当前已暂停并保留现场，等待小叽裁决后再处理。`
    : "";
  const blocking = (issues ?? []).filter((i) => i.severity === "P0" || i.severity === "P1");
  const payload = {
    actor,
    title: plain(title,"这一轮干完了，等你看",120),
    summary: (tierNote + "\n" + formatMetricsReport(history, best) + advisoryNote + appealNote).trim().slice(0,2000),
    changedFiles,
    reviewBy: reviewer,
    reviewText:
      (stopReason ? `为什么停在这里：${stopReason}\n` : "") +
      (blocking.length
        ? blocking
            .map((i) => `· ${severityWords[i.severity] ?? "要改"}：${plain(i.fixInstruction,"有一处需要再核对，具体细节已留给施工成员")}`)
            .join("\n").slice(0,3500)
        : reviewSkipped
          ? (reviewTier === "L0" ? "本次属于非敏感小改动，自动检查通过直接放行。" : "这一轮没有送去看画面。")
          : "按举证规则核对完毕，没有需要拦下的硬伤，直接放行。") +
      (visualUnverified ? "\n缺少俯视、平视或改动前的对照图，画面还没看全。" : ""),
    nextStep:
      "你看完这张卡再点：点「继续」，我就按上面写的接着往下干；" +
      "点「改方向」，写一句你想改成什么样，我照新方向重来；" +
      "点「先停」，这件事就停在这里。你不点，什么都不会自己动。",
    commitSha: latestSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

/**
 * 跑一轮闭环。builder/reviewer/verify/reportCard 全部注入，便于测试用假实现，
 * 真实接线在文件底部 CLI（member-adapter 干净会话）。
 * builder({iter, issues}) -> {commitSha, summary, changedFiles?}
 * verify({iter, commitSha}) -> {passed, log, screenshotPath?}（截图只在本地）
 * reviewer({iter, commitSha, verifyLog, screenshotPath, spec, rubric}) -> {issues:[{severity,file,rubricId,fixInstruction}]}
 * reportCard(payload) -> 任意（报 waiting 卡）
 */
export async function runPipeline({
  card,
  actor = "pipeline",
  title,
  spec = "",
  rubric = "",
  relevantRules = [],
  reviewTier = "L2",
  stateDir = null,
  isSensitive = false,
  appealMeta = null,
  onAppeal = null,
  builder,
  reviewer,
  verify,
  reportCard,
  maxIters = 3,
  diffLimit = 500,
}) {
  assertCardGate(card);
  if (typeof builder !== "function" || typeof verify !== "function")
    throw Error("pipeline: builder and verify are required");
  if (reviewTier !== "L0" && typeof reviewer !== "function")
    throw Error("pipeline: reviewer is required for L1/L2");
  if (!Number.isInteger(maxIters) || maxIters < 1 || maxIters > 3) throw Error("invalid maxIters");
  const history = [];
  const seenIssueSigs = new Set();
  let best = null;
  let issues = [];
  let advisoryIssues = [];
  let downgradedNoEvidenceCount = 0;
  let appealPending = null;
  let latestSha = null;
  let changedFiles = [];
  let stopReason = null;
  let verifyLog = "";
  let visualUnverified = false;
  let reviewSkipped = false;

  for (let iter = 1; iter <= maxIters; iter++) {
    const built = await builder({ iter, issues, spec, rubric, verifyLog });
    latestSha = built?.commitSha ?? latestSha;
    const iterChangedFiles = Array.isArray(built?.changedFiles)
      ? built.changedFiles.filter((f) => typeof f === "string" && !f.startsWith(".aihouse/runs/"))
      : [];
    if (iterChangedFiles.length) changedFiles = [...new Set([...changedFiles, ...iterChangedFiles])].slice(0, 60);
    const tradeoffs = sanitizeTradeoffs(built?.tradeoffs);
    const handoff = buildReviewHandoff({
      spec,
      changedFiles: iterChangedFiles.length ? iterChangedFiles : changedFiles,
      tradeoffs,
      relevantRules,
    });
    const checked = built?.setupBlocked
      ? { passed: false, blocked: true, log: built.setupBlocked }
      : await verify({ iter, commitSha: latestSha, changedFiles: iterChangedFiles.length ? iterChangedFiles : changedFiles });
    verifyLog = checked?.log ?? "";

    // 审级 L0：机器检查即可，通过直接放行；未通过则不跳过问题。
    const skipAiReview = checked?.blocked === true || (reviewTier === "L0" && checked?.passed === true && !checked?.visualUnverified);
    // 护栏 3：screenshotPath 只进盲审入参，绝不进报卡 payload。
    const reviewed = checked?.blocked ? { issues: [{ severity: "P1", machineVerified: true, evidence: checked.log || "自动检查未通过", fixInstruction:
      built?.setupBlocked ? "先恢复生成房间清单所需的环境。"
      : checked.assetBlocked ? "发现不能进仓库的素材或内部截图，这一版没有上传。"
      : checked.blastRadiusBlocked ? `这一轮连带改动超出上限（${checked.log || "请缩小改动范围，跨模块同类问题只记待办"}）。`
      : checked.fastTrackBlocked ? `这次改动超出日常直通范围，已自动升级为大项目模式（${checked.log || "文件数或架构变更超限"}）。`
      : checked.tierUpgradedBlocked ? `实际改动触及敏感范围，审级已自动升为 L2，需换跨家族成员复核后再放行。`
      : checked.visualUnverified ? "没拿到要对照的画面，先恢复截图再评审。"
      : "自动检查挡住了这版，先修好它标出的空间问题。" }] }
      : skipAiReview
        ? { issues: [] }
        : await reviewer({
          iter,
          commitSha: latestSha,
          verifyLog: checked?.log ?? "",
          screenshotPath: checked?.screenshotPath ?? null,
          spec,
          rubric,
          handoff,
          reviewTier,
        });
    visualUnverified = checked?.visualUnverified === true || reviewed?.visualUnverified === true;
    reviewSkipped = skipAiReview;

    // 举证制 + 分级处置：无证据的 P0/P1 自动降为 P2 放行；P2/P3 只记录不阻塞。
    const evaluated = evaluateEvidenceIssues(reviewed?.issues);
    issues = evaluated.blockingIssues;
    advisoryIssues = evaluated.advisoryIssues;
    downgradedNoEvidenceCount = evaluated.downgradedNoEvidence.length;

    const p0 = evaluated.blockingIssues.filter((i) => i.severity === "P0").length;
    const p1 = evaluated.blockingIssues.filter((i) => i.severity === "P1").length;
    const p2 = evaluated.advisoryIssues.filter((i) => i.severity === "P2").length;
    const p3 = evaluated.advisoryIssues.filter((i) => i.severity === "P3").length;
    const newRegressions = evaluated.blockingIssues.filter((i) => i.regression === true).length;
    const currentSigs = issueSignatures(evaluated.blockingIssues);
    const recurringIssues = iter > 1 ? [...currentSigs].filter((s) => seenIssueSigs.has(s)).length : 0;
    for (const s of currentSigs) seenIssueSigs.add(s);
    const errorCount = Number.isInteger(checked?.errorCount) ? checked.errorCount : countVerifyErrors(verifyLog);
    const diffLines = Number.isFinite(built?.diffLines) ? built.diffLines : 0;
    const verifyPassed = checked?.passed === true && !visualUnverified;
    const entry = {
      iter,
      phase: checked?.blocked ? "verify" : (reviewTier === "L0" ? "verify-l0" : "review"),
      reviewTier,
      commitSha: latestSha,
      verifyPassed,
      p0, p1, p2, p3,
      downgradedNoEvidence: downgradedNoEvidenceCount,
      errorCount,
      diffLines,
      newRegressions,
      recurringIssues,
      summary: plain(built?.summary, "已按施工要求修改"),
    };
    history.push(entry);

    // 干活 AI 申诉通道：对 P0/P1 判定提交反证/取舍理由，申诉期间不自动返修、也不自动放行，停下等小叽裁决。
    if ((p0 > 0 || p1 > 0) && !checked?.blocked && typeof onAppeal === "function") {
      const appealReq = await onAppeal({ iter, blockingIssues: evaluated.blockingIssues, commitSha: latestSha, isSensitive });
      if (appealReq && typeof appealReq.counterEvidence === "string" && appealReq.counterEvidence.trim()) {
        appealPending = stateDir
          ? fileAppeal({
            stateDir,
            cardId: card.id,
            iter,
            actor,
            severity: evaluated.blockingIssues[0]?.severity ?? "P1",
            issueSummary: evaluated.blockingIssues.map((i) => i.fixInstruction).join("；"),
            counterEvidence: appealReq.counterEvidence,
            rationale: appealReq.rationale ?? "",
            sensitive: isSensitive || reviewTier === "L2",
            commitSha: latestSha,
            baseSha: appealMeta?.baseSha ?? null,
            changedFiles,
            project: appealMeta?.project ?? null,
            stepIndex: appealMeta?.stepIndex ?? null,
            totalSteps: appealMeta?.totalSteps ?? null,
            reviewTier,
            runMode: appealMeta?.runMode ?? null,
            blockingIssues: evaluated.blockingIssues,
          })
          : { status: "pending", counterEvidence: appealReq.counterEvidence, rationale: appealReq.rationale ?? "" };
        stopReason = "施工成员对评审意见提出了反证申诉，已暂停自动修改并保留现场，等待小叽裁决后再处理";
        break;
      }
    }

    const regressionCheck = detectRegression({ history, current: entry, best, diffLimit });
    if (!best || (!regressionCheck.regressed && isBetterRound(entry, best))) {
      best = entry;
    } else if (regressionCheck.regressed) {
      // 护栏 1：纯硬指标恶化，只停下保现场并报卡，绝不硬回滚。
      stopReason = regressionCheck.reason;
      break;
    }
    if (checked?.assetBlocked) {
      stopReason="发现不该进仓库的文件，改动保留在本机，等你决定怎么处理。";
      break;
    }
    if (checked?.fastTrackBlocked) {
      stopReason="这次改动触及大项目门槛，已自动从日常直通升级为大项目模式，改动保留在本机，等你看过拍板后再继续。";
      break;
    }
    if (checked?.tierUpgradedBlocked) {
      stopReason="实际改动触及敏感范围，审级已自动升高，改动保留在本机，需安排跨家复核后再放行。";
      break;
    }
    if (built?.setupBlocked) {
      stopReason = "开始前没能生成房间清单，这一轮没有改动。";
      break;
    }
    if (visualUnverified && !checked?.blocked) {stopReason="缺少必要画面，不能算检查通过，先等你安排。";break;}
    // 无罪推定 PASS：机器检查通过且无有证据的 P0/P1，P2/P3 直接放行。
    if (verifyPassed && p0 === 0 && p1 === 0) break;
    if (iter === maxIters) stopReason = `来回改了 ${maxIters} 轮，还是有硬伤没改干净，我停下来保现场等你定怎么办`;
  }

  const payload = buildReportPayload({
    actor,
    title: title ?? "这一轮干完了，等你看",
    history,
    best,
    latestSha,
    reviewer: reviewTier === "L0" ? "机器直通" : (reviewer?.member ?? "blind-review"),
    issues,
    advisoryIssues,
    downgradedNoEvidenceCount,
    reviewTier,
    stopReason,
    changedFiles,
    visualUnverified,
    reviewSkipped,
    appealPending,
  });
  // 护栏 2：出卡即停。只报这一张 waiting 卡，不串联下一张、不自动继续。
  if (typeof reportCard === "function") await reportCard(payload);
  return { history, best, latestSha, stopReason, payload, advisoryIssues, downgradedNoEvidenceCount, appealPending };
}

// Stable receipt ID: the space imports this exact card once; the next context is
// registered BEFORE publishing the waiting card. No screenshot field ever crosses.
export function createQueuedReporter({stateDir,card,event,context}) {
  const id="W-"+runId(card.id,event.seq);
  return async (payload, meta = {})=>{
    const dir=join(stateDir,"workbench-report-queue");
    mkdirSync(dir,{recursive:true,mode:0o700});
    const report={id,actor:payload.actor,title:plain(payload.title,"这一轮先停在这里",120),
      summary:plain(payload.summary,"这一步已经停下，具体改动请看仓库里的版本。",2000),
      reviewBy:payload.reviewBy,reviewText:plain(payload.reviewText,"这次检查没有完整结束，请先核对现有成果。",4000),
      nextStep:plain(payload.nextStep,"看完再决定接下来怎么做。",500),
      changedFiles:(payload.changedFiles??[]).filter(f=>typeof f==="string"&&!f.includes(".aihouse/runs")).slice(0,60),
      commitSha:payload.commitSha??undefined};
    // Redirect always revises this job; continue only runs a separately specified
    // next construction order. No implicit rerun or automatic next job.
    if(!context.next && !meta.humanHandoff && !meta.keepNextStep)report.nextStep="看完再点：继续只把决定交给成员安排下一步；改方向会按你写的新要求重新做；先停就不再动。你不点就一直停在这里。";
    const next = meta.next !== undefined ? meta.next : (context.next ?? null);
    const pending = meta.pendingStep;
    const handoff = meta.humanHandoff;
    const name = pending?.project ?? handoff?.project ?? context.project;
    const map = name ? loadStepMap(stateDir,name) : null;
    const index = pending?.completedStep ?? handoff?.stepIndex ?? context.stepIndex;
    const step = map?.steps?.[index-1];
    const version = pending?.version ?? handoff?.version ?? context.mapVersion;
    // Never attach a result to a subsequently replaced step map.
    if (name && plain(name,"",60) === name && !name.includes("]") && !report.title.startsWith("["+name+"]"))
      report.title = ("["+name+"] "+report.title.replace(/^\[[^\]]+\]\s*/,"")).slice(0,120);
    if (step && report.title.startsWith("["+name+"]") && map.mapVersion === version &&
        (!pending || pending.hash === map.stepMapHash) && (!context.stepId || context.stepId === step.id)) {
      Object.assign(report,{stepId:step.id,stepNumber:index,stepVersion:version});
      const planned = map.steps[index];
      const nextLabel = planned && plain(planned.title,"",120);
      if (handoff) {
        report.effect = "handoff";
        report.nextStep = "请先亲自完成第 "+handoff.stepIndex+" 步。点「我已完成接棒，确认」后，后台会核对进度。";
      } else if (pending?.milestoneApproved) {
        report.effect = "milestone";
        report.nextStep = "确认本阶段成果后记录进度，后续安排以仓库回执为准。";
      } else if (pending && next && planned && nextLabel && next.stepIndex === planned.index &&
                 (!next.stepId || next.stepId === planned.id) && (!next.mapVersion || next.mapVersion === version) &&
                 (!next.project || next.project === name)) {
        report.effect = "advance";
        report.nextStep = "同意后，后台核对本步并尝试开始第 "+planned.index+" 步「"+nextLabel+"」。";
      } else if (pending && !next) {
        report.effect = "record";
        report.nextStep = "同意后登记本步完成。"+(nextLabel ? "计划下一步是「"+nextLabel+"」，等待另行安排。" : "后续安排以仓库回执为准。");
      }
    }
    saveContext(stateDir,id,{
      ...context,
      checkpoint:true,
      pendingStep:meta.pendingStep ?? null,
      humanHandoff:meta.humanHandoff ?? null,
      next:meta.next !== undefined ? meta.next : (context.next??null),
      ...(meta.bestSha?{bestSha:meta.bestSha}:{}),
      ...(Array.isArray(meta.iterHistory)?{iterHistory:meta.iterHistory}:{}),
      ...(meta.appealId?{appealId:meta.appealId,pausedForAppeal:true}:{}),
      ...(meta.appealCommitSha?{appealCommitSha:meta.appealCommitSha}:{}),
      ...(meta.appealBaseSha?{appealBaseSha:meta.appealBaseSha}:{}),
      ...(meta.commitSha?{commitSha:meta.commitSha}:{}),
    });
    atomicJson(join(dir,id+".json"),report);
    return id;
  };
}

function parseDiffLines(numstatLog) {
  if (typeof numstatLog !== "string" || !numstatLog.trim()) return 0;
  let total = 0;
  for (const line of numstatLog.trim().split("\n")) {
    const [added, deleted] = line.split("\t");
    const a = Number(added), d = Number(deleted);
    if (Number.isFinite(a)) total += a;
    if (Number.isFinite(d)) total += d;
  }
  return total;
}

function readSpaceSlug(cwd, fallback = "ai-xiao-tuan-dui") {
  try {
    const p = join(cwd, "space.json");
    if (existsSync(p)) {
      const parsed = JSON.parse(readFileSync(p, "utf8"));
      if (typeof parsed?.slug === "string" && parsed.slug.trim()) return parsed.slug.trim();
    }
  } catch { /* fallback */ }
  return fallback;
}

export function createPipelineLauncher({stateDir,log,cwd=repoRoot,call=memberCaller,run=command,onAppeal=null}) {
  return async ({card,context,event})=>{
    assertCardGate(card);
    const id=runId(card.id,event.seq);
    const startedAt=Date.now();
    let current=context, latestSha, changedFiles=[];
    const stepTimeoutMs=Number.isFinite(context?.stepTimeoutMs)?context.stepTimeoutMs:(Number(process.env.AIHOUSE_STEP_TIMEOUT_MS)||DEFAULT_STEP_TIMEOUT_MS);
    const reporter=(payload,meta)=>createQueuedReporter({stateDir,card,event,context:current})(payload,meta);
    try {
      const projectName = current?.project || (typeof current?.title === "string" && current.title.match(/^\[([^\]]+)\]/)?.[1]?.trim()) || "粉色别墅";
      const stepMap = loadStepMap(stateDir, projectName) ?? current?.stepMap;
      const stepIndex = current?.stepIndex ?? stepMap?.currentStep ?? undefined;
      const totalSteps = current?.totalSteps ?? stepMap?.totalSteps ?? undefined;

      // @我 接棒刹停门禁：命中由 Jade 本人负责的步骤时，绝不拉起 AI 施工，直接刹停发接棒卡。
      if (stepMap && Number.isInteger(stepIndex)) {
        const stepCheckEarly = validateStepExecution({
          stepMap,
          requestedStepIndex: stepIndex,
          requestedStepId: current?.stepId,
          requestedSteps: current?.requestedSteps,
          mapVersion: current?.mapVersion,
        });
        if (!stepCheckEarly.ok) {
          throw Object.assign(Error(stepCheckEarly.reason), {
            stuckAlert: true,
            reasonType: stepCheckEarly.reasonType,
            plainReason: stepCheckEarly.reason,
          });
        }
        const activeStep = stepMap.steps[stepIndex - 1];
        if (activeStep && isHumanOwner(activeStep.owner)) {
          const nextStep = stepMap.steps[stepIndex] ?? null;
          const handoffMeta = {
            project: projectName,
            version: stepMap.mapVersion, hash: stepMap.stepMapHash, updatedAt: stepMap.updatedAt,
            stepIndex: activeStep.index,
            stepId: activeStep.id,
            title: activeStep.title,
            owner: activeStep.owner || "我",
            nextStepIndex: nextStep?.index ?? null,
            nextStepTitle: nextStep?.title ?? null,
            nextOwner: nextStep?.owner ?? "",
          };
          const handoffPayload = buildHumanHandoffPayload({
            actor: "chii",
            project: projectName,
            stepIndex: activeStep.index,
            totalSteps: stepMap.totalSteps,
            stepTitle: activeStep.title,
            previousSummary: current?.previousSummary ?? "",
            nextStepTitle: nextStep?.title ?? "",
            nextOwner: nextStep?.owner ?? "",
            commitSha: current?.commitSha ?? undefined,
          });
          const handoffCardId = await reporter(handoffPayload, {
            humanHandoff: handoffMeta,
            next: current?.afterHandoffNext ?? current?.next ?? null,
            keepNextStep: true,
          });
          log?.info?.("[pipeline] human handoff braked", handoffCardId, `step ${activeStep.index}/${stepMap.totalSteps}`);
          return {
            handoffBraked: true,
            handoffCardId,
            stepIndex: activeStep.index,
            nextStepIndex: nextStep?.index ?? null,
            payload: handoffPayload,
          };
        }
      }

      assertContext(context);
      const modeDecision = determineRunMode({
        runMode: current.runMode ?? null,
        mode: current.mode ?? "formal",
        lockedRunMode: current.lockedRunMode ?? null,
        plannedFiles: current.plannedFiles,
        spec: current.spec,
        visual: current.visual === true,
        isNewProject: current.isNewProject === true,
        totalSteps: totalSteps ?? 1,
        hasStepMap: Boolean(stepMap),
        downgradeApprovedBy: current.downgradeApprovedBy ?? null,
        sensitivePolicy: current.sensitivePolicy,
      });
      if (modeDecision.downgradeBlocked) {
        throw Object.assign(Error(modeDecision.downgradeReason), {
          stuckAlert: true,
          reasonType: "step-map-drift",
          plainReason: modeDecision.downgradeReason,
        });
      }
      const lockedRunMode = modeDecision.runMode;
      const tierDecision = determineReviewTier({
        mode: lockedRunMode === "daily-direct" ? "fast-track" : (current.mode ?? "formal"),
        plannedFiles: current.plannedFiles,
        spec: current.spec,
        visual: current.visual === true,
        requestedTier: current.reviewTier ?? null,
        lockedTier: current.lockedReviewTier ?? null,
        downgradeApprovedBy: current.downgradeApprovedBy ?? null,
        sensitivePolicy: current.sensitivePolicy,
      });
      if (tierDecision.downgradeBlocked) {
        throw Object.assign(Error(tierDecision.downgradeReason), {
          stuckAlert: true,
          reasonType: "step-map-drift",
          plainReason: tierDecision.downgradeReason,
        });
      }
      const lockedReviewTier = tierDecision.tier;
      const mountedHandbooks = selectDomainHandbooks({
        spec: current.spec,
        plannedFiles: current.plannedFiles,
        visual: current.visual === true,
        domain: current.domain ?? null,
      });

      const isRealCli = call === memberCaller;
      const builderRes = resolveAutoMember({ member: current.builder, otherMember: lockedReviewTier === "L2" ? current.reviewer : null, requireConfiguredCli: isRealCli });
      if (!builderRes.ok) throw Object.assign(Error(builderRes.message), { stuckAlert: true, plainReason: builderRes.message });
      let reviewerResolved = current.reviewer ?? current.builder;
      const degradedNotes = [];
      if (builderRes.degradedFrom) degradedNotes.push(`原定由 ${builderRes.degradedFrom} 施工，已自动改由命令行成员 ${builderRes.resolved} 顶上`);
      if (lockedReviewTier !== "L0") {
        const reviewerRes = resolveAutoMember({
          member: current.reviewer ?? builderRes.resolved,
          otherMember: lockedReviewTier === "L2" ? builderRes.resolved : null,
          requireConfiguredCli: isRealCli,
        });
        if (!reviewerRes.ok) throw Object.assign(Error(reviewerRes.message), { stuckAlert: true, plainReason: reviewerRes.message });
        if (reviewerRes.degradedFrom) degradedNotes.push(`原定由 ${reviewerRes.degradedFrom} 评审，已自动改由命令行成员 ${reviewerRes.resolved} 顶上`);
        reviewerResolved = reviewerRes.resolved;
      }
      current = {
        ...current,
        project: projectName,
        ...(stepMap ? {mapVersion:stepMap.mapVersion,stepId:stepMap.steps?.[stepIndex-1]?.id} : {}),
        builder: builderRes.resolved,
        reviewer: reviewerResolved,
        runMode: lockedRunMode,
        lockedRunMode,
        reviewTier: lockedReviewTier,
        lockedReviewTier,
        mountedHandbooks: mountedHandbooks.map((h) => ({ id: h.id, title: h.title, docs: h.docs })),
        ...(Number.isInteger(stepIndex) ? { stepIndex } : {}),
        ...(Number.isInteger(totalSteps) ? { totalSteps } : {}),
      };

      const milestoneRemaining = stepMap
        ? Math.max(0, (stepMap.milestoneInterval ?? DEFAULT_MILESTONE_INTERVAL) - (stepMap.completedSinceMilestone ?? 0))
        : null;
      const milestoneHint = stepMap
        ? (stepMap.milestonePendingApproval
          ? "已到里程碑，等待汇报拍板"
          : milestoneRemaining === 1
            ? "这一步做完就到里程碑汇报"
            : `距里程碑汇报还差 ${milestoneRemaining} 步`)
        : undefined;

      const emitHeartbeat = (member, stage, iter, alertText) => writeHeartbeat(stateDir, {
        run: id,
        stepId: stepMap?.steps?.[stepIndex - 1]?.id,
        version: stepMap?.mapVersion,
        project: projectName,
        member,
        stage,
        iter,
        maxIters: current.maxIters ?? 3,
        stepIndex,
        totalSteps,
        reviewTier: lockedReviewTier,
        runMode: lockedRunMode,
        ...(milestoneHint ? { milestoneHint } : {}),
        ...(alertText ? { alertText } : {}),
        title: current.title ?? "仓库任务",
        startedAt,
        timeoutMs: stepTimeoutMs,
      });
      emitHeartbeat(current.builder, "准备开工", 1);
      const baseSha=await syncMain(cwd,run);
      latestSha=baseSha;
      const parsedDecision = parseDecisionNotes(event?.note);
      let itemizedSplit = current.itemizedSplit ?? null;
      if (parsedDecision.kind === "rollback-request") {
        // 退回旧版永远由小叽安全处理，绝不自动覆盖或改写工作区。
        ringDoorbell(stateDir, {
          kind: "rollback-request",
          cardId: card.id,
          seq: event.seq,
          project: projectName,
          rollbackTarget: parsedDecision.rollbackTarget,
          rollbackReason: parsedDecision.rollbackReason,
        });
        return { rollbackRequested: true, rollbackTarget: parsedDecision.rollbackTarget, rollbackReason: parsedDecision.rollbackReason, latestSha };
      } else if (parsedDecision.kind === "itemized" && parsedDecision.heldItems.length > 0 && !itemizedSplit) {
        // 逐条暂缓自动拆分支：暂缓条目进独立分支与待办，放行条目继续推进，绝不整筐打回、不硬回滚。
        itemizedSplit = await splitItemizedDecision({
          stateDir,
          cwd,
          cardId: card.id,
          seq: event.seq,
          project: projectName,
          commitSha: baseSha,
          parsedDecision,
          run,
        });
        if (parsedDecision.approvedItems.length === 0) {
          const allHeldPayload = {
            actor: "chii",
            title: plain(`[${projectName}] 已将暂缓的 ${itemizedSplit.created.length} 项拆进独立待办`, `[${projectName}] 暂缓条目已独立留档`, 120),
            summary: `你把这批的 ${itemizedSplit.created.length} 项都点了暂缓，已逐条拆出独立分支并记进待办清单，现场原封不动保留，没有自动退回旧版。`,
            changedFiles: [],
            reviewBy: "chii",
            reviewText: "所有暂缓条目已按你的说明留档，等你决定先处理哪一条。",
            nextStep: "想先调哪一条可以直接在工作台或找小叽安排；你不点，什么都不会自己动。",
            commitSha: baseSha,
          };
          const splitCardId = await reporter(allHeldPayload, { keepNextStep: true, next: null });
          return { itemizedSplit, allHeld: true, splitCardId, latestSha };
        }
        const approvedLines = parsedDecision.approvedItems.map((a, i) => `${i + 1}. ${a.item}${a.note ? `（Jade 说明：${a.note}）` : ""}`);
        const heldLines = itemizedSplit.created.map((h, i) => `${i + 1}. ${h.item}${h.note ? `（暂缓说明：${h.note}）` : ""} -> 已单独拆至独立分支 ${h.branch ?? h.plannedBranch}`);
        current = {
          ...current,
          itemizedSplit,
          spec: `${current.spec}\n\n[逐条放行范围 - 本轮继续推进]\n${approvedLines.join("\n")}\n\n[已自动拆分支的暂缓条目 - 本轮不得回滚或越界修改]\n${heldLines.join("\n")}`,
        };
      } else if (card.decision === "redirect" && parsedDecision.kind === "plain") {
        current=await translateDirection({context:{...current,decisionNotes:parsedDecision},note:event.note,id,cwd,call});
      }
      if (itemizedSplit && current.itemizedSplit && !current.spec.includes("[逐条放行范围")) {
        const approvedLines = (itemizedSplit.approvedItems ?? []).map((a, i) => `${i + 1}. ${a.item}${a.note ? `（Jade 说明：${a.note}）` : ""}`);
        const heldLines = (itemizedSplit.created ?? []).map((h, i) => `${i + 1}. ${h.item}${h.note ? `（暂缓说明：${h.note}）` : ""} -> 已拆至独立分支 ${h.branch ?? h.plannedBranch}`);
        current = {
          ...current,
          spec: `${current.spec}\n\n[逐条放行范围 - 继续推进]\n${approvedLines.join("\n")}\n\n[已自动拆分支的暂缓条目 - 本轮不触碰]\n${heldLines.join("\n")}`,
        };
      }
      const {dir,rubric}=prepareRun({cwd,id,context:current,card,baseSha});
      const relevantRules=extractRelevantRules({cwd,rubric});
      const appearance=current.visual===true?appearancePolicy(current):null;
      const spatial=createSpatialHooks(appearance?{...current,spatial:true}:current,(argv,root,timeout)=>run(argv,{cwd:root,timeout}),cwd);
      if(current.visual===true&&!current.screenshotCmd){
        // Keep the evidence local; browser CLI renders the same authored Three.js scene.
        current={...current,screenshotCmd:[process.env.AIHOUSE_BUN??"bun","scripts/render-spatial-review.mjs",
          "--output","{output}","--angle","{angle}","--phase","{phase}","--zone","{zone}"]};
      }
      const multiAngle=current.visual===true&&current.screenshotCmd?.some(x=>x.includes("{angle}"));
      if(appearance&&(!multiAngle||!current.screenshotCmd.some(x=>x.includes("{zone}"))))
        throw Error("Appearance review requires overhead/eye-level and a selectable zone");
      const zone=appearance?(spatial.zones[0]??""):(spatial.zones.length===1?spatial.zones[0]:"");
      // The coast panorama keeps the exterior upright and includes the garden;
      // the unscoped cutaway is the overview for interior material families.
      const wholeZone=spatial.zones.some(z=>z==="coast"||z==="courtyard"||z.startsWith("facade_"))?"coast":"";
      const nightRequired=multiAngle&&(current.spatialLighting===true||
        (current.spatialLighting!==false&&/夜|照明|灯光|灯具|\b(?:lighting|night)\b/i.test(current.spec)));
      if(nightRequired&&!current.screenshotCmd.some(x=>x.includes("{phase}")))throw Error("Lighting review capture must support {phase}");
      const viewPlan=[["overhead","overhead","day",appearance?wholeZone:zone],
        ...(nightRequired?[["nightOverhead","overhead","night",appearance?wholeZone:zone]]:[]),
        ["eyeLevel","eyeLevel","day",zone],...(nightRequired?[["nightEyeLevel","eyeLevel","night",zone]]:[])];
      const beforeKey=(key)=>"before"+key[0].toUpperCase()+key.slice(1);
      const buildCall=call(current.builder,cwd,{timeoutMs:stepTimeoutMs});
      const reviewCall=lockedReviewTier==="L0"?null:call(current.reviewer,cwd,{timeoutMs:stepTimeoutMs});
      const maxChangedFiles=current.maxChangedFiles??DEFAULT_BLAST_RADIUS_MAX_FILES;
      const deferredSiblings=[];
      let latestSweep;
      let prevRoundSha=baseSha;
      const builder=async ({iter,issues,spec,rubric,verifyLog})=>{
        emitHeartbeat(current.builder, "正在修改", iter);
        const spatialContext=await spatial.beforeBuilder();
        if(spatialContext?.failed)return {setupBlocked:spatialContext.log,commitSha:latestSha};
        const built=await buildCall(stripStationmasterState({kind:"pipeline-build",iter,spec,rubric,fixIssues:issues,rulesPath:join(dir,"RULES.md"),constructionPath:join(dir,"construction.json"),mountedHandbooks:current.mountedHandbooks,runMode:lockedRunMode,maxChangedFiles,...(current.allowedDirs?{allowedDirs:current.allowedDirs}:{}),...(verifyLog?{previousVerifyLog:verifyLog.slice(-8000)}:{}),...(spatialContext?{spatialContext}:{}),...(appearance?{appearancePolicy:appearance}:{}),
          instruction:`干净会话，只做施工单范围，单轮连带改动不超过 ${maxChangedFiles} 个文件；跨模块同类隐患只记入 deferredSiblings 数组，不在本轮动刀。只读核心宪法与本步挂载的领域手册（mountedHandbooks）。只提交到本机当前分支，由工作台在检查通过后推送；施工成员不得自行推送。禁止硬回滚、强推、改写历史和提交 .aihouse/runs、内部日志及模型源文件。改方向时将 RUBRIC.json 新增审美标准一并提交。按施工单返回 JSON {commitSha,summary,changedFiles,tradeoffs:[关键取舍理由],deferredSiblings:[跨模块同类待办]}；summary 用大白话。若收到 appearancePolicy，先查同类再施工，另回 appearanceSweep:{reference,sharedControl,inspected:[核对位置和结果],exceptions:[有理由的例外]}。范围外只核对，不改。`}));
        latestSweep=built.appearanceSweep;
        for (const item of sanitizeDeferredSiblings(built.deferredSiblings)) {
          if (!deferredSiblings.includes(item)) deferredSiblings.push(item);
        }
        const head=await run(["git","rev-parse","HEAD"],{cwd});
        const status=await run(["git","status","--porcelain"],{cwd});
        if(!head.passed||!status.passed||status.log.trim()||!built.commitSha||head.log.trim()!==built.commitSha)throw Error("builder did not leave a clean committed HEAD");
        const roundFrom=prevRoundSha;
        latestSha=built.commitSha;
        prevRoundSha=latestSha;
        const ancestor=await run(["git","merge-base","--is-ancestor",baseSha,latestSha],{cwd});
        if(!ancestor.passed)throw Error("history changed; stop without rollback");
        const diff=await run(["git","diff","--name-only",baseSha,latestSha],{cwd});
        if(!diff.passed)throw Error("cannot inspect changed files");
        changedFiles=diff.log.trim().split("\n").filter(Boolean);
        if(changedFiles.some(f=>f.startsWith(".aihouse/runs/")))throw Error("internal evidence staged; preserve locally and stop");
        const numstat=await run(["git","diff","--numstat",roundFrom,latestSha],{cwd});
        const diffLines=numstat.passed?parseDiffLines(numstat.log):0;
        return {...built,changedFiles,diffLines};
      };
      const images={...(current.spatialScreenshots??{})};
      if(multiAngle){
        for(const [key,angle,phase,viewZone] of viewPlan){
          const shot=await captureInternal({context:current,dir,iter:0,angle,phase,zone:viewZone,cwd,run});
          if(!shot.passed)throw Error("Could not capture the pre-edit internal view");
          images[beforeKey(key)]=shot.screenshotPath;
        }
      }
      const reviewer=async ({iter,commitSha,verifyLog,screenshotPath,spec,rubric,handoff})=>{
        emitHeartbeat(current.reviewer, "正在评审", iter);
        const diff=await run(["git","diff",baseSha,commitSha],{cwd});
        if(!diff.passed)throw Error("cannot inspect diff");
        const spatialReview=spatial.review(images);
        const reviewed=await reviewCall(stripStationmasterState({kind:"pipeline-blind-review",iter,commitSha,verifyLog,screenshotPath,spec,rubric,handoff,reviewTier:lockedReviewTier,runMode:lockedRunMode,mountedHandbooks:current.mountedHandbooks,...(spatialReview?{spatialReview}:{}),...(appearance?{appearancePolicy:appearance,appearanceSweep:latestSweep}:{}),
          diffBase:baseSha,instruction:"独立干净会话。先读结构化交接单 handoff（含本步目标、实际改动清单、关键取舍理由、相关规矩条款）与本步挂载的领域手册，再读真实版本差异（git diff diffBase commitSha）和内部截图（如有），不修改文件、不向任何卡上传截图。实行举证制与无罪推定：已废除打分制，每条 P0/P1 意见必须附具体证据 evidence（机器检查结果、具体文件行号/位置、复现步骤或对照规矩条款），没证据会被系统自动降为 P2 放行；P2/P3 只记录不阻塞。尊重 handoff.tradeoffs 里合理且不违背规矩的刻意取舍，严禁硬凑毛病；无证据证明有硬伤时直接返回空 issues:[]。只回 JSON {issues:[{severity:P0|P1|P2|P3,file,rubricId,evidence,fixInstruction,regression?:boolean}],deferredSiblings?:[跨模块待办]}；fixInstruction 用大白话，若属于本轮新引入的回归请标 regression:true。没有真实画面不得声称看过。若收到 appearancePolicy，按 reviewOrder 先读全景前后图，找同类里新增的亮暗、色差或材质异常，再看局部；核实共用设置、刻意例外和范围外未变。只有看过真实全景、局部及共用设置才另回 appearanceReviewed:true。"}));
        for (const item of sanitizeDeferredSiblings(reviewed.deferredSiblings)) {
          if (!deferredSiblings.includes(item)) deferredSiblings.push(item);
        }
        const viewsMissing=spatialReview!==null&&viewPlan.some(([a])=>!spatialReview.images[a]||!spatialReview.images[beforeKey(a)]);
        const appearanceMissing=appearance&&(reviewed.appearanceReviewed!==true||reviewed.visualUnverified===true||viewsMissing);
        const issues=Array.isArray(reviewed.issues)?reviewed.issues:[];
        if(appearanceMissing)issues.push({severity:"P1",rubricId:"appearance-family-sweep",machineVerified:true,evidence:"全景或局部对照核对未完成",
          fixInstruction:"还没按全景核对同类，再看一遍整体和局部，确认共用设置和例外。"});
        return {...reviewed,issues,visualUnverified:appearanceMissing||reviewed.visualUnverified===true||(current.spatialVisual!==false&&viewsMissing)};
      };
      reviewer.member=current.reviewer;
      const verify=async ({iter,changedFiles:files})=>{
        emitHeartbeat(current.builder, "自动检查", iter);
        const assets=inspectAssetChanges({cwd,base:baseSha,head:latestSha});
        if(assets.problems.length)return {passed:false,blocked:true,assetBlocked:true,log:assets.problems.join("\n")};
        const actualMode = determineRunMode({
          runMode: lockedRunMode,
          lockedRunMode,
          plannedFiles: current.plannedFiles,
          changedFiles: files,
          spec: current.spec,
          visual: current.visual === true,
          isNewProject: current.isNewProject === true,
          totalSteps: totalSteps ?? 1,
          hasStepMap: Boolean(stepMap),
          sensitivePolicy: current.sensitivePolicy,
        });
        if (lockedRunMode === "daily-direct" && actualMode.runMode === "major-project") {
          return { passed: false, blocked: true, fastTrackBlocked: true, log: actualMode.reasons.join("；") };
        }
        const actualTier = determineReviewTier({
          mode: lockedRunMode === "daily-direct" ? "fast-track" : (current.mode ?? "formal"),
          plannedFiles: current.plannedFiles,
          changedFiles: files,
          spec: current.spec,
          visual: current.visual === true,
          lockedTier: lockedReviewTier,
          sensitivePolicy: current.sensitivePolicy,
        });
        if (TIER_ORDER[actualTier.tier] > TIER_ORDER[lockedReviewTier]) {
          return { passed: false, blocked: true, tierUpgradedBlocked: true, log: actualTier.reasons.join("；") };
        }
        if (lockedRunMode === "daily-direct") {
          const ft = evaluateFastTrack({ changedFiles: files, spec: current.spec });
          if (ft.upgradeRequired) return { passed: false, blocked: true, fastTrackBlocked: true, log: ft.reasons.join("；") };
        }
        const blast = checkBlastRadius({ changedFiles: files, maxFiles: maxChangedFiles, allowedDirs: current.allowedDirs });
        if (!blast.ok) return { passed: false, blocked: true, blastRadiusBlocked: true, log: blast.reason };
        const spatialResult=await spatial.verify(files);
        if(spatialResult.blocked)return {passed:false,blocked:true,log:spatialResult.log};
        if(appearance&&!validAppearanceSweep(latestSweep))return {passed:false,blocked:true,
          log:"缺少同类检查：至少列出两个核对位置及结果、参考物、共用设置，以及有理由的例外（没有就留空）。"};
        const checked=await run(current.verifyCmd,{cwd});
        let shot={passed:true,screenshotPath:null};
        if(multiAngle){
          for(const [key,angle,phase,viewZone] of viewPlan){
            const captured=await captureInternal({context:current,dir,iter,angle,phase,zone:viewZone,cwd,run});
            if(captured.passed)images[key]=captured.screenshotPath;else {delete images[key];shot.passed=false;}
          }
          shot.screenshotPath=images.eyeLevel??null;
        }else shot=await captureInternal({context:current,dir,iter,cwd,run});
        if(current.visual===true&&!shot.passed)return {passed:false,blocked:true,visualUnverified:true,log:"Could not capture the required internal views"};
        const combinedLog=[spatialResult.log,checked.log,shot.passed?"":"Required internal screenshot unavailable"].filter(Boolean).join("\n");
        return {passed:checked.passed&&shot.passed,visualUnverified:!shot.passed,errorCount:countVerifyErrors(combinedLog),log:combinedLog,screenshotPath:shot.screenshotPath};
      };
      const effectiveOnAppeal = typeof onAppeal === "function"
        ? onAppeal
        : (current.enableAppeal === true
          ? async ({ iter, blockingIssues, commitSha, isSensitive }) => {
            emitHeartbeat(current.builder, "核对评审异议", iter);
            const resp = await buildCall(stripStationmasterState({
              kind: "pipeline-appeal-check",
              iter,
              commitSha,
              isSensitive,
              spec: current.spec,
              blockingIssues,
              mountedHandbooks: current.mountedHandbooks,
              instruction: "评审给出了必须修改的意见。如果认可请返回 {appeal:false}；如果你有明确反证或规矩依据向小叽提出申诉，返回 {appeal:true, counterEvidence, rationale}，申诉后系统会立刻暂停保现场等小叽裁决。",
            }));
            if (resp?.appeal === true && typeof resp.counterEvidence === "string" && resp.counterEvidence.trim()) {
              return { counterEvidence: resp.counterEvidence, rationale: resp.rationale ?? "" };
            }
            return null;
          }
          : null);
      const result=await runPipeline({card,actor:current.builder,title:current.title,spec:current.spec,rubric,relevantRules,
        reviewTier:lockedReviewTier,stateDir,isSensitive:tierDecision.isSensitive,
        appealMeta:{baseSha,project:projectName,stepIndex,totalSteps,runMode:lockedRunMode},
        onAppeal:effectiveOnAppeal,
        builder,reviewer,verify,
        maxIters:lockedRunMode==="daily-direct"?1:(current.maxIters??3)});
      if (itemizedSplit && itemizedSplit.created?.length) {
        result.payload.summary += `\n逐条拆分已生效：放行的 ${itemizedSplit.approvedItems?.length ?? 0} 项已继续推进；暂缓的 ${itemizedSplit.created.length} 项已各自拆到独立分支并记入待办清单，没有整批打回，也没改动本地现场。`;
      }
      if (deferredSiblings.length) {
        atomicJson(join(dir, "deferred-siblings.json"), { cardId: card.id, items: deferredSiblings });
        result.payload.summary += `\n顺手查到 ${deferredSiblings.length} 处跨模块的同类隐患，已记进本地待办清单，这轮没有越界动它们。`;
      }
      if (result.advisoryIssues?.length) {
        atomicJson(join(dir, "advisory-issues.json"), { cardId: card.id, items: result.advisoryIssues });
      }
      if (degradedNotes.length) {
        result.payload.summary += `\n${degradedNotes.join("；")}。`;
      }
      const docSync = checkDocSync({ cwd, changedFiles });
      if (docSync.docSyncNeeded) {
        result.payload.summary += `\n${docSync.reminders.join(" ")}`;
      }
      const last=result.history.at(-1);
      let finalPayload = result.payload;
      let extraMeta = { bestSha: result.best?.commitSha ?? null, iterHistory: result.history, reviewTier: lockedReviewTier, commitSha: result.latestSha };
      if (result.appealPending && result.appealPending.id) {
        const appealPayload = buildExceptionPausePayload({
          actor: current.builder,
          project: projectName,
          reasonType: "appeal-pending",
          stepIndex,
          totalSteps,
          detail: `成员对评审意见提交了反证申诉，已暂停继续修改，原版本和现场都保留在本机，等待小叽核对裁决后再继续。`,
          changedFiles,
          commitSha: result.latestSha,
        });
        const appealCardId = await reporter(appealPayload, {
          ...extraMeta,
          appealId: result.appealPending.id,
          appealCommitSha: result.latestSha,
          appealBaseSha: baseSha,
          keepNextStep: true,
        });
        updateAppeal(stateDir, result.appealPending.id, {
          reportCardId: appealCardId,
          commitSha: result.latestSha,
          baseSha,
          changedFiles,
        });
        ringDoorbell(stateDir, {
          kind: "appeal-pending",
          appealId: result.appealPending.id,
          cardId: appealCardId,
          project: projectName,
          commitSha: result.latestSha,
        });
        log?.info?.("[pipeline] paused for appeal", appealCardId, result.appealPending.id);
        return { ...result, appealCardId, itemizedSplit };
      }
      if(last?.verifyPassed&&last.p0===0&&last.p1===0&&!result.stopReason&&!result.appealPending){
        const verifiedTip=result.latestSha;
        const assets=inspectAssetChanges({cwd,base:baseSha,head:verifiedTip});
        if(assets.problems.length)throw Error("Asset guard refused the verified version");
        const pushed=await run(["git","push","origin",verifiedTip+":refs/heads/main"],{cwd});
        if(!pushed.passed)throw Error("push refused; preserve local commit");
        // 日常直通模式（L0 且非敏感且全部硬检查通过）：写耐久发布请求到状态桥队列并敲门铃唤醒小叽发布，绝不假装已发布。
        const finalModeGate = determineRunMode({
          runMode: lockedRunMode,
          lockedRunMode,
          plannedFiles: current.plannedFiles,
          changedFiles,
          spec: current.spec,
          visual: current.visual === true,
          isNewProject: current.isNewProject === true,
          totalSteps: totalSteps ?? 1,
          hasStepMap: Boolean(stepMap),
          sensitivePolicy: current.sensitivePolicy,
        });
        const finalTierGate = determineReviewTier({
          mode: lockedRunMode === "daily-direct" ? "fast-track" : (current.mode ?? "formal"),
          plannedFiles: current.plannedFiles,
          changedFiles,
          spec: current.spec,
          visual: current.visual === true,
          lockedTier: lockedReviewTier,
          sensitivePolicy: current.sensitivePolicy,
        });
        if (lockedRunMode === "daily-direct" && finalModeGate.directPublishAllowed && finalTierGate.tier === "L0" && !finalTierGate.isSensitive) {
          const publishId = "PUB-" + id;
          const slug = current.slug || readSpaceSlug(cwd);
          const effectivePublishCmd = Array.isArray(current.publishCmd) && current.publishCmd.length
            ? current.publishCmd.map((arg) => String(arg)
              .replaceAll("{publishId}", publishId)
              .replaceAll("{stateDir}", stateDir)
              .replaceAll("{commitSha}", verifiedTip)
              .replaceAll("{cardId}", card.id)
              .replaceAll("{project}", projectName)
              .replaceAll("{slug}", slug))
            : buildDefaultPublishCmd({
              stateDir,
              publishId,
              cardId: card.id,
              seq: event.seq,
              project: projectName,
              slug,
              commitSha: verifiedTip,
              baseSha,
              changedFiles,
              builder: current.builder,
              title: current.title ?? "",
              summary: last.summary ?? "",
              spec: current.spec,
            });
          emitHeartbeat(current.builder, "日常直通提交发布请求", 1);
          const pub = await run(effectivePublishCmd, {
            cwd,
            env: {
              ...memberEnv(),
              AIHOUSE_STATE_DIR: stateDir,
              AIHOUSE_PUBLISH_ID: publishId,
              AIHOUSE_COMMIT_SHA: verifiedTip,
              AIHOUSE_CARD_ID: card.id,
              AIHOUSE_PROJECT: projectName,
              AIHOUSE_SLUG: slug,
            },
          });
          if (!pub.passed) throw Error("daily-direct publish request failed; preserve local commit");
          let pubStatus = getPublishStatus(stateDir, publishId);
          if (pubStatus.state === "queued" && Number.isFinite(current.waitForPublishReceiptMs) && current.waitForPublishReceiptMs > 0) {
            const waitUntil = Date.now() + current.waitForPublishReceiptMs;
            while (Date.now() < waitUntil && pubStatus.state === "queued") {
              await new Promise((r) => setTimeout(r, 40));
              pubStatus = getPublishStatus(stateDir, publishId);
            }
          }
          if (pubStatus.state === "missing") {
            throw Error("daily-direct publishCmd did not write a durable publish request or receipt; refusing to pretend published");
          }
          if (pubStatus.state === "failed") {
            throw Error(`daily-direct publish failed: ${pubStatus.receipt?.note || "stationmaster reported failure"}`);
          }
          const directPublished = pubStatus.state === "published";
          const publishQueued = pubStatus.state === "queued";
          log?.info?.("[pipeline] daily-direct completed", card.id, result.latestSha, directPublished ? "published-confirmed" : "queued-for-chii-publish");
          return {
            ...result,
            runMode: lockedRunMode,
            publishId,
            publishState: pubStatus.state,
            publishQueued,
            directPublished,
            awaitingPublishReceipt: publishQueued,
            publishReceipt: pubStatus.receipt ?? null,
            skippedApprovalCard: true,
            itemizedSplit,
          };
        }
        if (stepMap && Number.isInteger(stepIndex)) {
          const { pendingStep, preview: updatedMap } = previewStep(stepMap, stepIndex, last.summary);
          extraMeta.pendingStep = pendingStep;
          const nextStepObj = updatedMap?.steps?.[stepIndex] ?? null;
          const mGate = checkMilestoneGate({
            completedSinceMilestone: updatedMap?.completedSinceMilestone ?? 0,
            milestoneInterval: updatedMap?.milestoneInterval ?? current.milestoneInterval ?? DEFAULT_MILESTONE_INTERVAL,
            milestoneReported: false,
            milestoneApproved: false,
          });
          if (!mGate.mustReport && nextStepObj && isHumanOwner(nextStepObj.owner) && updatedMap) {
            const afterNext = updatedMap.steps[stepIndex + 1] ?? null;
            finalPayload = buildHumanHandoffPayload({
              actor: current.builder,
              project: projectName,
              stepIndex: nextStepObj.index,
              totalSteps: updatedMap.totalSteps,
              stepTitle: nextStepObj.title,
              previousSummary: last.summary,
              nextStepTitle: afterNext?.title ?? "",
              nextOwner: afterNext?.owner ?? "",
              commitSha: result.latestSha,
              changedFiles,
            });
            extraMeta = {
              ...extraMeta,
              keepNextStep: true,
              next: current.afterHandoffNext ?? current.next ?? null,
              humanHandoff: {
                project: projectName,
                stepIndex: nextStepObj.index,
                stepId: nextStepObj.id,
                title: nextStepObj.title,
                owner: nextStepObj.owner || "我",
                nextStepIndex: afterNext?.index ?? null,
                nextStepTitle: afterNext?.title ?? null,
                nextOwner: afterNext?.owner ?? "",
              },
            };
          } else if (mGate.mustReport && updatedMap) {
            pendingStep.milestoneApproved = true;
            extraMeta = { ...extraMeta, next: null, keepNextStep: true };
            const recentDone = updatedMap.completedSteps.slice(-updatedMap.milestoneInterval).map((s) => `${s.title}：${s.summary}`);
            const upcoming = updatedMap.steps.slice(stepIndex, stepIndex + updatedMap.milestoneInterval).map((s) => s.title);
            finalPayload = buildMilestoneReportPayload({
              actor: current.builder,
              project: projectName,
              stepIndex,
              totalSteps: updatedMap.totalSteps,
              completedSummaries: recentDone,
              upcomingSteps: upcoming,
              latestSha: result.latestSha,
              changedFiles,
            });
          }
        }
      }else{
        current={...current,next:null};
        finalPayload.summary+="\n这一版未通过全部检查，改动留在本机，未送到大家共用的版本。";
      }
      const reportCardId = await reporter(finalPayload, extraMeta);
      log?.info?.("[pipeline] checkpoint queued",card.id,result.latestSha);
      return { ...result, reportCardId, itemizedSplit, handoffBraked: Boolean(extraMeta.humanHandoff) };
    } catch(e) {
      // Preserve the actual current HEAD and all working files. No automatic retry.
      const head=await run(["git","rev-parse","HEAD"],{cwd}).catch(()=>null);
      if(head?.passed)latestSha=head.log.trim();
      current={...current,next:null};
      const isTimeout=/timed out|deadline expired/i.test(String(e?.message||""));
      const projectName = current.project || (typeof current.title === "string" && current.title.match(/^\[([^\]]+)\]/)?.[1]?.trim()) || "粉色别墅";
      const reasonType = e?.reasonType ?? (isTimeout ? "step-timeout" : "execution-failed");
      const detail = e?.stuckAlert && e?.plainReason
        ? e.plainReason
        : isTimeout
          ? "这一步跑超时了，已自动暂停，绝不会死等或硬往下跑。"
          : "这次没有完整走完，已自动暂停。";
      const exceptionPayload = buildExceptionPausePayload({
        actor: current.builder,
        project: projectName,
        reasonType,
        stepIndex: current.stepIndex,
        totalSteps: current.totalSteps,
        detail,
        changedFiles,
        commitSha: latestSha,
      });
      await reporter(exceptionPayload);
      log?.warn?.("[pipeline] stopped without rollback",card.id,e.message);
      return {latestSha,stopReason:isTimeout?"step timeout":(e?.reasonType??(e?.stuckAlert?"stuck alert":"execution failed"))};
    } finally {
      clearHeartbeat(stateDir,id);
    }
  };
}

/**
 * 申诉裁决后的真实续跑：
 * - 必须是已裁决（overturned 或 upheld）的申诉，未裁决严禁续跑；
 * - overturn（采纳反证降级放行）：核验资产后推送原本地提交并出待拍板卡，绝不跳过大项目拍板；
 * - uphold（维持原判继续修）：保留现场（绝不硬回滚），把裁决要求注入新一轮施工并重新验收出卡。
 */
export async function resumeAfterAppeal({
  stateDir,
  appealId,
  cwd = repoRoot,
  call = memberCaller,
  run = command,
  log,
}) {
  if (!stateDir) throw Error("missing stateDir");
  const appeal = getAppeal(stateDir, appealId);
  if (!appeal) throw Error(`找不到申诉单 ${appealId}`);
  if (appeal.status === "pending" || !appeal.ruling) {
    throw Error(`申诉 ${appealId} 还没有小叽或 Jade 的裁决，不能继续`);
  }
  if (appeal.resumedAt) {
    return { alreadyResumed: true, appealId, resumeOutcome: appeal.resumeOutcome, resumeCardId: appeal.resumeCardId, appeal };
  }
  const pausedContext = (appeal.reportCardId ? loadContext(stateDir, appeal.reportCardId) : null)
    ?? loadContext(stateDir, appeal.cardId);
  if (!pausedContext) throw Error(`找不到申诉单 ${appealId} 对应的施工上下文`);

  const projectName = appeal.project || pausedContext.project || "粉色别墅";
  const resumeEventSeq = Date.now();
  const baseCardId = appeal.reportCardId || appeal.cardId;

  if (appeal.status === "overturned") {
    const tip = appeal.commitSha || pausedContext.appealCommitSha || pausedContext.commitSha;
    const baseSha = appeal.baseSha || pausedContext.appealBaseSha || null;
    if (!tip) throw Error(`申诉单 ${appealId} 缺少可放行的提交版本`);
    if (baseSha) {
      const assets = inspectAssetChanges({ cwd, base: baseSha, head: tip });
      if (assets.problems.length) throw Error("Asset guard refused the appealed version");
    }
    const pushed = await run(["git", "push", "origin", `${tip}:refs/heads/main`], { cwd });
    if (!pushed.passed) throw Error("push refused after appeal overturn; preserve local commit");

    const stepMap = loadStepMap(stateDir, projectName) ?? pausedContext.stepMap;
    const stepIndex = appeal.stepIndex ?? pausedContext.stepIndex ?? null;
    let payload = {
      actor: appeal.actor || pausedContext.builder || "chii",
      title: plain(`[${projectName}] 申诉已裁决放行，等你拍板`, `[${projectName}] 申诉已裁决放行`, 120),
      summary:
        `小叽核对反证后已采纳成员说明，把有争议的异议降为不影响放行的小建议。\n` +
        `裁决说明：${plain(appeal.ruling.reason, "核对规矩与反证后同意放行", 300)}。\n` +
        `当前改动已同步到共用主线，等你看过拍板后再决定下一步。`,
      changedFiles: appeal.changedFiles ?? [],
      reviewBy: appeal.ruling.ruler || "chii",
      reviewText: "小叽已完成申诉裁决，该条异议降为小建议不挡放行，现在由你做最终拍板。",
      nextStep: "你看完点「继续」，我就推进下一步；点「改方向」我照你的新要求改；点「先停」就停在这里。你不点，什么都不会自己动。",
      commitSha: tip,
    };
    let meta = {
      commitSha: tip,
      bestSha: tip,
      next: pausedContext.next ?? null,
      keepNextStep: true,
    };
    if (stepMap && Number.isInteger(stepIndex)) {
      const { pendingStep, preview: updatedMap } = previewStep(stepMap, stepIndex,
        `申诉采纳放行：${plain(appeal.ruling.reason, "核对通过", 120)}`);
      meta.pendingStep = pendingStep;
      const nextStepObj = updatedMap?.steps?.[stepIndex] ?? null;
      if (updatedMap.milestonePendingApproval) {
        pendingStep.milestoneApproved = true;
        meta.next = null;
        payload = buildMilestoneReportPayload({
          actor: payload.actor, project: projectName, stepIndex, totalSteps: updatedMap.totalSteps,
          completedSummaries: updatedMap.completedSteps.slice(-updatedMap.milestoneInterval).map(s => s.summary),
          upcomingSteps: updatedMap.steps.slice(stepIndex, stepIndex + updatedMap.milestoneInterval).map(s => s.title),
          latestSha: tip, changedFiles: payload.changedFiles,
        });
      } else if (nextStepObj && isHumanOwner(nextStepObj.owner)) {
        const afterNext = updatedMap.steps[stepIndex + 1] ?? null;
        payload = buildHumanHandoffPayload({
          actor: appeal.actor || pausedContext.builder || "chii",
          project: projectName,
          stepIndex: nextStepObj.index,
          totalSteps: updatedMap.totalSteps,
          stepTitle: nextStepObj.title,
          previousSummary: "上一步经小叽裁决放行并同步",
          nextStepTitle: afterNext?.title ?? "",
          nextOwner: afterNext?.owner ?? "",
          commitSha: tip,
          changedFiles: appeal.changedFiles ?? [],
        });
        meta = {
          ...meta,
          next: pausedContext.afterHandoffNext ?? pausedContext.next ?? null,
          humanHandoff: {
            project: projectName,
            stepIndex: nextStepObj.index,
            stepId: nextStepObj.id,
            title: nextStepObj.title,
            owner: nextStepObj.owner || "我",
            nextStepIndex: afterNext?.index ?? null,
            nextStepTitle: afterNext?.title ?? null,
            nextOwner: afterNext?.owner ?? "",
          },
        };
      }
    }
    const reporter = createQueuedReporter({
      stateDir,
      card: { id: baseCardId, seen: true, decision: "continue" },
      event: { seq: resumeEventSeq },
      context: { ...pausedContext, pausedForAppeal: false, appealId: undefined },
    });
    const resumeCardId = await reporter(payload, meta);
    updateAppeal(stateDir, appealId, {
      resumedAt: new Date().toISOString(),
      resumeOutcome: "overturned-checkpoint-queued",
      resumeCardId,
      resumeCommitSha: tip,
    });
    log?.info?.("[pipeline] appeal overturned and checkpoint queued", appealId, resumeCardId);
    return { action: "overturned-checkpoint-queued", appealId, resumeCardId, commitSha: tip, pushed: true, payload };
  }

  // status === "upheld"：维持原判，保留现场不硬回滚，带着裁决要求继续修完并重新验收。
  const repairContext = {
    ...pausedContext,
    checkpoint: false,
    pausedForAppeal: false,
    enableAppeal: false,
    spec: `${pausedContext.spec}\n\n[小叽申诉裁决：维持原判需修改]\n裁决理由：${appeal.ruling.reason || "请按评审证据完成修改"}\n需解决问题：${appeal.issueSummary}`,
  };
  const launch = createPipelineLauncher({ stateDir, log, cwd, call, run });
  const launched = await launch({
    card: { id: baseCardId, seen: true, decision: "continue" },
    context: repairContext,
    event: { cardId: baseCardId, decision: "continue", seen: true, seq: resumeEventSeq, note: "" },
  });
  const resumeCardId = launched.reportCardId ?? ("W-" + runId(baseCardId, resumeEventSeq));
  updateAppeal(stateDir, appealId, {
    resumedAt: new Date().toISOString(),
    resumeOutcome: "upheld-repair-completed",
    resumeCardId,
    resumeCommitSha: launched.latestSha ?? null,
  });
  log?.info?.("[pipeline] appeal upheld and repair resumed", appealId, resumeCardId);
  return { action: "upheld-repair-completed", appealId, resumeCardId, result: launched };
}
