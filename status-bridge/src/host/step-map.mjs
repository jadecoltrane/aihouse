// pipeline-host 拆分（2026-12-21）：step-map 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { DEFAULT_MILESTONE_INTERVAL, atomicJson } from "./io.mjs";
import { listProjects, projectsRegistryPath } from "./projects.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** 锁死步骤地图 + 里程碑门禁 */
function stepMapPath(stateDir, project = "default") {
  const slug = String(project || "default").replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "_").slice(0, 48);
  return join(stateDir, "step-maps", `${slug}.json`);
}

function hashSteps(steps) {
  return createHash("sha256").update(JSON.stringify(steps.map((s) => ({ id: s.id, title: s.title, owner: s.owner ?? "" })))).digest("hex").slice(0, 16);
}

export function isHumanOwner(owner) {
  if (typeof owner !== "string") return false;
  const norm = owner.trim().toLowerCase();
  return norm === "我" || norm === "jade" || norm === "主人";
}

const STEP_OWNER_RX = /@(GPT|Gemini|Grok|Claude|Chii|小叽|我)(?=$|[\s，。、；：！？,.;:!?)）\]】])/i;

const STEP_OWNER_RX_G = /@(GPT|Gemini|Grok|Claude|Chii|小叽|我)(?=$|[\s，。、；：！？,.;:!?)）\]】])/gi;

export function parseStepsMarkdown(mdText) {
  if (typeof mdText !== "string") return [];
  const steps = [];
  for (const line of mdText.split("\n")) {
    const m = /^\s*(?:[-*]\s+\[[ xX]\]\s+|\d+[.)、]\s+(?:\[[ xX]\]\s+)?)(.+)$/.exec(line);
    if (!m?.[1]) continue;
    const raw = m[1].trim();
    const ownerMatch = raw.match(STEP_OWNER_RX);
    const title = raw.replace(STEP_OWNER_RX_G, "").trim() || raw;
    steps.push({
      index: steps.length + 1,
      id: `S${steps.length + 1}`,
      title: title.slice(0, 120),
      owner: ownerMatch ? ownerMatch[1] : "",
    });
  }
  return steps;
}

export function lockStepMap({
  stateDir,
  project = "粉色别墅",
  mapVersion = "v1",
  steps = [],
  milestoneInterval = DEFAULT_MILESTONE_INTERVAL,
  currentStep = 1,
  completedSteps = null,
  completedSinceMilestone = 0,
  milestonePendingApproval = false,
}) {
  if (!Array.isArray(steps) || steps.length === 0) throw Error("步骤地图至少需要 1 个步骤");
  if (!Number.isInteger(milestoneInterval) || milestoneInterval < 1 || milestoneInterval > 6) {
    throw Error("milestoneInterval 建议为 3 或 4（允许 1–6）");
  }
  const normalized = steps.map((s, i) => ({
    index: i + 1,
    id: typeof s?.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
    title: typeof s === "string" ? s.trim().slice(0, 120) : String(s?.title ?? `第 ${i + 1} 步`).trim().slice(0, 120),
    owner: typeof s?.owner === "string" ? s.owner.trim() : "",
  }));
  const clampedStep = Number.isInteger(currentStep)
    ? Math.max(1, Math.min(normalized.length, currentStep))
    : 1;
  const nowIso = new Date().toISOString();
  const initialCompleted = Array.isArray(completedSteps)
    ? completedSteps
    : clampedStep > 1
      ? normalized.slice(0, clampedStep - 1).map((s) => ({
        stepIndex: s.index,
        title: s.title,
        summary: "已有进度（录入时已完成）",
        completedAt: nowIso,
        imported: true,
      }))
      : [];
  const record = {
    project,
    mapVersion: String(mapVersion),
    locked: true,
    lockedAt: nowIso,
    updatedAt: nowIso,
    totalSteps: normalized.length,
    currentStep: clampedStep,
    completedSteps: initialCompleted,
    completedSinceMilestone: Number.isInteger(completedSinceMilestone) && completedSinceMilestone >= 0 ? completedSinceMilestone : 0,
    milestoneInterval,
    milestonePendingApproval: milestonePendingApproval === true,
    stepMapHash: hashSteps(normalized),
    steps: normalized,
  };
  if (stateDir) {
    const p = stepMapPath(stateDir, project);
    mkdirSync(join(stateDir, "step-maps"), { recursive: true, mode: 0o700 });
    atomicJson(p, record);
  }
  return record;
}

export function loadStepMap(stateDir, project = "粉色别墅") {
  if (!stateDir) return null;
  const p = stepMapPath(stateDir, project);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

export function validateStepExecution({
  stepMap,
  requestedStepIndex,
  requestedStepId,
  requestedSteps,
  mapVersion,
}) {
  if (!stepMap) return { ok: true, reasonType: null, reason: null };
  if (mapVersion !== undefined && String(mapVersion) !== String(stepMap.mapVersion)) {
    return {
      ok: false,
      reasonType: "step-map-drift",
      reason: `当前步骤地图版本不对（锁定的是 ${stepMap.mapVersion}，请求的是 ${mapVersion}），不能擅自改道，请先发申请卡等 Jade 拍板。`,
    };
  }
  if (Array.isArray(requestedSteps)) {
    const norm = requestedSteps.map((s, i) => ({
      id: typeof s?.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
      title: typeof s === "string" ? s.trim().slice(0, 120) : String(s?.title ?? `第 ${i + 1} 步`).trim().slice(0, 120),
      owner: typeof s?.owner === "string" ? s.owner.trim() : "",
    }));
    if (norm.length !== stepMap.totalSteps || hashSteps(norm) !== stepMap.stepMapHash) {
      return {
        ok: false,
        reasonType: "step-map-drift",
        reason: "步骤地图已被改动（加步、删步或改道），开工后禁止私自改路线，已停在原步，请先发申请卡等 Jade 拍板。",
      };
    }
  }
  if (stepMap.finished) {
    return { ok: false, reasonType: "step-overflow", reason: "项目已完成，不能重复执行最后一步。" };
  }
  if (stepMap.milestonePendingApproval === true) {
    return {
      ok: false,
      reasonType: "milestone-unreported",
      reason: `已经推进满 ${stepMap.milestoneInterval} 步到达里程碑，还没有发里程碑汇报卡等 Jade 看过拍板，不能继续往下跑。`,
    };
  }
  if (Number.isInteger(requestedStepIndex)) {
    if (requestedStepIndex > stepMap.totalSteps) {
      return {
        ok: false,
        reasonType: "step-overflow",
        reason: `请求执行第 ${requestedStepIndex} 步，超出了锁定地图的总步数（共 ${stepMap.totalSteps} 步），已强制暂停。`,
      };
    }
    if (requestedStepIndex !== stepMap.currentStep) {
      return {
        ok: false,
        reasonType: "step-map-drift",
        reason: `当前锁定在地图第 ${stepMap.currentStep} 步，禁止私自跳到第 ${requestedStepIndex} 步；确需改道请先发申请卡等 Jade 拍板。`,
      };
    }
  }
  if (requestedStepId) {
    const expected = stepMap.steps[stepMap.currentStep - 1];
    if (expected && expected.id !== requestedStepId) {
      return {
        ok: false,
        reasonType: "step-map-drift",
        reason: `当前应执行「${expected.title}」，不能擅自切换到其他步骤，已停在原步等拍板。`,
      };
    }
  }
  return { ok: true, reasonType: null, reason: null };
}

export function checkMilestoneGate({
  completedSinceMilestone = 0,
  milestoneInterval = DEFAULT_MILESTONE_INTERVAL,
  milestoneReported = false,
  milestoneApproved = false,
} = {}) {
  const interval = Number.isInteger(milestoneInterval) && milestoneInterval >= 1 ? milestoneInterval : DEFAULT_MILESTONE_INTERVAL;
  const reached = completedSinceMilestone >= interval;
  const mustReport = reached && !milestoneReported;
  const blockedContinue = reached && !milestoneApproved;
  return {
    reached,
    mustReport,
    blockedContinue,
    completedSinceMilestone,
    milestoneInterval: interval,
  };
}

// Preview the checkpoint without modifying the durable map. Its exact starting
// version travels in the private card context, never in the public report.

// Preview the checkpoint without modifying the durable map. Its exact starting
// version travels in the private card context, never in the public report.
export function previewStep(map, completedStep, summary) {
  if (!map || map.currentStep !== completedStep || !map.steps[completedStep - 1] ||
      map.milestonePendingApproval || map.completedSteps.some(s => s.stepIndex === completedStep)) {
    throw Error("步骤已经变化或正在等确认，请重新核对");
  }
  const pendingStep = {
    project: map.project, completedStep, summary: String(summary ?? "").slice(0, 200),
    version: map.mapVersion, hash: map.stepMapHash, updatedAt: map.updatedAt,
  };
  return { pendingStep, preview: applyProgress(structuredClone(map), pendingStep) };
}

function applyProgress(map, { completedStep, summary = "", milestoneApproved = false }) {
  if (Number.isInteger(completedStep) && completedStep === map.currentStep) {
    map.completedSteps.push({
      stepIndex: completedStep,
      title: map.steps[completedStep - 1]?.title ?? `第 ${completedStep} 步`,
      summary: String(summary || "").slice(0, 200),
      completedAt: new Date().toISOString(),
    });
    map.completedSinceMilestone += 1;
    if (map.currentStep < map.totalSteps) {
      map.currentStep += 1;
    }
    if (map.completedSinceMilestone >= map.milestoneInterval) {
      map.milestonePendingApproval = true;
    }
  }
  if (milestoneApproved) {
    map.milestonePendingApproval = false;
    map.completedSinceMilestone = 0;
  }
  if (!map.milestonePendingApproval && map.completedSteps.some(s => s.stepIndex === map.totalSteps)) {
    map.finished = true;
  }
  return map;
}

export function advanceStepMap(stateDir, project, change = {}) {
  const map = loadStepMap(stateDir, project);
  if (!map) return null;
  applyProgress(map, change);
  map.updatedAt = new Date(Math.max(Date.now(), (Date.parse(map.updatedAt) || 0) + 1)).toISOString();
  atomicJson(stepMapPath(stateDir, project), map);
  // 同步项目台账里的当前步与里程碑门禁，确保工作台 GPS 实时看到最新一步。
  try {
    const projects = listProjects(stateDir);
    const hit = projects.find((p) => p.name === project);
    if (hit) {
      if (map.finished) hit.status = "done";
      hit.currentStep = map.currentStep;
      hit.totalSteps = map.totalSteps;
      hit.completedSinceMilestone = map.completedSinceMilestone;
      hit.milestonePendingApproval = map.milestonePendingApproval === true;
      hit.updatedAt = map.updatedAt;
      atomicJson(projectsRegistryPath(stateDir), projects);
    }
  } catch {
    /* best-effort sync */
  }
  return map;
}

/** 项目台账（新建项目 / 录入已有项目与当前步骤），与 step-maps/<slug>.json 保持同步。 */
