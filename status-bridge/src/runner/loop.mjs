// pipeline-runner 拆分（2026-12-21）：loop 职责，纯搬运。
// 门面 ../pipeline-runner.mjs re-export，调用方零改动。
import { buildReviewHandoff, evaluateEvidenceIssues, fileAppeal, plain, sanitizeTradeoffs } from "../pipeline-host.mjs";
import { assertCardGate, countVerifyErrors, detectRegression, isBetterRound, issueSignatures } from "./metrics.mjs";
import { buildReportPayload } from "./payloads.mjs";
import { join } from "node:path";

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
