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
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createSpatialHooks, runCommand } from "./pipeline-spatial.mjs";

export function assertCardGate(card) {
  if (!card || typeof card !== "object") throw Error("pipeline: missing card context");
  if (card.seen !== true) throw Error("pipeline: card not seen by Jade yet; refusing to advance");
  if (card.decision !== "continue" && card.status !== "continued")
    throw Error("pipeline: card not approved (continue) by Jade; refusing to advance");
}

export function penaltyOf({ p0 = 0, p1 = 0, p2 = 0, verifyPassed = true }) {
  return p0 * 10 + p1 * 3 + p2 + (verifyPassed ? 0 : 5);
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
    return (
      `第 ${h.iter} 轮：${h.verifyPassed ? "自动检查通过了" : "自动检查没通过"}，` +
      `评审${problems.length ? `挑出 ${problems.join("、")}` : "没挑出问题"}` +
      `${h.summary ? `。这一轮干的是：${h.summary}` : ""}`
    );
  });
  if (best && history.length > 1)
    lines.push(`几轮里最好的是第 ${best.iter} 轮。我没有自己退回旧版，留哪一版等你定。`);
  return lines.join("\n");
}

const severityWords = { P0: "必须改", P1: "要改", P2: "小毛病" };

// 报卡 payload：护栏 3 在这里写死——screenshot 永远不进卡。
export function buildReportPayload({ actor, title, history, best, latestSha, reviewer, issues, stopReason, changedFiles = [], visualUnverified = false, reviewSkipped = false }) {
  const payload = {
    actor,
    title,
    summary: formatMetricsReport(history, best),
    changedFiles,
    reviewBy: reviewer,
    reviewText:
      (stopReason ? `为什么停在这里：${stopReason}\n` : "") +
      (issues?.length
        ? issues
            .map((i) => `· ${severityWords[i.severity] ?? "要改"}：${i.fixInstruction ?? ""}`)
            .join("\n")
        : reviewSkipped ? "这一轮没有送去看画面。" : "评审看过了，没有挑出要改的问题。") +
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
  builder,
  reviewer,
  verify,
  reportCard,
  maxIters = 3,
}) {
  assertCardGate(card);
  if (typeof builder !== "function" || typeof reviewer !== "function" || typeof verify !== "function")
    throw Error("pipeline: builder/reviewer/verify are required");
  const history = [];
  let best = null;
  let issues = [];
  let latestSha = null;
  let changedFiles = [];
  let stopReason = null;
  let verifyLog = "";
  let visualUnverified = false;
  let reviewSkipped = false;

  for (let iter = 1; iter <= maxIters; iter++) {
    const built = await builder({ iter, issues, spec, rubric, verifyLog });
    latestSha = built?.commitSha ?? latestSha;
    if (Array.isArray(built?.changedFiles)) changedFiles = built.changedFiles;
    const checked = built?.setupBlocked
      ? { passed: false, blocked: true, log: built.setupBlocked }
      : await verify({ iter, commitSha: latestSha, changedFiles });
    verifyLog = checked?.log ?? "";
    // 护栏 3：screenshotPath 只进盲审入参，绝不进报卡 payload。
    const reviewed = checked?.blocked ? { issues: [{ severity: "P1", fixInstruction:
      built?.setupBlocked ? "先恢复生成房间清单所需的环境。" : "自动检查挡住了这版，先修好它标出的空间问题。" }] } : await reviewer({
      iter,
      commitSha: latestSha,
      verifyLog: checked?.log ?? "",
      screenshotPath: checked?.screenshotPath ?? null,
      spec,
      rubric,
    });
    visualUnverified = reviewed?.visualUnverified === true;
    reviewSkipped = checked?.blocked === true;
    issues = Array.isArray(reviewed?.issues) ? reviewed.issues : [];
    const p0 = issues.filter((i) => i.severity === "P0").length;
    const p1 = issues.filter((i) => i.severity === "P1").length;
    const p2 = issues.filter((i) => i.severity === "P2").length;
    const verifyPassed = checked?.passed === true;
    const penalty = penaltyOf({ p0, p1, p2, verifyPassed });
    const entry = { iter, phase: checked?.blocked ? "verify" : "review", commitSha: latestSha, verifyPassed, p0, p1, p2, penalty, summary: built?.summary ?? "" };
    history.push(entry);

    if (!best || penalty < best.penalty) best = entry;
    else if (iter > 1 && penalty > best.penalty) {
      // 护栏 1：恶化只停机报卡，保留现场，绝不硬回滚。
      stopReason = `第 ${iter} 轮改得比前面还差，我停下来了，改动都留着没动，等你定留哪一版`;
      break;
    }
    if (built?.setupBlocked) {
      stopReason = "开始前没能生成房间清单，这一轮没有改动。";
      break;
    }
    if (verifyPassed && p0 === 0 && p1 === 0) break; // 干净通过，出卡停住
    if (iter === maxIters) stopReason = `来回改了 ${maxIters} 轮，还是有问题没改干净，我停下来等你定怎么办`;
  }

  const payload = buildReportPayload({
    actor,
    title: title ?? "这一轮干完了，等你看",
    history,
    best,
    latestSha,
    reviewer: reviewer.member ?? "blind-review",
    issues,
    stopReason,
    changedFiles,
    visualUnverified,
    reviewSkipped,
  });
  // 护栏 2：出卡即停。只报这一张 waiting 卡，不串联下一张、不自动继续。
  if (typeof reportCard === "function") await reportCard(payload);
  return { history, best, latestSha, stopReason, payload };
}

// 默认报卡：本地没有直连空间 action 的端点，沿用现有文件队列+门铃模式——
// payload 落 state/workbench-report-queue/，敲门铃唤醒小叽经 reportWorkbenchStep 报卡。
export function createQueuedReporter({ stateDir }) {
  return async (payload) => {
    const dir = join(stateDir, "workbench-report-queue");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
    writeFileSync(file, JSON.stringify(payload, null, 2) + "\n");
    writeFileSync(join(stateDir, "dispatch-doorbell.json"), JSON.stringify({ at: Date.now() }));
    return file;
  };
}

// 真实接线：builder/reviewer 走 member-adapter 干净会话（JSON 模式），
// 成员 argv 从 ROUND_TABLE_CLI_<MEMBER> 配置，与 project-dispatch 同源。
// 上下文（state/workbench-cards-meta.json[cardId]）字段：
// {title, spec, rubric, builder, reviewer, verifyCmd:[argv...], maxIters}
export function createPipelineLauncher({ stateDir, log }) {
  return async ({ card, context }) => {
    const { configuredArgv, memberEnv, createCliAdapter } = await import("./member-adapter.mjs");
    const spatial = createSpatialHooks(context);
    const memberCall = (member) => {
      const argv = configuredArgv("ROUND_TABLE_CLI_" + member.toUpperCase().replaceAll("-", "_"));
      const adapter = createCliAdapter({ argv, env: memberEnv(), mode: "json", cwd: spatial.cwd });
      return (packet) => adapter.dispatch({ packet, deadline: Date.now() + 2 * 3600000 });
    };
    const buildCall = memberCall(context.builder);
    const reviewCall = memberCall(context.reviewer);
    const builder = async ({ iter, issues, spec, rubric, verifyLog }) => {
      const spatialContext = await spatial.beforeBuilder();
      if (spatialContext?.failed) {
        log?.info?.("[pipeline] spatial inventory failed: " + spatialContext.log);
        return { setupBlocked: spatialContext.log };
      }
      return buildCall({ kind: "pipeline-build", iter, spec, rubric, fixIssues: issues,
        ...(verifyLog ? { previousVerifyLog: verifyLog.slice(-8000) } : {}),
        ...(spatialContext ? { spatialContext } : {}),
        instruction: "干净会话执行任务，先看空间清单和相关区域文件再改，干完 git commit，只回 JSON {commitSha, summary, changedFiles}。禁止 git reset --hard。" });
    };
    const reviewer = async ({ iter, commitSha, verifyLog, screenshotPath, spec, rubric }) => {
      const spatialReview = spatial.review(context.spatialScreenshots);
      const result = await reviewCall({ kind: "pipeline-blind-review", iter, commitSha, verifyLog, screenshotPath, spec, rubric,
        ...(spatialReview ? { spatialReview } : {}),
        instruction: "零历史盲审，只看 spec/rubric/diff/校验日志/本地截图。逐条核对功能、朝向、灯具材质和存量保护；没有俯视或平视图就标明没看，不能当作已经验证。只回 JSON {issues:[{severity:P0|P1|P2,file,rubricId,fixInstruction}]}。fixInstruction 会原样写进给 Jade 看的卡，必须用人话说清哪里不对、要改成什么样，禁止术语和文件名堆砌。" });
      return { ...result, visualUnverified: context.spatialVisual !== false && spatialReview !== null &&
        ["overhead", "eyeLevel", "beforeOverhead", "beforeEyeLevel"].some((angle) => !spatialReview.images[angle]) };
    };
    reviewer.member = context.reviewer;
    const verify = async ({ changedFiles }) => {
      const spatialResult = await spatial.verify(changedFiles);
      if (spatialResult.blocked) return { passed: false, blocked: true, log: spatialResult.log };
      const custom = Array.isArray(context.verifyCmd) && context.verifyCmd.length
        ? await runCommand(context.verifyCmd, spatial.cwd, 15 * 60_000)
        : { passed: true, log: "no additional verifyCmd configured" };
      return { ...custom, log: [spatialResult.log, custom.log].filter(Boolean).join("\n"), screenshotPath: null };
    };
    const result = await runPipeline({
      card,
      actor: context.builder,
      title: context.title,
      spec: context.spec ?? "",
      rubric: context.rubric ?? "",
      builder,
      reviewer,
      verify,
      reportCard: createQueuedReporter({ stateDir }),
      maxIters: context.maxIters ?? 3,
    });
    log?.info?.(`[pipeline] card ${card.id} done, latest=${result.latestSha} stop=${result.stopReason ?? "clean"}`);
    return result;
  };
}
