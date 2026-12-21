// pipeline-runner 拆分（2026-12-21）：metrics 职责，纯搬运。
// 门面 ../pipeline-runner.mjs re-export，调用方零改动。
import { plain } from "../pipeline-host.mjs";
import { join } from "node:path";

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

export function issueSignatures(issues) {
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
