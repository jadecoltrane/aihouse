// pipeline-host 拆分（2026-12-21）：tiering 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { SENSITIVE_PATHS, SENSITIVE_WORDS, wordsPattern } from "../../../server/src/keywords.mjs";
import { plain } from "./io.mjs";
import { ARCH_SPEC_PATTERN } from "./member-routing.mjs";
import { join } from "node:path";

/** 两种互斥运行模式：大项目模式 vs 日常直通模式。 */
export const RUN_MODES = ["major-project", "daily-direct"];

export function normalizeRunMode(mode) {
  if (mode === "daily-direct" || mode === "fast-track") return "daily-direct";
  if (mode === "major-project" || mode === "formal" || mode === "internal") return "major-project";
  return null;
}

/**
 * 解析 Jade 在工作台勾选放行/暂缓或退回旧版时附带的一句话说明，方便后台按句处理。
 */

/**
 * 解析 Jade 在工作台勾选放行/暂缓或退回旧版时附带的一句话说明，方便后台按句处理。
 */
export function parseDecisionNotes(note) {
  const raw = typeof note === "string" ? note.trim() : "";
  if (!raw) return { kind: "plain", approvedItems: [], heldItems: [], rollbackTarget: null, rollbackReason: null, raw: "" };
  if (/^拍板申请退回：/.test(raw)) {
    const [head, reasonPart] = raw.split(/｜原因：/);
    const targetMatch = head.match(/安全退回到(.+?)(?:并保留现场|$)/);
    return {
      kind: "rollback-request",
      approvedItems: [],
      heldItems: [],
      rollbackTarget: targetMatch?.[1]?.trim() || null,
      rollbackReason: reasonPart?.trim() || null,
      raw,
    };
  }
  if (/^逐条确认：/.test(raw)) {
    const approvedItems = [];
    const heldItems = [];
    for (const line of raw.split("\n")) {
      const m = /^[-·•]?\s*(放行|暂缓)：(.+?)(?:｜说明：(.+))?$/.exec(line.trim());
      if (!m) continue;
      const entry = { item: m[2].trim(), note: m[3]?.trim() || "" };
      if (m[1] === "放行") approvedItems.push(entry);
      else heldItems.push(entry);
    }
    return { kind: "itemized", approvedItems, heldItems, rollbackTarget: null, rollbackReason: null, raw };
  }
  return { kind: "plain", approvedItems: [], heldItems: [], rollbackTarget: null, rollbackReason: null, raw };
}

export const TIER_ORDER = { L0: 0, L1: 1, L2: 2 };

export const DEFAULT_SENSITIVE_POLICY = {
  pathPatterns: SENSITIVE_PATHS,
  specPattern: wordsPattern(SENSITIVE_WORDS),
  l0MaxFiles: 3,
  l1MaxFiles: 3,
};

function matchesSensitivePath(file, patterns) {
  if (typeof file !== "string" || !file.trim()) return false;
  return patterns.some((p) => (p instanceof RegExp ? p.test(file) : file.startsWith(String(p))));
}

/**
 * 改前分流定审级（机器/规则定，不许 AI 凭感觉）：
 * - L0 直通（小改直通车，机器检查即可）
 * - L1 内审（同家族/自检 + 机器检查）
 * - L2 跨家族盲审（不同模型家族 + 机器检查）
 * 敏感目录/敏感改动/视觉全景/大改动强制 L2。
 * 审级只能升不能降；若试图降级，仅当 downgradeApprovedBy 为 "chii" 或 "jade" 且不命中敏感项时放行，否则拒绝。
 */

/**
 * 改前分流定审级（机器/规则定，不许 AI 凭感觉）：
 * - L0 直通（小改直通车，机器检查即可）
 * - L1 内审（同家族/自检 + 机器检查）
 * - L2 跨家族盲审（不同模型家族 + 机器检查）
 * 敏感目录/敏感改动/视觉全景/大改动强制 L2。
 * 审级只能升不能降；若试图降级，仅当 downgradeApprovedBy 为 "chii" 或 "jade" 且不命中敏感项时放行，否则拒绝。
 */
export function determineReviewTier({
  mode = "formal",
  plannedFiles = [],
  changedFiles = [],
  spec = "",
  visual = false,
  requestedTier = null,
  lockedTier = null,
  downgradeApprovedBy = null,
  sensitivePolicy = DEFAULT_SENSITIVE_POLICY,
} = {}) {
  const policy = {
    pathPatterns: sensitivePolicy?.pathPatterns ?? DEFAULT_SENSITIVE_POLICY.pathPatterns,
    specPattern: sensitivePolicy?.specPattern ?? DEFAULT_SENSITIVE_POLICY.specPattern,
    l0MaxFiles: Number.isInteger(sensitivePolicy?.l0MaxFiles) ? sensitivePolicy.l0MaxFiles : 3,
    l1MaxFiles: Number.isInteger(sensitivePolicy?.l1MaxFiles) ? sensitivePolicy.l1MaxFiles : 3,
  };
  const files = [...new Set([...(Array.isArray(plannedFiles) ? plannedFiles : []), ...(Array.isArray(changedFiles) ? changedFiles : [])])]
    .filter((f) => typeof f === "string" && f.trim());
  const reasons = [];
  const sensitiveHits = files.filter((f) => matchesSensitivePath(f, policy.pathPatterns));
  const specSensitive = typeof spec === "string" && policy.specPattern.test(spec);
  const isSensitive = sensitiveHits.length > 0 || specSensitive;

  let computedTier = "L2";
  if (isSensitive) {
    computedTier = "L2";
    if (sensitiveHits.length) reasons.push(`涉及敏感目录或核心文件（${sensitiveHits.length} 个），强制 L2 跨家族复核`);
    if (specSensitive) reasons.push("改动内容涉及权限、发布、数据结构、密钥或流程规则，强制 L2 跨家族复核");
  } else if (visual === true) {
    computedTier = "L2";
    reasons.push("涉及画面与视觉验收，强制 L2 跨家族复核");
  } else if (mode === "fast-track" && files.length <= policy.l0MaxFiles) {
    computedTier = "L0";
    reasons.push("属于非敏感小改直通车，按规则定为 L0 机器直通");
  } else if (mode === "internal" && files.length > 0 && files.length <= policy.l1MaxFiles) {
    computedTier = "L1";
    reasons.push("属于非敏感小范围常规改动，按规则定为 L1 内部复核");
  } else if (files.length > 0 && files.length <= policy.l1MaxFiles && mode !== "formal") {
    computedTier = "L1";
    reasons.push("改动范围小且非敏感，按规则定为 L1 内部复核");
  } else {
    computedTier = "L2";
    reasons.push(files.length > policy.l1MaxFiles
      ? `涉及 ${files.length} 个文件，按规则定为 L2 跨家族复核`
      : "正式流程默认定为 L2 跨家族复核");
  }

  const baseline = lockedTier && lockedTier in TIER_ORDER
    ? (TIER_ORDER[computedTier] >= TIER_ORDER[lockedTier] ? computedTier : lockedTier)
    : computedTier;

  let tier = baseline;
  let upgradedFrom = null;
  let downgradeBlocked = false;
  let downgradeReason = null;

  if (lockedTier && lockedTier in TIER_ORDER && TIER_ORDER[computedTier] > TIER_ORDER[lockedTier]) {
    upgradedFrom = lockedTier;
    reasons.push(`实际改动触发更高等级，审级已自动从 ${lockedTier} 升至 ${computedTier}`);
  }

  if (requestedTier && requestedTier in TIER_ORDER) {
    if (TIER_ORDER[requestedTier] > TIER_ORDER[tier]) {
      upgradedFrom = upgradedFrom ?? tier;
      tier = requestedTier;
      reasons.push(`按更高审级要求升至 ${requestedTier}`);
    } else if (TIER_ORDER[requestedTier] < TIER_ORDER[tier]) {
      const approver = typeof downgradeApprovedBy === "string" ? downgradeApprovedBy.trim().toLowerCase() : "";
      if (isSensitive) {
        downgradeBlocked = true;
        downgradeReason = "涉及敏感范围，严禁降级，维持 L2";
      } else if (approver === "chii" || approver === "jade") {
        tier = requestedTier;
        reasons.push(`经 ${approver === "jade" ? "Jade" : "小叽"} 拍板批准，审级调整为 ${requestedTier}`);
      } else {
        downgradeBlocked = true;
        downgradeReason = `审级只能升不能降，施工成员不得自降为 ${requestedTier}，需小叽或 Jade 拍板`;
      }
    }
  }

  return {
    tier,
    computedTier,
    lockedTier: lockedTier ?? tier,
    isSensitive,
    sensitiveHits,
    upgradedFrom,
    downgradeBlocked,
    downgradeReason,
    reasons,
  };
}

/**
 * 两种互斥运行模式判定（规则定死，不凭感觉）：
 * - major-project（大项目模式）：没看没签字不往下/不发布；
 * - daily-direct（日常直通模式）：衔接 L0 直通，机器检查全过可直接发布，但不能绕过敏感 L2 和硬检查。
 * 同一任务只能一种模式，开工时规则定死；中途只能从 daily-direct 升到 major-project，降级需 Jade 拍板且敏感项严禁降级。
 */

/**
 * 两种互斥运行模式判定（规则定死，不凭感觉）：
 * - major-project（大项目模式）：没看没签字不往下/不发布；
 * - daily-direct（日常直通模式）：衔接 L0 直通，机器检查全过可直接发布，但不能绕过敏感 L2 和硬检查。
 * 同一任务只能一种模式，开工时规则定死；中途只能从 daily-direct 升到 major-project，降级需 Jade 拍板且敏感项严禁降级。
 */
export function determineRunMode({
  runMode = null,
  mode = null,
  lockedRunMode = null,
  plannedFiles = [],
  changedFiles = [],
  spec = "",
  visual = false,
  isNewProject = false,
  totalSteps = 1,
  hasStepMap = false,
  downgradeApprovedBy = null,
  sensitivePolicy = DEFAULT_SENSITIVE_POLICY,
} = {}) {
  const files = [...new Set([...(Array.isArray(plannedFiles) ? plannedFiles : []), ...(Array.isArray(changedFiles) ? changedFiles : [])])]
    .filter((f) => typeof f === "string" && f.trim());
  const requested = normalizeRunMode(runMode ?? mode);
  const locked = normalizeRunMode(lockedRunMode);
  const tierHintMode = requested === "daily-direct" ? "fast-track" : "formal";
  const tierInfo = determineReviewTier({
    mode: tierHintMode,
    plannedFiles,
    changedFiles,
    spec,
    visual,
    sensitivePolicy,
  });

  const majorTriggers = [];
  if (isNewProject === true) majorTriggers.push("新项目起步需锁定方案与步骤");
  if (hasStepMap === true || (Number.isInteger(totalSteps) && totalSteps > 1)) majorTriggers.push(`多步骤任务（共 ${Math.max(2, Number(totalSteps) || 2)} 步）`);
  if (tierInfo.isSensitive) majorTriggers.push("命中敏感目录或核心规则（强制 L2）");
  if (visual === true) majorTriggers.push("涉及视觉验收（强制 L2）");
  if (files.length > 3) majorTriggers.push(`改动文件数（${files.length} 个）超过日常直通上限（3 个）`);
  if (typeof spec === "string" && ARCH_SPEC_PATTERN.test(spec)) majorTriggers.push("涉及数据结构或架构调整");

  const ruleComputed = majorTriggers.length > 0 ? "major-project" : (requested === "daily-direct" ? "daily-direct" : "major-project");
  let resolved = ruleComputed;
  let upgradedFrom = null;
  let downgradeBlocked = false;
  let downgradeReason = null;
  const reasons = [...majorTriggers];

  if (locked === "daily-direct" && ruleComputed === "major-project") {
    upgradedFrom = "daily-direct";
    resolved = "major-project";
    reasons.push("执行中触发大项目门槛，已自动从日常直通升级为大项目模式并停下等签字");
  } else if (locked === "major-project") {
    if (requested === "daily-direct") {
      const approver = typeof downgradeApprovedBy === "string" ? downgradeApprovedBy.trim().toLowerCase() : "";
      if (tierInfo.isSensitive) {
        resolved = "major-project";
        downgradeBlocked = true;
        downgradeReason = "涉及敏感范围，严禁从大项目模式降为日常直通";
      } else if (majorTriggers.length > 0) {
        resolved = "major-project";
        downgradeBlocked = true;
        downgradeReason = `仍命中大项目门槛（${majorTriggers.join("；")}），不能降为日常直通`;
      } else if (approver === "jade") {
        resolved = "daily-direct";
        reasons.push("经 Jade 拍板批准，由大项目模式调整为日常直通模式");
      } else {
        resolved = "major-project";
        downgradeBlocked = true;
        downgradeReason = "模式锁定后只能升不能降，大项目模式降为日常直通必须由 Jade 拍板";
      }
    } else {
      resolved = "major-project";
    }
  }

  if (resolved === "daily-direct" && reasons.length === 0) {
    reasons.push("非敏感、≤3 文件、单步日常小改，按规则定为日常直通模式（L0 机器检查通过即可直发）");
  }

  const directPublishAllowed =
    resolved === "daily-direct" &&
    tierInfo.tier === "L0" &&
    !tierInfo.isSensitive &&
    visual !== true &&
    files.length <= 3;

  return {
    runMode: resolved,
    lockedRunMode: locked ?? resolved,
    upgradedFrom,
    downgradeBlocked,
    downgradeReason,
    directPublishAllowed,
    reviewTier: resolved === "daily-direct" ? "L0" : tierInfo.tier,
    isSensitive: tierInfo.isSensitive,
    reasons,
  };
}

/**
 * 举证制审核与分级处置硬规则：
 * - P0/P1 必须附有效证据（机器检查结果 / 具体文件位置 / 复现方式 / 对照规矩条款）；
 *   没证据的 P0/P1 自动降为 P2 放行，不阻塞、不返修。
 * - P2/P3 一律放行，只记待办/卡里提一句。
 * - 绝不靠综合打分放行或退化；无证据证明有硬伤即无罪推定 PASS。
 */

/**
 * 举证制审核与分级处置硬规则：
 * - P0/P1 必须附有效证据（机器检查结果 / 具体文件位置 / 复现方式 / 对照规矩条款）；
 *   没证据的 P0/P1 自动降为 P2 放行，不阻塞、不返修。
 * - P2/P3 一律放行，只记待办/卡里提一句。
 * - 绝不靠综合打分放行或退化；无证据证明有硬伤即无罪推定 PASS。
 */
const VAGUE_ONLY_PATTERN = /^(?:感觉|觉得|可能|似乎|好像|建议|不太好|可以更好|有点怪|不太顺眼|不够优雅)[。！!?.，,\s]*$/;

export function hasValidEvidence(issue) {
  if (!issue || typeof issue !== "object") return false;
  if (issue.machineVerified === true) return true;
  const ev = issue.evidence;
  if (typeof ev === "string") {
    const trimmed = ev.trim();
    if (trimmed.length >= 6 && !VAGUE_ONLY_PATTERN.test(trimmed)) return true;
  }
  if (ev && typeof ev === "object") {
    const parts = [ev.verifyOutput, ev.location, ev.file, ev.repro, ev.ruleRef, ev.summary]
      .filter((x) => typeof x === "string" && x.trim().length >= 3 && !VAGUE_ONLY_PATTERN.test(x.trim()));
    if (parts.length > 0) return true;
  }
  const hasConcreteLoc = typeof issue.file === "string" && issue.file.trim().length > 0
    && (Number.isInteger(issue.line) || /:\d+/.test(issue.file) || (typeof issue.rubricId === "string" && issue.rubricId.trim().length > 0));
  return hasConcreteLoc;
}

export function evaluateEvidenceIssues(rawIssues = []) {
  if (!Array.isArray(rawIssues)) throw Error("invalid review issues");
  const blockingIssues = [];
  const advisoryIssues = [];
  const downgradedNoEvidence = [];

  for (const raw of rawIssues) {
    if (!raw || !["P0", "P1", "P2", "P3"].includes(raw.severity) || typeof raw.fixInstruction !== "string" || !raw.fixInstruction.trim()) {
      throw Error("invalid review response");
    }
    const cleaned = {
      severity: raw.severity,
      originalSeverity: raw.severity,
      file: raw.file,
      line: raw.line,
      rubricId: raw.rubricId,
      evidence: raw.evidence ?? null,
      regression: raw.regression === true,
      machineVerified: raw.machineVerified === true,
      downgradedNoEvidence: false,
      fixInstruction: raw.fixInstruction.replace(/[^\s]*\.aihouse[\\/]+runs[^\s]*/gi, "内部画面"),
    };
    if (cleaned.severity === "P0" || cleaned.severity === "P1") {
      if (hasValidEvidence(cleaned)) {
        blockingIssues.push(cleaned);
      } else {
        cleaned.severity = "P2";
        cleaned.downgradedNoEvidence = true;
        downgradedNoEvidence.push(cleaned);
        advisoryIssues.push(cleaned);
      }
    } else {
      advisoryIssues.push(cleaned);
    }
  }
  return {
    allIssues: [...blockingIssues, ...advisoryIssues],
    blockingIssues,
    advisoryIssues,
    downgradedNoEvidence,
    innocentPass: blockingIssues.length === 0,
  };
}

/** 申诉与小叽裁决（持久化到 stateDir/workbench-appeals.json） */
