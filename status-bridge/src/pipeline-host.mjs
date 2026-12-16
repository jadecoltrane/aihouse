// Host-only operations. No rollback, no shell interpolation, no automatic next card.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, statSync, realpathSync, unlinkSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { configuredArgv, memberEnv, createCliAdapter } from "./member-adapter.mjs";

export const repoRoot = process.env.AIHOUSE_REPO_ROOT || fileURLToPath(new URL("../../", import.meta.url));
export const stateRoot = fileURLToPath(new URL("../state/", import.meta.url));
export const jargon = /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修|校验未过|停机/i;
const privatePath = /(?:\.aihouse[\\/]+runs|screenshot(?:Path)?|data:image\/|https?:\/\/|\b[\w.-]+\.(?:png|jpe?g|webp|tsx?|mjs|json)\b)/i;
export const plain = (s, fallback, max=500) => typeof s === "string" && s.trim() && !jargon.test(s) && !privatePath.test(s) ? s.trim().slice(0,max) : fallback;
export function atomicJson(path, value) {
  const tmp = path + "." + process.pid + "." + Math.random().toString(36).slice(2) + ".tmp";
  writeFileSync(tmp, JSON.stringify(value,null,2)+"\n", {mode:0o600});
  renameSync(tmp,path);
}
export function safeId(id) {
  if (typeof id !== "string" || !/^W-[a-zA-Z0-9-]{1,76}$/.test(id)) throw Error("invalid card ID");
  return id;
}
export function loadContext(stateDir,id) {
  safeId(id);
  const own=join(stateDir,"workbench-card-context",id+".json");
  if(existsSync(own)) return JSON.parse(readFileSync(own,"utf8"));
  const legacy=join(stateDir,"workbench-cards-meta.json");
  return existsSync(legacy)?JSON.parse(readFileSync(legacy,"utf8"))[id]:undefined;
}
export function saveContext(stateDir,id,context) {
  const dir=join(stateDir,"workbench-card-context");
  mkdirSync(dir,{recursive:true,mode:0o700});
  atomicJson(join(dir,safeId(id)+".json"),context);
}
export function runId(cardId,seq) {
  return createHash("sha256").update(safeId(cardId)+":"+String(seq)).digest("hex").slice(0,32);
}
export function claim(stateDir,event) {
  const dir=join(stateDir,"workbench-run-claims");
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=join(dir,runId(event.cardId,event.seq)+".json");
  const lock=join(stateDir,"workbench-pipeline.lock");
  if(existsSync(path))return {action:"already-claimed"};
  try {writeFileSync(lock,JSON.stringify({pid:process.pid,cardId:event.cardId,seq:event.seq}),{flag:"wx",mode:0o600});}
  catch(e){if(e.code==="EEXIST")return {action:"busy"};throw e;}
  try {writeFileSync(path,JSON.stringify({cardId:event.cardId,seq:event.seq,status:"running",at:Date.now()}),{flag:"wx",mode:0o600});}
  catch(e){unlinkSync(lock);if(e.code==="EEXIST")return {action:"already-claimed"};throw e;}
  return {finish(status){try{atomicJson(path,{cardId:event.cardId,seq:event.seq,status,at:Date.now()});}finally{unlinkSync(lock);}}};
}
export function command(argv,{cwd=repoRoot,env=memberEnv(),timeout=300000}={}) {
  if(!Array.isArray(argv)||!argv.length||argv.some(x=>typeof x!=="string"||!x||x.includes("\0")))throw Error("invalid command argv");
  return new Promise(resolveResult=>{
    let log="",done=false;
    const child=spawn(argv[0],argv.slice(1),{cwd,env,stdio:["ignore","pipe","pipe"],detached:true});
    const append=c=>{log=(log+c.toString()).slice(-12000);};
    child.stdout.on("data",append);child.stderr.on("data",append);
    const finish=passed=>{if(done)return;done=true;clearTimeout(timer);resolveResult({passed,log});};
    const timer=setTimeout(()=>{try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}finish(false);},timeout);
    child.once("error",e=>{append(String(e));finish(false);});
    child.once("close",code=>finish(code===0));
  });
}
export const appearanceStandard = "docs/plan/anti-whack-a-mole.md";
export const DEFAULT_BLAST_RADIUS_MAX_FILES = 5;
export const DEFAULT_STEP_TIMEOUT_MS = 15 * 60 * 1000;
export const DEFAULT_MILESTONE_INTERVAL = 3;
export const CLI_MEMBERS = ["gpt-astra", "gemini", "grok"];
export const WEB_MEMBERS = ["gpt-chat", "gemini-web"];
export const WEB_FALLBACK = { "gpt-chat": "gpt-astra", "gemini-web": "gemini" };

export const TIER_ORDER = { L0: 0, L1: 1, L2: 2 };
export const DEFAULT_SENSITIVE_POLICY = {
  pathPatterns: [
    /^server\/src\/privileged\.ts$/,
    /^server\/src\/workbench\.ts$/,
    /^server\/src\/actions\.ts$/,
    /^server\/src\/schema\.ts$/,
    /^server\/src\/project-auth/,
    /^server\/src\/debate-git/,
    /^drizzle\//,
    /^status-bridge\/src\/pipeline-runner\.mjs$/,
    /^status-bridge\/src\/pipeline-host\.mjs$/,
    /^status-bridge\/src\/workbench-decisions\.mjs$/,
    /^status-bridge\/src\/server\.js$/,
    /^status-bridge\/scripts\/pipeline\.mjs$/,
    /^package\.json$/,
    /^space\.json$/,
    /^WORKFLOW\.md$/,
    /^AGENTS\.md$/,
    /^client\/src\/house\/villaConfig\.ts$/,
    /^client\/src\/house\/architectureMounts\.ts$/,
    /(?:^|\/)(?:secrets?|\.env|[^/]*\.(?:pem|key))(?:\.|$)/i,
  ],
  specPattern: /权限|拍板|特权|密钥|凭据|token|secret|publish|发布|schema|数据库|迁移|数据结构|表结构|状态桥|分发|流程引擎|护栏|回滚|架构|重构|协议变更/i,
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
    status: "pending",
    filedAt: new Date().toISOString(),
    ruling: null,
  };
  appeals.push(appeal);
  atomicJson(appealsPath(stateDir), appeals);
  return appeal;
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

/** 锁死步骤地图 + 里程碑门禁 */
function stepMapPath(stateDir, project = "default") {
  const slug = String(project || "default").replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "_").slice(0, 48);
  return join(stateDir, "step-maps", `${slug}.json`);
}

function hashSteps(steps) {
  return createHash("sha256").update(JSON.stringify(steps.map((s) => ({ id: s.id, title: s.title, owner: s.owner ?? "" })))).digest("hex").slice(0, 16);
}

export function parseStepsMarkdown(mdText) {
  if (typeof mdText !== "string") return [];
  const steps = [];
  for (const line of mdText.split("\n")) {
    const m = /^\s*(?:[-*]\s+\[[ xX]\]\s+|\d+[.)、]\s+)(.+)$/.exec(line);
    if (!m?.[1]) continue;
    const raw = m[1].trim();
    const ownerMatch = raw.match(/@(GPT|Gemini|Grok|Claude|Chii|小叽|我)\b/i);
    const title = raw.replace(/@(GPT|Gemini|Grok|Claude|Chii|小叽|我)\b/gi, "").trim() || raw;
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
  const record = {
    project,
    mapVersion: String(mapVersion),
    locked: true,
    lockedAt: new Date().toISOString(),
    totalSteps: normalized.length,
    currentStep: 1,
    completedSteps: [],
    completedSinceMilestone: 0,
    milestoneInterval,
    milestonePendingApproval: false,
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

export function advanceStepMap(stateDir, project, { completedStep, summary = "", milestoneApproved = false } = {}) {
  const map = loadStepMap(stateDir, project);
  if (!map) return null;
  if (milestoneApproved) {
    map.milestonePendingApproval = false;
    map.completedSinceMilestone = 0;
  }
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
  atomicJson(stepMapPath(stateDir, project), map);
  return map;
}

export function memberFamily(m) {
  if (m === "gpt-chat" || m === "gpt-astra") return "gpt";
  if (m === "gemini" || m === "gemini-web") return "gemini";
  return m;
}

export function isQuotaBlocked(member, env = process.env, now = Date.now()) {
  if (member !== "gpt-astra") return false;
  const until = env.AIHOUSE_GPT_ASTRA_QUOTA_UNTIL;
  if (!until) return false;
  const ts = Date.parse(until);
  return Number.isFinite(ts) && now < ts;
}

function hasConfiguredCli(member, env = process.env) {
  try {
    configuredArgv("ROUND_TABLE_CLI_" + member.toUpperCase().replaceAll("-", "_"), env);
    return true;
  } catch {
    return false;
  }
}

/**
 * 角色分层与自动降级：高频强循环优先命令行成员；若配置了网页成员，
 * 自动尝试同角色命令行备胎（满足不同模型家族 + 未触额度上限 + 已配 CLI），
 * 备胎不可用时立刻返回失败原因，绝不死等浏览器。
 */
export function resolveAutoMember({ member, otherMember, env = process.env, now = Date.now(), requireConfiguredCli = true }) {
  if (CLI_MEMBERS.includes(member)) {
    if (isQuotaBlocked(member, env, now)) {
      return { ok: false, reason: "quota", message: `${member} 当前额度冷却中，未自动启动，请转交网页成员或改派其他成员。` };
    }
    if (requireConfiguredCli && !hasConfiguredCli(member, env)) {
      return { ok: false, reason: "unconfigured", message: `${member} 未配置本机命令行通道，请先配置或改派其他成员。` };
    }
    return { ok: true, resolved: member, degradedFrom: null };
  }
  if (WEB_MEMBERS.includes(member)) {
    const fallback = WEB_FALLBACK[member];
    if (
      fallback &&
      (!otherMember || memberFamily(fallback) !== memberFamily(otherMember)) &&
      !isQuotaBlocked(fallback, env, now) &&
      (!requireConfiguredCli || hasConfiguredCli(fallback, env))
    ) {
      return { ok: true, resolved: fallback, degradedFrom: member };
    }
    return {
      ok: false,
      reason: "web-no-fallback",
      message: `${member} 是网页成员，不能自动拉起，且当前没有可用的命令行备胎；已停下保现场，请由小叽经浏览器手动交接。`,
    };
  }
  return { ok: false, reason: "unknown-member", message: `未知成员：${member}` };
}

export function sanitizeTradeoffs(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => typeof x === "string" && x.trim())
    .map((x) => x.trim().slice(0, 200))
    .slice(0, 8);
}

export function sanitizeDeferredSiblings(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => typeof x === "string" && x.trim())
    .map((x) => x.trim().slice(0, 300))
    .slice(0, 20);
}

export function extractRelevantRules({ cwd = repoRoot, rubric = "", maxRules = 8 } = {}) {
  const rules = [];
  for (const rel of ["docs/RULES.md", ".aihouse/RUBRIC.json"]) {
    const p = join(cwd, rel);
    if (!existsSync(p)) continue;
    try {
      const raw = readFileSync(p, "utf8");
      if (rel.endsWith(".json")) {
        const parsed = JSON.parse(raw);
        for (const item of Array.isArray(parsed?.checks) ? parsed.checks : []) {
          const text = typeof item?.check === "string" ? item.check.trim() : "";
          if (text) rules.push(`[${item.id ?? "rule"}] ${text.slice(0, 180)}`);
        }
      } else {
        for (const line of raw.split("\n")) {
          const m = /^\s*(?:\d+[.)、]|[-*])\s+(.+)$/.exec(line);
          if (m?.[1]) rules.push(m[1].trim().slice(0, 180));
        }
      }
    } catch {
      /* ignore unreadable optional rule files */
    }
  }
  if (typeof rubric === "string" && rubric.trim() && !rules.length) {
    rules.push(rubric.trim().slice(0, 400));
  }
  return [...new Set(rules)].slice(0, maxRules);
}

export function buildReviewHandoff({ spec = "", changedFiles = [], tradeoffs = [], relevantRules = [] } = {}) {
  return {
    goal: typeof spec === "string" ? spec.trim().slice(0, 1000) : "",
    changedFiles: Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()).slice(0, 60) : [],
    tradeoffs: sanitizeTradeoffs(tradeoffs),
    relevantRules: Array.isArray(relevantRules) ? relevantRules.filter((r) => typeof r === "string" && r.trim()).slice(0, 12) : [],
  };
}

export function checkBlastRadius({ changedFiles = [], maxFiles = DEFAULT_BLAST_RADIUS_MAX_FILES, allowedDirs } = {}) {
  const files = Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()) : [];
  const limit = Number.isInteger(maxFiles) && maxFiles >= 1 ? maxFiles : DEFAULT_BLAST_RADIUS_MAX_FILES;
  const dirs = Array.isArray(allowedDirs) ? allowedDirs.filter((d) => typeof d === "string" && d.trim()).map((d) => d.replace(/\/+$/, "")) : [];
  const outOfScopeFiles = dirs.length
    ? files.filter((f) => !dirs.some((d) => f === d || f.startsWith(d + "/")))
    : [];
  const overFileLimit = files.length > limit;
  const ok = !overFileLimit && outOfScopeFiles.length === 0;
  const reasons = [];
  if (overFileLimit) reasons.push(`单轮改动了 ${files.length} 个文件，超过上限（${limit} 个）`);
  if (outOfScopeFiles.length) reasons.push(`改到了允许目录之外的文件（${outOfScopeFiles.length} 个）`);
  return { ok, count: files.length, maxFiles: limit, outOfScopeFiles, reason: reasons.join("；") };
}

const ARCH_FILE_PATTERNS = [
  /^server\/src\/schema\.ts$/,
  /^drizzle\//,
  /^server\/src\/privileged\.ts$/,
  /^package\.json$/,
  /^status-bridge\/src\/server\.js$/,
  /^client\/src\/house\/villaConfig\.ts$/,
  /^client\/src\/house\/architectureMounts\.ts$/,
];
const ARCH_SPEC_PATTERN = /数据结构|表结构|数据库|迁移|架构|schema|migration|重构|协议变更/i;

export function evaluateFastTrack({ changedFiles = [], spec = "", maxFiles = 3 } = {}) {
  const files = Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()) : [];
  const reasons = [];
  if (files.length > maxFiles) {
    reasons.push(`改动文件数（${files.length} 个）超过直通车上限（${maxFiles} 个）`);
  }
  const archFiles = files.filter((f) => ARCH_FILE_PATTERNS.some((rx) => rx.test(f)));
  if (archFiles.length) {
    reasons.push(`涉及核心数据结构或架构文件（${archFiles.length} 个）`);
  }
  if (typeof spec === "string" && ARCH_SPEC_PATTERN.test(spec)) {
    reasons.push("需求涉及数据结构或架构调整");
  }
  return { allowed: reasons.length === 0, upgradeRequired: reasons.length > 0, reasons };
}

export function checkWriteLock(stateDir) {
  const lockPath = join(stateDir, "workbench-pipeline.lock");
  if (!existsSync(lockPath)) return { locked: false, holder: null, pidAlive: false };
  let holder = null;
  let pidAlive = false;
  try {
    holder = JSON.parse(readFileSync(lockPath, "utf8"));
    if (Number.isInteger(holder?.pid) && holder.pid > 0) {
      try {
        process.kill(holder.pid, 0);
        pidAlive = true;
      } catch {
        pidAlive = false;
      }
    }
  } catch {
    holder = null;
  }
  return { locked: true, holder, pidAlive };
}

export function checkDocSync({ cwd = repoRoot, changedFiles = [] } = {}) {
  const files = Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string") : [];
  const reminders = [];
  const touchedDocs = new Set(files.filter((f) => /^(?:WORKFLOW\.md|AGENTS\.md|docs\/(?:PLAN|RULES|STEPS)\.md)$/.test(f)));
  const touchedWorkflowOrBridge = files.some((f) => /^(?:status-bridge\/src\/|server\/src\/workbench\.ts|server\/src\/schema\.ts)/.test(f));
  if (touchedWorkflowOrBridge && touchedDocs.size === 0) {
    reminders.push("这轮动了工作流或工作台逻辑，记得顺手核对规则文档和步骤文档是否需要同步。");
  }
  let rulesCount = 0;
  let rulesOverCap = false;
  const rulesPath = join(cwd, "docs", "RULES.md");
  if (existsSync(rulesPath)) {
    try {
      const lines = readFileSync(rulesPath, "utf8").split("\n");
      rulesCount = lines.filter((l) => /^\s*(?:\d+[.)、]|[-*])\s+\S/.test(l)).length;
      if (rulesCount > 20) {
        rulesOverCap = true;
        reminders.push(`当前规矩文档已有 ${rulesCount} 条，超过 20 条上限，建议先合并清理旧规矩。`);
      }
    } catch {
      /* ignore */
    }
  }
  return { docSyncNeeded: reminders.length > 0, reminders, rulesCount, rulesOverCap };
}

export function writeHeartbeat(stateDir, data) {
  if (!stateDir) return;
  try {
    mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    atomicJson(join(stateDir, "workbench-heartbeat.json"), {
      active: true,
      updatedAt: Date.now(),
      ...data,
    });
  } catch {
    /* heartbeat is best-effort telemetry only */
  }
}

export function clearHeartbeat(stateDir) {
  if (!stateDir) return;
  try {
    const p = join(stateDir, "workbench-heartbeat.json");
    if (existsSync(p)) unlinkSync(p);
  } catch {
    /* ignore */
  }
}

const appearanceWords = /夜景|夜色|亮度|偏亮|偏暗|太亮|太暗|灯光|照明|材质|反光|饱和[度]?|色调|颜色|色温|压暗|调亮|调暗|\b(?:night|lighting|material|brightness|gloss|saturation|color|colour)\b/i;
export function appearancePolicy(context) {
  const explicit = typeof context.appearanceFamily==="string"?[context.appearanceFamily]:context.appearanceFamily;
  const families=(Array.isArray(explicit)?explicit:[]).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim());
  if(!families.length&&!appearanceWords.test([context.title,context.spec,context.directionNote].join(" ")))return null;
  const maxChangedFiles = Number.isInteger(context.maxChangedFiles) && context.maxChangedFiles >= 1 ? context.maxChangedFiles : DEFAULT_BLAST_RADIUS_MAX_FILES;
  return {standard:appearanceStandard, families, maxChangedFiles,
    scope:`先跨层扫同用途、同材质、同时段的物件；列共享参数、核对范围、授权里要改的内容及有理由的例外。单次连带修改不超过 ${maxChangedFiles} 个文件，跨模块同类隐患只记进 deferredSiblings 待办、不在本轮动刀。查全屋不等于改全屋；其他几何、既有成果和未受影响时段不变。`,
    reviewOrder:["overhead","nightOverhead","eyeLevel","nightEyeLevel"]};
}
export function validAppearanceSweep(sweep) {
  const bounded=(x)=>typeof x==="string"&&x.trim().length>0&&x.length<=800;
  return !!sweep&&bounded(sweep.reference)&&bounded(sweep.sharedControl)
    &&Array.isArray(sweep.inspected)&&sweep.inspected.length>=2&&sweep.inspected.length<=30
    &&sweep.inspected.every(bounded)&&new Set(sweep.inspected.map(x=>x.trim())).size>=2
    &&Array.isArray(sweep.exceptions)&&sweep.exceptions.length<=20&&sweep.exceptions.every(bounded);
}
export function assertContext(context) {
  if(!context || typeof context.spec!=="string" || !context.spec.trim()) throw Error("missing construction spec");
  if(context.appearanceFamily!==undefined){
    const f=typeof context.appearanceFamily==="string"?[context.appearanceFamily]:context.appearanceFamily;
    if(context.visual!==true||!Array.isArray(f)||!f.length||f.length>8||f.some(v=>typeof v!=="string"||!v.trim()||v.length>100))
      throw Error("appearanceFamily requires bounded names and visual=true");
  }
  const members=[...CLI_MEMBERS,...WEB_MEMBERS];
  const tierInfo = determineReviewTier({
    mode: context.mode ?? "formal",
    plannedFiles: context.plannedFiles,
    spec: context.spec,
    visual: context.visual === true,
    requestedTier: context.reviewTier ?? null,
    lockedTier: context.lockedReviewTier ?? null,
    downgradeApprovedBy: context.downgradeApprovedBy ?? null,
    sensitivePolicy: context.sensitivePolicy,
  });
  if (tierInfo.downgradeBlocked) throw Error(tierInfo.downgradeReason);
  if(!members.includes(context.builder)) throw Error("invalid builder");
  if(tierInfo.tier === "L2") {
    if(!members.includes(context.reviewer)||memberFamily(context.builder)===memberFamily(context.reviewer))
      throw Error("L2 requires builder and reviewer from different model families");
  } else if (tierInfo.tier === "L1") {
    if(context.reviewer && !members.includes(context.reviewer)) throw Error("invalid reviewer");
  }
  if(!Array.isArray(context.verifyCmd)||!context.verifyCmd.length)throw Error("verifyCmd required");
  if(context.screenshotCmd!==undefined&&(!Array.isArray(context.screenshotCmd)||!context.screenshotCmd.length))throw Error("invalid screenshotCmd");
  if(context.maxIters!==undefined&&(!Number.isInteger(context.maxIters)||context.maxIters<1||context.maxIters>3))throw Error("maxIters must be 1–3");
  if(context.maxChangedFiles!==undefined&&(!Number.isInteger(context.maxChangedFiles)||context.maxChangedFiles<1||context.maxChangedFiles>20))throw Error("maxChangedFiles must be 1–20");
  if(context.mode!==undefined&&!["formal","internal","fast-track"].includes(context.mode))throw Error("mode must be formal, internal or fast-track");
  if(context.milestoneInterval!==undefined&&(!Number.isInteger(context.milestoneInterval)||context.milestoneInterval<1||context.milestoneInterval>6))throw Error("milestoneInterval must be 1–6");
}
export function memberCaller(member,cwd=repoRoot,{timeoutMs}={}) {
  const argv=configuredArgv("ROUND_TABLE_CLI_"+member.toUpperCase().replaceAll("-","_"));
  const adapter=createCliAdapter({argv,env:memberEnv(),mode:"json",cwd});
  const stepMs=Number.isFinite(timeoutMs)&&timeoutMs>=5000?timeoutMs:(Number(process.env.AIHOUSE_STEP_TIMEOUT_MS)||DEFAULT_STEP_TIMEOUT_MS);
  return packet=>adapter.dispatch({packet,deadline:Date.now()+stepMs});
}
export async function syncMain(cwd=repoRoot,run=command) {
  const git=async (...args)=>{const r=await run(["git",...args],{cwd});if(!r.passed)throw Error("git preflight failed: "+args[0]);return r.log.trim();};
  if(await git("branch","--show-current")!=="main")throw Error("pipeline requires main");
  if(await git("status","--porcelain"))throw Error("working tree not clean; preserve it and stop");
  await git("pull","--ff-only","origin","main");
  return git("rev-parse","HEAD");
}
export async function translateDirection({context,note,id,cwd=repoRoot,call=memberCaller}) {
  if(typeof note!=="string"||!note.trim())throw Error("redirect requires Jade's note");
  const rubricPath=join(cwd,".aihouse","RUBRIC.json");
  const rubric=JSON.parse(readFileSync(rubricPath,"utf8"));
  if(!Array.isArray(rubric.checks))throw Error("invalid rubric");
  const translated=await call(context.translator??context.reviewer,cwd)({kind:"pipeline-direction",note,previousSpec:context.spec,rubric,
    appearancePolicy:appearancePolicy({...context,directionNote:note}),
    instruction:"把 Jade 原话翻译为施工单 spec（范围、禁止改动、验收标准）和审美检查项 checks。涉及光色材质时，列同类检查范围、共用设置和有理由的例外；区分检查与改动，不扩大授权。只回 JSON {spec,checks}。不自行施工、不改文件、不编造喜好。"});
  if(typeof translated.spec!=="string"||!translated.spec.trim()||!Array.isArray(translated.checks)||!translated.checks.length||translated.checks.length>10||translated.checks.some(c=>typeof c!=="string"||!c.trim()||c.length>800))throw Error("invalid direction translation");
  for(const [i,check] of translated.checks.entries()){
    const key="jade-"+id+"-"+(i+1);
    if(!rubric.checks.some(x=>x.id===key))rubric.checks.push({id:key,check,source:note});
  }
  atomicJson(rubricPath,rubric);
  return {...context,spec:translated.spec,rubric:JSON.stringify(rubric),directionNote:note};
}
export function prepareRun({cwd=repoRoot,id,context,card,baseSha}) {
  const dir=join(cwd,".aihouse","runs",id);
  mkdirSync(dir,{recursive:true,mode:0o700});
  const rubric=readFileSync(join(cwd,".aihouse","RUBRIC.json"),"utf8");
  const tierInfo = determineReviewTier({
    mode: context.mode ?? "formal",
    plannedFiles: context.plannedFiles,
    spec: context.spec,
    visual: context.visual === true,
    requestedTier: context.reviewTier ?? null,
    lockedTier: context.lockedReviewTier ?? null,
    downgradeApprovedBy: context.downgradeApprovedBy ?? null,
    sensitivePolicy: context.sensitivePolicy,
  });
  atomicJson(join(dir,"construction.json"),{
    cardId:card.id,baseSha,spec:context.spec,originalDirection:context.directionNote??null,
    appearancePolicy:context.visual===true?appearancePolicy(context):null,
    builder:context.builder,reviewer:context.reviewer??null,visual:context.visual===true,
    reviewTier:tierInfo.tier,lockedReviewTier:tierInfo.tier,reviewTierReasons:tierInfo.reasons,
    project:context.project??null,stepIndex:context.stepIndex??null,totalSteps:context.totalSteps??null,mapVersion:context.mapVersion??null,
  });
  atomicJson(join(dir,"rubric.json"),{repository:JSON.parse(rubric),additional:context.rubric??""});
  writeFileSync(join(dir,"RULES.md"),[
    "# 开工前立规矩","只做施工单范围；保留已有成果。","先同步 main，禁止 git reset --hard、强推、改写历史或擅自回退。",
    `本步开工审级：${tierInfo.tier}（只能升不能降，降级需小叽或 Jade 拍板）。`,
    "涉及光色材质先按 docs/plan/anti-whack-a-mole.md 查同类、用共用设置、列例外，先看全景后看近景。","单轮连带改动不超过上限（默认 5 个文件）；跨模块同类隐患只记待办，不在本轮动刀。",
    "废除综合打分，采用举证制与无罪推定：每条 P0/P1 必须附机器输出、具体位置、复现方式或规矩条款证据；无证据自动降为 P2 放行；P2/P3 不阻塞不返修。",
    "干活 AI 对 P0/P1 可提反证申诉，申诉期间暂停返修且不自动放行敏感项，由小叽裁决并留痕。",
    "开工锁死步骤地图，禁止私自加步、改道或跳步；满 3–4 步里程碑强制停下发汇报卡等 Jade 拍板。",
    "每轮自动检查；画面任务必须有真实截图，截图仅供独立评审，不发工作台、不进 Git。",
    "最多三轮；出现报错增多、同类问题回潮、改动行数暴增或引入新回归时立即保留现场停下，报一张待看卡。未看、未明确拍板不得启动；不串联下一步。",
    "给 Jade 的卡全用大白话；只写文字和仓库版本，不带图片、截图路径、日志。"
  ].join("\n")+"\n",{mode:0o600});
  return {dir,rubric:rubric+"\n"+(context.rubric??""),tierInfo};
}
export async function captureInternal({context,dir,iter,angle,phase="day",zone="",cwd=repoRoot,run=command}) {
  if(context.visual!==true)return {passed:true,screenshotPath:null};
  const path=join(dir,"iter-"+iter+(angle?"-"+angle:"")+(phase==="night"?"-night":"")+".png");
  if(existsSync(path))return {passed:false,screenshotPath:null};
  const argv=context.screenshotCmd.map(x=>x.replaceAll("{output}",path).replaceAll("{angle}",angle??"eyeLevel").replaceAll("{phase}",phase).replaceAll("{zone}",zone));
  const r=await run(argv,{cwd,env:{...memberEnv(),AIHOUSE_SCREENSHOT_PATH:path}});
  try {
    const st=statSync(path), rel=relative(realpathSync(dir),realpathSync(path));
    if(!r.passed||!st.isFile()||st.size<24||st.size>25*1024*1024||isAbsolute(rel)||rel.startsWith("..")||!readFileSync(path).subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error();
    return {passed:true,screenshotPath:path};
  } catch {return {passed:false,screenshotPath:null};}
}
