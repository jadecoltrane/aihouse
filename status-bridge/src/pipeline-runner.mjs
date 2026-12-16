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

export function assertCardGate(card) {
  if (!card || typeof card !== "object") throw Error("pipeline: missing card context");
  if (card.seen !== true) throw Error("pipeline: card not seen by Jade yet; refusing to advance");
  if (card.decision !== "continue" && card.status !== "continued")
    throw Error("pipeline: card not approved (continue) by Jade; refusing to advance");
}

export function penaltyOf({ p0 = 0, p1 = 0, p2 = 0, verifyPassed = true }) {
  return p0 * 10 + p1 * 3 + p2 + (verifyPassed ? 0 : 5);
}

export function formatMetricsReport(history, best) {
  const lines = history.map(
    (h) =>
      `第${h.iter}轮 commit=${h.commitSha ?? "-"} verify=${h.verifyPassed ? "过" : "挂"} ` +
      `P0=${h.p0} P1=${h.p1} P2=${h.p2} penalty=${h.penalty}${h.summary ? " " + h.summary : ""}`,
  );
  if (best) lines.push(`推荐版本：第${best.iter}轮 ${best.commitSha ?? "-"}（未自动回滚，等 Jade 拍板）`);
  return lines.join("\n");
}

// 报卡 payload：护栏 3 在这里写死——screenshot 永远不进卡。
export function buildReportPayload({ actor, title, history, best, latestSha, reviewer, issues, stopReason, changedFiles = [] }) {
  const payload = {
    actor,
    title,
    summary: formatMetricsReport(history, best),
    changedFiles,
    reviewBy: reviewer,
    reviewText:
      (stopReason ? `停机原因：${stopReason}\n` : "") +
      (issues?.length
        ? issues.map((i) => `[${i.severity}] ${i.file ?? ""} ${i.fixInstruction ?? ""}`).join("\n")
        : "盲审无 P0/P1 问题。"),
    nextStep: "等 Jade 在工作台看过后拍板：继续 / 改方向 / 先停。未拍板不自动下一步。",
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

  for (let iter = 1; iter <= maxIters; iter++) {
    const built = await builder({ iter, issues, spec, rubric });
    latestSha = built?.commitSha ?? latestSha;
    if (Array.isArray(built?.changedFiles)) changedFiles = built.changedFiles;
    const checked = await verify({ iter, commitSha: latestSha });
    // 护栏 3：screenshotPath 只进盲审入参，绝不进报卡 payload。
    const reviewed = await reviewer({
      iter,
      commitSha: latestSha,
      verifyLog: checked?.log ?? "",
      screenshotPath: checked?.screenshotPath ?? null,
      spec,
      rubric,
    });
    issues = Array.isArray(reviewed?.issues) ? reviewed.issues : [];
    const p0 = issues.filter((i) => i.severity === "P0").length;
    const p1 = issues.filter((i) => i.severity === "P1").length;
    const p2 = issues.filter((i) => i.severity === "P2").length;
    const verifyPassed = checked?.passed === true;
    const penalty = penaltyOf({ p0, p1, p2, verifyPassed });
    const entry = { iter, phase: "review", commitSha: latestSha, verifyPassed, p0, p1, p2, penalty, summary: built?.summary ?? "" };
    history.push(entry);

    if (!best || penalty < best.penalty) best = entry;
    else if (iter > 1 && penalty > best.penalty) {
      // 护栏 1：恶化只停机报卡，保留现场，绝不硬回滚。
      stopReason = `第${iter}轮指标恶化（penalty ${penalty} > 最优 ${best.penalty}），停机保留现场`;
      break;
    }
    if (verifyPassed && p0 === 0 && p1 === 0) break; // 干净通过，出卡停住
    if (iter === maxIters) stopReason = `返修轮次用完（${maxIters} 轮）仍有 P0/P1 或校验未过，停机报卡`;
  }

  const payload = buildReportPayload({
    actor,
    title: title ?? `流水线结果：${card.id ?? card.cardId ?? "未命名卡"}`,
    history,
    best,
    latestSha,
    reviewer: reviewer.member ?? "blind-review",
    issues,
    stopReason,
    changedFiles,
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
    const { spawn } = await import("node:child_process");
    const memberCall = (member) => {
      const argv = configuredArgv("ROUND_TABLE_CLI_" + member.toUpperCase().replaceAll("-", "_"));
      const adapter = createCliAdapter({ argv, env: memberEnv(), mode: "json" });
      return (packet) => adapter.dispatch({ packet, deadline: Date.now() + 2 * 3600000 });
    };
    const buildCall = memberCall(context.builder);
    const reviewCall = memberCall(context.reviewer);
    const builder = async ({ iter, issues, spec, rubric }) =>
      buildCall({ kind: "pipeline-build", iter, spec, rubric, fixIssues: issues,
        instruction: "干净会话执行任务，干完 git commit，只回 JSON {commitSha, summary, changedFiles}。禁止 git reset --hard。" });
    const reviewer = async ({ iter, commitSha, verifyLog, screenshotPath, spec, rubric }) =>
      reviewCall({ kind: "pipeline-blind-review", iter, commitSha, verifyLog, screenshotPath, spec, rubric,
        instruction: "零历史盲审，只看 spec/rubric/diff/校验日志/截图路径，只回 JSON {issues:[{severity:P0|P1|P2,file,rubricId,fixInstruction}]}。" });
    reviewer.member = context.reviewer;
    const verify = async () => {
      if (!Array.isArray(context.verifyCmd) || !context.verifyCmd.length)
        return { passed: true, log: "no verifyCmd configured", screenshotPath: null };
      return new Promise((resolve) => {
        const child = spawn(context.verifyCmd[0], context.verifyCmd.slice(1), { stdio: ["ignore", "pipe", "pipe"] });
        let logText = "";
        child.stdout.on("data", (c) => { logText += c; });
        child.stderr.on("data", (c) => { logText += c; });
        child.once("error", (e) => resolve({ passed: false, log: String(e), screenshotPath: null }));
        child.once("close", (code) => resolve({ passed: code === 0, log: logText.slice(-4000), screenshotPath: null }));
      });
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
