// pipeline-runner 拆分（2026-12-21）：payloads 职责，纯搬运。
// 门面 ../pipeline-runner.mjs re-export，调用方零改动。
import { plain } from "../pipeline-host.mjs";
import { formatMetricsReport } from "./metrics.mjs";
import { join } from "node:path";

const severityWords = { P0: "必须改", P1: "要改", P2: "小建议（不挡放行）", P3: "顺手记下（不挡放行）" };

const tierHumanLabel = { L0: "机器直通检查", L1: "内部复核", L2: "跨家复核" };

/** 里程碑汇报卡（每满 3–4 步强制停下汇报，未看未拍不继续） */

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
