// pipeline-host 拆分（2026-12-21）：appeals 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { atomicJson } from "./io.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** 申诉与小叽裁决（持久化到 stateDir/workbench-appeals.json） */
function appealsPath(stateDir) {
  return join(stateDir, "workbench-appeals.json");
}

export function listAppeals(stateDir) {
  const p = appealsPath(stateDir);
  if (!existsSync(p)) return [];
  try {
    const parsed = JSON.parse(readFileSync(p, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function fileAppeal({
  stateDir,
  cardId,
  iter = 1,
  actor,
  issueSummary,
  severity = "P1",
  counterEvidence,
  rationale,
  sensitive = false,
  commitSha = null,
  baseSha = null,
  changedFiles = [],
  project = null,
  stepIndex = null,
  totalSteps = null,
  reviewTier = null,
  runMode = null,
  reportCardId = null,
  blockingIssues = [],
}) {
  if (!stateDir) throw Error("missing stateDir");
  if (typeof counterEvidence !== "string" || !counterEvidence.trim()) {
    throw Error("申诉必须提供反证或具体取舍理由");
  }
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const appeals = listAppeals(stateDir);
  const appeal = {
    id: "AP-" + createHash("sha256").update(`${cardId}:${iter}:${Date.now()}:${Math.random()}`).digest("hex").slice(0, 12),
    cardId,
    iter,
    actor: actor ?? "builder",
    severity,
    issueSummary: String(issueSummary ?? "").slice(0, 500),
    counterEvidence: counterEvidence.trim().slice(0, 1000),
    rationale: typeof rationale === "string" ? rationale.trim().slice(0, 800) : "",
    sensitive: sensitive === true,
    commitSha: typeof commitSha === "string" && commitSha.trim() ? commitSha.trim() : null,
    baseSha: typeof baseSha === "string" && baseSha.trim() ? baseSha.trim() : null,
    changedFiles: Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()).slice(0, 60) : [],
    project: typeof project === "string" && project.trim() ? project.trim() : null,
    stepIndex: Number.isInteger(stepIndex) ? stepIndex : null,
    totalSteps: Number.isInteger(totalSteps) ? totalSteps : null,
    reviewTier: reviewTier ?? null,
    runMode: runMode ?? null,
    reportCardId: reportCardId ?? null,
    blockingIssues: Array.isArray(blockingIssues) ? blockingIssues.slice(0, 20) : [],
    status: "pending",
    filedAt: new Date().toISOString(),
    ruling: null,
    resumedAt: null,
    resumeOutcome: null,
    resumeCardId: null,
  };
  appeals.push(appeal);
  atomicJson(appealsPath(stateDir), appeals);
  return appeal;
}

export function getAppeal(stateDir, appealId) {
  return listAppeals(stateDir).find((a) => a.id === appealId) ?? null;
}

export function updateAppeal(stateDir, appealId, patch = {}) {
  const appeals = listAppeals(stateDir);
  const idx = appeals.findIndex((a) => a.id === appealId);
  if (idx < 0) throw Error(`找不到申诉单 ${appealId}`);
  const target = { ...appeals[idx], ...patch };
  appeals[idx] = target;
  atomicJson(appealsPath(stateDir), appeals);
  return target;
}

export function ruleAppeal({ stateDir, appealId, ruler = "chii", decision, reason = "" }) {
  const normalizedRuler = typeof ruler === "string" ? ruler.trim().toLowerCase() : "";
  if (normalizedRuler !== "chii" && normalizedRuler !== "jade") {
    throw Error("申诉只能由小叽（chii）或 Jade 裁决");
  }
  if (decision !== "uphold" && decision !== "overturn") {
    throw Error("裁决结果只能是 uphold（维持原判需修）或 overturn（采纳反证降级放行）");
  }
  const appeals = listAppeals(stateDir);
  const idx = appeals.findIndex((a) => a.id === appealId);
  if (idx < 0) throw Error(`找不到申诉单 ${appealId}`);
  const target = appeals[idx];
  target.status = decision === "uphold" ? "upheld" : "overturned";
  target.ruling = {
    ruler: normalizedRuler,
    decision,
    reason: typeof reason === "string" ? reason.trim().slice(0, 800) : "",
    ruledAt: new Date().toISOString(),
  };
  atomicJson(appealsPath(stateDir), appeals);
  return target;
}

/** 门铃唤醒（写 stateDir/dispatch-doorbell.json，唤醒小叽处理发布/申诉/接棒） */

/** 门铃唤醒（写 stateDir/dispatch-doorbell.json，唤醒小叽处理发布/申诉/接棒） */
export function ringDoorbell(stateDir, payload = {}) {
  if (!stateDir) throw Error("missing stateDir");
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const record = { at: Date.now(), ...payload };
  atomicJson(join(stateDir, "dispatch-doorbell.json"), record);
  return record;
}

/**
 * 日常直通真实发布队列与回执（空间发布只能由小叽经 artifact 流程触发）：
 * - 本地代码只写耐久发布请求到 workbench-publish-queue/ 并敲门铃唤醒小叽；
 * - 绝不假装已发布：状态保持 queued，直到小叽真实发布并写 workbench-publish-receipts/ 回执。
 */
