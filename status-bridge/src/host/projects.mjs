// pipeline-host 拆分（2026-12-21）：projects 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { DEFAULT_MILESTONE_INTERVAL, atomicJson } from "./io.mjs";
import { lockStepMap } from "./step-map.mjs";
import { determineRunMode } from "./tiering.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** 项目台账（新建项目 / 录入已有项目与当前步骤），与 step-maps/<slug>.json 保持同步。 */
export function projectsRegistryPath(stateDir) {
  return join(stateDir, "workbench-projects.json");
}

export function listProjects(stateDir) {
  if (!stateDir) return [];
  const p = projectsRegistryPath(stateDir);
  if (!existsSync(p)) return [];
  try {
    const parsed = JSON.parse(readFileSync(p, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getProject(stateDir, name) {
  const clean = typeof name === "string" ? name.trim() : "";
  if (!clean) return null;
  return listProjects(stateDir).find((p) => p.name === clean) ?? null;
}

export function registerProject({
  stateDir,
  id,
  name,
  repo = "",
  summary = "",
  origin = "new",
  runMode = "major-project",
  status = "active",
  steps = [],
  currentStep = 1,
  currentOwner = "chii",
  milestoneInterval = DEFAULT_MILESTONE_INTERVAL,
  mapVersion = "v1",
  overwrite = false,
}) {
  const cleanName = typeof name === "string" ? name.trim().slice(0, 60) : "";
  if (!cleanName) throw Error("项目名称不能为空");
  if (!["new", "imported"].includes(origin)) throw Error("项目来源只能是 new（新建）或 imported（已有录入）");
  if (!["active", "paused", "done"].includes(status)) throw Error("项目状态只能是 active、paused 或 done");
  if (!Array.isArray(steps) || steps.length === 0) throw Error("请至少填写 1 个步骤");
  const normalizedSteps = steps.map((s, i) => ({
    index: i + 1,
    id: typeof s?.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
    title: (typeof s === "string" ? s : String(s?.title ?? `第 ${i + 1} 步`)).trim().slice(0, 120),
    owner: typeof s?.owner === "string" ? s.owner.trim() : "",
  }));
  if (normalizedSteps.some((s) => !s.title)) throw Error("每个步骤都要有清晰的中文说明");
  const stepNum = Number.isInteger(currentStep) ? currentStep : Number(currentStep) || 1;
  if (stepNum < 1 || stepNum > normalizedSteps.length) {
    throw Error(`当前步骤必须在 1 到 ${normalizedSteps.length} 之间`);
  }
  const modeDecision = determineRunMode({
    runMode,
    isNewProject: origin === "new",
    totalSteps: normalizedSteps.length,
    hasStepMap: normalizedSteps.length > 1,
    spec: `${cleanName} ${summary}`,
  });
  const nowIso = new Date().toISOString();
  const projects = stateDir ? listProjects(stateDir) : [];
  const existingIdx = projects.findIndex((p) => p.name === cleanName);
  if (existingIdx >= 0 && !overwrite) {
    throw Error(`项目「${cleanName}」已经登记过了，如需调整请更新当前步骤。`);
  }
  const prev = existingIdx >= 0 ? projects[existingIdx] : null;
  const projectId =
    (typeof id === "string" && id.trim()) ||
    prev?.id ||
    "P-" + createHash("sha256").update(`${cleanName}:${Date.now()}`).digest("hex").slice(0, 10);

  const locked = lockStepMap({
    stateDir,
    project: cleanName,
    mapVersion,
    steps: normalizedSteps,
    milestoneInterval,
    currentStep: stepNum,
  });

  const record = {
    id: projectId,
    name: cleanName,
    repo: typeof repo === "string" ? repo.trim().slice(0, 160) : "",
    summary: typeof summary === "string" ? summary.trim().slice(0, 400) : "",
    origin,
    runMode: modeDecision.runMode,
    status,
    currentStep: locked.currentStep,
    totalSteps: locked.totalSteps,
    steps: locked.steps,
    currentOwner: typeof currentOwner === "string" && currentOwner.trim() ? currentOwner.trim().slice(0, 40) : "chii",
    milestoneInterval: locked.milestoneInterval,
    completedSinceMilestone: locked.completedSinceMilestone,
    milestonePendingApproval: locked.milestonePendingApproval,
    mapVersion: locked.mapVersion,
    createdAt: prev?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  if (stateDir) {
    mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    if (existingIdx >= 0) projects[existingIdx] = record;
    else projects.push(record);
    atomicJson(projectsRegistryPath(stateDir), projects);
  }
  return record;
}

export function updateProjectProgress({
  stateDir,
  name,
  currentStep,
  status,
  currentOwner,
  summary,
  repo,
  steps,
  clearMilestonePending = false,
}) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName) throw Error("请指定项目名称");
  const projects = listProjects(stateDir);
  const idx = projects.findIndex((p) => p.name === cleanName);
  if (idx < 0) throw Error(`找不到已登记的项目「${cleanName}」`);
  const target = { ...projects[idx] };
  const nextSteps = Array.isArray(steps) && steps.length > 0
    ? steps.map((s, i) => ({
      index: i + 1,
      id: typeof s?.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
      title: (typeof s === "string" ? s : String(s?.title ?? `第 ${i + 1} 步`)).trim().slice(0, 120),
      owner: typeof s?.owner === "string" ? s.owner.trim() : "",
    }))
    : target.steps;
  const nextStep = currentStep !== undefined
    ? Number(currentStep)
    : Math.min(target.currentStep, nextSteps.length);
  if (!Number.isInteger(nextStep) || nextStep < 1 || nextStep > nextSteps.length) {
    throw Error(`当前步骤必须在 1 到 ${nextSteps.length} 之间`);
  }
  if (status !== undefined) {
    if (!["active", "paused", "done"].includes(status)) throw Error("项目状态只能是 active、paused 或 done");
    target.status = status;
  }
  if (currentOwner !== undefined && typeof currentOwner === "string" && currentOwner.trim()) {
    target.currentOwner = currentOwner.trim().slice(0, 40);
  }
  if (summary !== undefined) target.summary = String(summary).trim().slice(0, 400);
  if (repo !== undefined) target.repo = String(repo).trim().slice(0, 160);

  const nowIso = new Date().toISOString();
  const locked = lockStepMap({
    stateDir,
    project: cleanName,
    mapVersion: target.mapVersion || "v1",
    steps: nextSteps,
    milestoneInterval: target.milestoneInterval || DEFAULT_MILESTONE_INTERVAL,
    currentStep: nextStep,
    completedSinceMilestone: clearMilestonePending ? 0 : (target.completedSinceMilestone ?? 0),
    milestonePendingApproval: clearMilestonePending ? false : (target.milestonePendingApproval === true),
  });

  target.steps = locked.steps;
  target.totalSteps = locked.totalSteps;
  target.currentStep = locked.currentStep;
  target.completedSinceMilestone = locked.completedSinceMilestone;
  target.milestonePendingApproval = locked.milestonePendingApproval;
  target.updatedAt = nowIso;

  projects[idx] = target;
  atomicJson(projectsRegistryPath(stateDir), projects);
  return target;
}
