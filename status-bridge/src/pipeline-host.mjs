// Host-only operations. No rollback, no shell interpolation, no automatic next card.
import { preflight, checklist } from "./preflight.mjs";
import { analyzeImpact } from "./impact.mjs";
import { readProjectRoles } from "../../server/src/project-roles-store.mjs";
import { runMembersFromRoles } from "../../server/src/project-roles.mjs";
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, statSync, realpathSync, unlinkSync, readdirSync } from "node:fs";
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
export const MAX_CONSTITUTION_ARTICLES = 7;
// 2026-12-17 起 GPT 普通档（gpt-chat）也走命令行（ROUND_TABLE_CLI_GPT_CHAT），网页只剩 Gemini 网页。
export const CLI_MEMBERS = ["gpt-chat", "gpt-astra", "gemini", "grok"];
export const WEB_MEMBERS = ["gemini-web"];
export const WEB_FALLBACK = { "gemini-web": "gemini" };

/**
 * 施工单带 project 且没写 builder / reviewer / translator 时，按工作台保存的项目角色表补齐
 * （没保存过就用默认分工）。施工单里明确写的成员优先。hard:true 的难活交给「架构」。
 */
export function fillRunMembers(context, stateDir) {
  if (!context || typeof context.project !== "string" || !context.project.trim()) return context;
  const missing = ["builder", "reviewer", "translator"].filter((k) => !context[k]);
  if (!missing.length) return context;
  const { roles, source } = readProjectRoles(stateDir, context.project);
  const members = runMembersFromRoles(roles, { hard: context.hard === true });
  const filled = { ...context, roleSource: { source, filled: missing } };
  for (const k of missing) filled[k] = members[k];
  return filled;
}

/**
 * 第一层：核心宪法（≤7 条，全员常驻，机器校验条数）。
 * 只留真红线；不含临时日期/额度状态，领域细则按需挂载第二层手册。
 */
export const CORE_CONSTITUTION = [
  "绝不自动硬回滚：严禁 git reset --hard / checkout -- . / clean；动手前发现未提交改动先停下询问；退回旧版只能由 Jade 申请、小叽安全处理并保留现场。",
  "大项目没看没签字不往下：大项目与日常直通两模式互斥（日常直通仅限非敏感、≤3 文件、单步小改，机器硬检查全过才可入发布队列；超门槛或碰敏感自动升级大项目）。大项目每步报卡即停 waiting，未看过且未拍板绝不推进或发布。",
  "锁死路线与异常强制暂停：开工锁死步骤地图，禁止私自加步、改道或跳步，每满 3–4 步发里程碑汇报卡；超时、超步、连改 3 轮仍有硬伤、指标恶化或超爆炸半径（默认 5 文件）一律强制暂停保现场。",
  "举证制废打分与无罪推定：废除综合打分；开工前规则定审级只升不降（敏感项与视觉验收强制 L2）。P0/P1 必须附具体证据，无证据自动降 P2 放行；P2/P3 不阻塞；无硬伤证据即无罪推定放行；不服可提交反证由小叽裁决。",
  "真实分工与状态隔离：命令行成员跑高频检查与施工，网页成员经浏览器/GitHub 交接、绝不假装全自动；本地 Agent 推 main 由小叽质检发布。核心宪法全员常驻、领域手册按需挂载，全局实时状态只给站长（小叽），成员只拿本步交接单。",
  "内部截图、大文件与隐私隔离：内部截图只存本机 .aihouse/runs/，绝不进工作台卡、绝不进 Git；重型素材不塞仓库；拍板说明（note）、圆桌与辩论等私有数据不写公开 room-journal 分支（公开分支只留手账）。",
  "工作台卡片全人话，派活须明确确认：标题带 [项目名]，正文禁用术语、JSON 与堆栈，写清做了啥、评审结论、看哪儿和按钮后果；允许工作台独立派活，登记不派发，派发不代替拍板。",
];

/** WORKFLOW.md 的编号条款是否与代码里写进开工说明的核心宪法逐字一致（内容和顺序）。 */
export function constitutionMatches(articles) {
  return Array.isArray(articles) && articles.length === CORE_CONSTITUTION.length &&
    articles.every((line, i) => line === `${i + 1}. ${CORE_CONSTITUTION[i]}`);
}

/** 机器校验核心宪法条数（必须 1..7 条）。 */
export function validateConstitution(markdownText) {
  if (typeof markdownText !== "string" || !markdownText.trim()) {
    return { ok: false, count: 0, max: MAX_CONSTITUTION_ARTICLES, articles: [], error: "宪法文本为空" };
  }
  const blockMatch = markdownText.match(/<!--\s*CORE-CONSTITUTION-START\s*-->([\s\S]*?)<!--\s*CORE-CONSTITUTION-END\s*-->/);
  const scope = blockMatch ? blockMatch[1] : markdownText;
  const articles = scope
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^\d+[.)、]\s+\S/.test(l));
  const count = articles.length;
  const ok = count >= 1 && count <= MAX_CONSTITUTION_ARTICLES;
  const error = count === 0
    ? "未找到编号宪法条款"
    : count > MAX_CONSTITUTION_ARTICLES
      ? `核心宪法共 ${count} 条，超过硬上限 ${MAX_CONSTITUTION_ARTICLES} 条`
      : null;
  return { ok, count, max: MAX_CONSTITUTION_ARTICLES, articles, error };
}

/** 第二层：领域手册按需挂载（干哪类活只挂哪本，不全员塞满）。 */
export const DOMAIN_HANDBOOKS = [
  {
    id: "villa-appearance",
    title: "别墅外观与空间手册",
    docs: ["docs/plan/anti-whack-a-mole.md", "docs/plan/villa-standards.md"],
    pathPatterns: [/^client\/src\/house\//, /^client\/src\/scene\.tsx$/, /^client\/src\/houseConfig\.ts$/, /^\.aihouse\/(?:zone-map|RUBRIC)\.json$/],
    specPattern: /别墅外观|空间|夜景|夜色|灯光|照明|材质|色调|亮度|家具|庭院|海岸|花园|房间|视觉验收/i,
  },
  {
    id: "workflow-engine",
    title: "流程引擎与工作台手册",
    docs: ["WORKFLOW.md"],
    pathPatterns: [/^status-bridge\//, /^server\/src\/workbench\.ts$/, /^server\/src\/privileged\.ts$/, /^scripts\/check-pipeline-/],
    specPattern: /工作流|流程引擎|审级|步骤地图|里程碑|申诉|护栏|直通|大项目模式|状态桥|拍板/i,
  },
  {
    id: "ui-craft",
    title: "工作台与暖色界面手册",
    docs: ["client/src/theme.css", "client/src/workbench.css"],
    pathPatterns: [/^client\/src\/(?:Workbench|TeamBar|VillaHud|VillaDrawer|VillaSheet|App)\.tsx$/, /^client\/src\/(?:workbench|villaUI|theme)\.css$/],
    specPattern: /工作台界面|GPS|色条|头像|气泡|暖色|呼吸感|勾选|历史归档|抽屉|卡片样式/i,
  },
  {
    id: "docs-rules",
    title: "文档与规矩治理手册",
    docs: ["WORKFLOW.md", "docs/STEPS.md", "AGENTS.md"],
    pathPatterns: [/^docs\/STEPS\.md$/, /^WORKFLOW\.md$/, /^AGENTS\.md$/],
    specPattern: /总方案|立规矩|步骤文档|宪法|文档精简|人话版/i,
  },
  {
    id: "repo-assets",
    title: "模型与大文件资产手册",
    docs: ["docs/plan/repository-assets.md"],
    pathPatterns: [/^public\//, /^client\/src\/assets\//, /^docs\/ASSETS\.md$/, /\.(?:glb|gltf|blend|fbx|obj|hdr|exr|psd|png|jpe?g|webp)$/i],
    specPattern: /模型|贴图|素材|大文件|资产|\.glb|\.blend/i,
  },
];

export function selectDomainHandbooks({ spec = "", plannedFiles = [], changedFiles = [], visual = false, domain = null } = {}) {
  const files = [...new Set([...(Array.isArray(plannedFiles) ? plannedFiles : []), ...(Array.isArray(changedFiles) ? changedFiles : [])])]
    .filter((f) => typeof f === "string" && f.trim());
  const requestedDomains = Array.isArray(domain) ? domain : (typeof domain === "string" && domain.trim() ? [domain.trim()] : []);
  const mounted = [];
  for (const hb of DOMAIN_HANDBOOKS) {
    const reasons = [];
    if (requestedDomains.includes(hb.id)) reasons.push("任务显式指定领域");
    if (hb.id === "villa-appearance" && visual === true) reasons.push("涉及视觉验收");
    if (files.some((f) => hb.pathPatterns.some((rx) => rx.test(f)))) reasons.push("命中对应目录或文件");
    if (typeof spec === "string" && hb.specPattern.test(spec)) reasons.push("命中任务关键词");
    if (reasons.length) {
      mounted.push({ id: hb.id, title: hb.title, docs: [...hb.docs], reasons });
    }
  }
  return mounted;
}

/** 第三层：实时状态只给站长（小叽），严禁广播给施工/评审成员。 */
export const STATIONMASTER_ONLY_KEYS = [
  "stepMap",
  "writeLock",
  "appeals",
  "quotaCooldown",
  "milestoneState",
  "stationmasterState",
  "pendingPublishes",
  "deferredBranches",
  "projects",
];

export function stripStationmasterState(packet) {
  if (!packet || typeof packet !== "object") return packet;
  const clean = { ...packet };
  for (const key of STATIONMASTER_ONLY_KEYS) delete clean[key];
  return clean;
}

export function buildStationmasterState({ stateDir, project = "粉色别墅", env = process.env, now = Date.now() } = {}) {
  const stepMap = stateDir ? loadStepMap(stateDir, project) : null;
  const projects = stateDir ? listProjects(stateDir) : [];
  const writeLock = stateDir ? checkWriteLock(stateDir) : { locked: false, holder: null, pidAlive: false };
  const allAppeals = stateDir ? listAppeals(stateDir) : [];
  const pendingAppeals = allAppeals.filter((a) => a.status === "pending");
  const pendingPublishes = stateDir ? listPublishRequests(stateDir) : [];
  const deferredBranches = stateDir ? listDeferredBranches(stateDir).filter((b) => b.status === "deferred") : [];
  let heartbeat = null;
  if (stateDir) {
    try {
      const p = join(stateDir, "workbench-heartbeat.json");
      if (existsSync(p)) heartbeat = JSON.parse(readFileSync(p, "utf8"));
    } catch {
      heartbeat = null;
    }
  }
  const quotaUntil = env.AIHOUSE_GPT_ASTRA_QUOTA_UNTIL || null;
  return {
    audience: "stationmaster-only",
    owner: "chii",
    project,
    capturedAt: new Date(now).toISOString(),
    writeLock,
    projects: projects.map((p) => ({
      id: p.id,
      name: p.name,
      repo: p.repo || "",
      origin: p.origin,
      runMode: p.runMode,
      status: p.status,
      currentStep: p.currentStep,
      totalSteps: p.totalSteps,
      currentStepTitle: p.steps?.[p.currentStep - 1]?.title ?? "",
      currentOwner: p.currentOwner || "chii",
      updatedAt: p.updatedAt,
    })),
    stepMap: stepMap
      ? {
        mapVersion: stepMap.mapVersion,
        currentStep: stepMap.currentStep,
        totalSteps: stepMap.totalSteps,
        completedSinceMilestone: stepMap.completedSinceMilestone,
        milestoneInterval: stepMap.milestoneInterval,
        milestonePendingApproval: stepMap.milestonePendingApproval === true,
      }
      : null,
    pendingAppeals: pendingAppeals.map((a) => ({
      id: a.id,
      cardId: a.cardId,
      actor: a.actor,
      severity: a.severity,
      sensitive: a.sensitive === true,
      filedAt: a.filedAt,
    })),
    pendingPublishes: pendingPublishes.map((p) => ({
      id: p.id,
      cardId: p.cardId,
      project: p.project,
      slug: p.slug,
      commitSha: p.commitSha,
      changedFiles: p.changedFiles,
      status: p.status,
      requestedAt: p.requestedAt,
    })),
    deferredBranches: deferredBranches.map((b) => ({
      id: b.id,
      splitId: b.splitId,
      cardId: b.cardId,
      item: b.item,
      note: b.note,
      branch: b.branch,
      branchCreated: b.branchCreated === true,
      status: b.status,
    })),
    quotaCooldown: {
      "gpt-astra": {
        blocked: isQuotaBlocked("gpt-astra", env, now),
        until: quotaUntil,
      },
    },
    heartbeat,
  };
}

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
  pathPatterns: [
    /^server\/src\/privileged\.ts$/,
    /^server\/src\/workbench\.ts$/,
    /^server\/src\/workbench-decision-store\.mjs$/,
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
export function safePublishId(id) {
  if (typeof id !== "string" || !/^PUB-[a-zA-Z0-9-]{1,76}$/.test(id)) throw Error("invalid publish ID");
  return id;
}

function publishQueueDir(stateDir) {
  return join(stateDir, "workbench-publish-queue");
}

function publishReceiptsDir(stateDir) {
  return join(stateDir, "workbench-publish-receipts");
}

export function enqueuePublishRequest({
  stateDir,
  publishId,
  cardId = "W-direct",
  seq = 0,
  project = "粉色别墅",
  slug = "ai-xiao-tuan-dui",
  commitSha,
  baseSha = null,
  changedFiles = [],
  builder = "pipeline",
  title = "",
  summary = "",
  spec = "",
  runMode = "daily-direct",
  reviewTier = "L0",
  visual = false,
}) {
  if (!stateDir) throw Error("missing stateDir");
  if (typeof commitSha !== "string" || !commitSha.trim()) throw Error("missing commitSha for publish request");
  const files = Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()).slice(0, 60) : [];
  // 二次防绕过核验：即使直接调用入队命令，也禁止敏感项/超 3 文件/非 L0 走日常直通发布。
  const modeGate = determineRunMode({
    runMode,
    plannedFiles: files,
    changedFiles: files,
    spec: typeof spec === "string" ? spec : "",
    visual: visual === true,
  });
  if (runMode !== "daily-direct" || reviewTier !== "L0" || !modeGate.directPublishAllowed) {
    throw Error(`拒绝进入日常直通发布队列：${modeGate.reasons.join("；") || "不符合 L0 非敏感日常直通条件"}`);
  }
  const id = safePublishId(publishId || ("PUB-" + runId(safeId(cardId), seq)));
  const existingReceipt = join(publishReceiptsDir(stateDir), id + ".json");
  if (existsSync(existingReceipt)) {
    return JSON.parse(readFileSync(existingReceipt, "utf8"));
  }
  const qDir = publishQueueDir(stateDir);
  mkdirSync(qDir, { recursive: true, mode: 0o700 });
  const record = {
    id,
    cardId,
    seq,
    project: String(project || "粉色别墅").slice(0, 48),
    slug: String(slug || "ai-xiao-tuan-dui").slice(0, 64),
    commitSha: commitSha.trim().slice(0, 64),
    baseSha: typeof baseSha === "string" && baseSha.trim() ? baseSha.trim().slice(0, 64) : null,
    changedFiles: files,
    builder: String(builder || "pipeline").slice(0, 40),
    title: plain(title, "日常直通小改待发布", 120),
    summary: plain(summary, "已通过自动检查并推送，等待小叽触发空间发布。", 500),
    runMode: "daily-direct",
    reviewTier: "L0",
    status: "queued",
    requiresStationmasterPublish: true,
    requestedAt: new Date().toISOString(),
  };
  atomicJson(join(qDir, id + ".json"), record);
  ringDoorbell(stateDir, {
    kind: "daily-direct-publish",
    publishId: id,
    cardId,
    slug: record.slug,
    commitSha: record.commitSha,
  });
  return record;
}

export function listPublishRequests(stateDir) {
  const dir = publishQueueDir(stateDir);
  if (!stateDir || !existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => /^PUB-[a-zA-Z0-9-]{1,76}\.json$/.test(n)).sort()) {
    try {
      const parsed = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (parsed && parsed.id + ".json" === name) out.push(parsed);
    } catch { /* ignore half-written */ }
  }
  return out.sort((a, b) => String(a.requestedAt ?? "").localeCompare(String(b.requestedAt ?? "")));
}

export function listPublishReceipts(stateDir) {
  const dir = publishReceiptsDir(stateDir);
  if (!stateDir || !existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => /^PUB-[a-zA-Z0-9-]{1,76}\.json$/.test(n)).sort()) {
    try {
      const parsed = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (parsed && parsed.id + ".json" === name) out.push(parsed);
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => String(b.ackedAt ?? "").localeCompare(String(a.ackedAt ?? ""))).slice(0, 50);
}

export function getPublishStatus(stateDir, publishId) {
  if (!stateDir) return { state: "missing", request: null, receipt: null };
  const id = safePublishId(publishId);
  const receiptFile = join(publishReceiptsDir(stateDir), id + ".json");
  if (existsSync(receiptFile)) {
    const receipt = JSON.parse(readFileSync(receiptFile, "utf8"));
    return { state: receipt.status === "published" ? "published" : "failed", request: null, receipt };
  }
  const queueFile = join(publishQueueDir(stateDir), id + ".json");
  if (existsSync(queueFile)) {
    const request = JSON.parse(readFileSync(queueFile, "utf8"));
    return { state: "queued", request, receipt: null };
  }
  return { state: "missing", request: null, receipt: null };
}

export function ackPublishRequest({
  stateDir,
  publishId,
  publisher = "chii",
  status = "published",
  artifactVersion = null,
  note = "",
}) {
  if (!stateDir) throw Error("missing stateDir");
  const id = safePublishId(publishId);
  const normPub = typeof publisher === "string" ? publisher.trim().toLowerCase() : "";
  if (normPub !== "chii" && normPub !== "jade") {
    throw Error("空间发布回执只能由小叽（chii）或 Jade 确认，其他成员不得假装已发布");
  }
  if (status !== "published" && status !== "failed") {
    throw Error("发布回执状态只能是 published 或 failed");
  }
  const rDir = publishReceiptsDir(stateDir);
  mkdirSync(rDir, { recursive: true, mode: 0o700 });
  const receiptFile = join(rDir, id + ".json");
  const queueFile = join(publishQueueDir(stateDir), id + ".json");
  let base;
  if (existsSync(queueFile)) {
    base = JSON.parse(readFileSync(queueFile, "utf8"));
  } else if (existsSync(receiptFile)) {
    base = JSON.parse(readFileSync(receiptFile, "utf8"));
  } else {
    throw Error(`找不到待发布请求 ${id}`);
  }
  const receipt = {
    ...base,
    status,
    publisher: normPub,
    artifactVersion: typeof artifactVersion === "string" && artifactVersion.trim() ? artifactVersion.trim().slice(0, 64) : null,
    note: typeof note === "string" ? note.trim().slice(0, 500) : "",
    ackedAt: new Date().toISOString(),
  };
  atomicJson(receiptFile, receipt);
  if (existsSync(queueFile)) unlinkSync(queueFile);
  return receipt;
}

export function buildDefaultPublishCmd({
  stateDir,
  publishId,
  cardId,
  seq = 0,
  project = "粉色别墅",
  slug = "ai-xiao-tuan-dui",
  commitSha,
  baseSha = null,
  changedFiles = [],
  builder = "pipeline",
  title = "",
  summary = "",
  spec = "",
}) {
  const scriptPath = fileURLToPath(new URL("../scripts/pipeline.mjs", import.meta.url));
  const argv = [
    process.execPath,
    scriptPath,
    "publish-enqueue",
    safePublishId(publishId),
    `--state-dir=${stateDir}`,
    `--card=${cardId}`,
    `--seq=${seq}`,
    `--project=${project}`,
    `--slug=${slug}`,
    `--sha=${commitSha}`,
    `--builder=${builder}`,
    `--files=${(changedFiles ?? []).join(",")}`,
  ];
  if (baseSha) argv.push(`--base=${baseSha}`);
  if (title) argv.push(`--title=${String(title).slice(0, 120)}`);
  if (summary) argv.push(`--summary=${String(summary).slice(0, 300)}`);
  if (spec) argv.push(`--spec=${String(spec).slice(0, 300)}`);
  return argv;
}

/**
 * 逐条暂缓自动拆分支（不整筐打回，不硬回滚）：
 * - 对每条暂缓条目创建独立 git 分支（git branch <name> <baseSha>，绝不动工作区也不改 HEAD），
 *   同时写入耐久待办状态 stateDir/workbench-deferred-branches.json；
 * - 放行条目继续推进。
 */
function deferredBranchesPath(stateDir) {
  return join(stateDir, "workbench-deferred-branches.json");
}

export function listDeferredBranches(stateDir) {
  if (!stateDir) return [];
  const p = deferredBranchesPath(stateDir);
  if (!existsSync(p)) return [];
  try {
    const parsed = JSON.parse(readFileSync(p, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function resolveDeferredBranch({ stateDir, itemId, ruler = "chii", status = "done", reason = "" }) {
  const norm = typeof ruler === "string" ? ruler.trim().toLowerCase() : "";
  if (norm !== "chii" && norm !== "jade") throw Error("待办分支只能由小叽（chii）或 Jade 结项");
  if (status !== "done" && status !== "dropped") throw Error("状态只能是 done 或 dropped");
  const list = listDeferredBranches(stateDir);
  const idx = list.findIndex((x) => x.id === itemId);
  if (idx < 0) throw Error(`找不到暂缓待办 ${itemId}`);
  list[idx] = {
    ...list[idx],
    status,
    resolution: {
      ruler: norm,
      status,
      reason: typeof reason === "string" ? reason.trim().slice(0, 500) : "",
      resolvedAt: new Date().toISOString(),
    },
  };
  atomicJson(deferredBranchesPath(stateDir), list);
  return list[idx];
}

function makeDeferredBranchName(cardId, seq, itemIndex, itemText) {
  const cardSlug = String(cardId || "card").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 18) || "card";
  const hash6 = createHash("sha256").update(`${cardId}:${seq}:${itemIndex}:${itemText}`).digest("hex").slice(0, 6);
  return `hold/${cardSlug}-s${seq}-i${itemIndex}-${hash6}`;
}

export async function splitItemizedDecision({
  stateDir,
  cwd = repoRoot,
  cardId,
  seq = 0,
  project = "粉色别墅",
  commitSha = null,
  parsedDecision,
  run = command,
}) {
  if (!stateDir) throw Error("missing stateDir");
  if (!parsedDecision || parsedDecision.kind !== "itemized") {
    throw Error("splitItemizedDecision requires a parsed itemized decision");
  }
  const splitId = "SP-" + runId(safeId(cardId), seq);
  const existing = listDeferredBranches(stateDir);
  const prev = existing.filter((x) => x.splitId === splitId);
  if (prev.length > 0 || parsedDecision.heldItems.length === 0) {
    return {
      splitId,
      alreadySplit: prev.length > 0,
      approvedItems: parsedDecision.approvedItems,
      heldItems: parsedDecision.heldItems,
      created: prev,
      baseSha: prev[0]?.baseSha ?? commitSha ?? null,
    };
  }
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });

  // 只读解析基准提交，绝不切换分支、绝不修改工作区、绝不硬回滚。
  let resolvedSha = typeof commitSha === "string" && commitSha.trim() ? commitSha.trim() : null;
  let gitReady = false;
  if (cwd && existsSync(cwd)) {
    if (resolvedSha) {
      const checkCommit = await run(["git", "rev-parse", "--verify", "--quiet", `${resolvedSha}^{commit}`], { cwd });
      if (checkCommit.passed && checkCommit.log.trim()) {
        resolvedSha = checkCommit.log.trim();
        gitReady = true;
      }
    }
    if (!gitReady) {
      const head = await run(["git", "rev-parse", "--verify", "--quiet", "HEAD"], { cwd });
      if (head.passed && head.log.trim()) {
        resolvedSha = head.log.trim();
        gitReady = true;
      }
    }
  }

  const created = [];
  for (let i = 0; i < parsedDecision.heldItems.length; i++) {
    const held = parsedDecision.heldItems[i];
    const itemIndex = i + 1;
    const branchName = makeDeferredBranchName(cardId, seq, itemIndex, held.item);
    let branchCreated = false;
    if (gitReady && resolvedSha) {
      const verifyRef = await run(["git", "rev-parse", "--verify", "--quiet", `refs/heads/${branchName}`], { cwd });
      if (verifyRef.passed) {
        branchCreated = true;
      } else {
        // 安全创建独立分支：git branch 不改变 HEAD、不动工作区、不强覆。
        const mk = await run(["git", "branch", branchName, resolvedSha], { cwd });
        branchCreated = mk.passed === true;
      }
    }
    const entry = {
      id: "HB-" + createHash("sha256").update(`${splitId}:${itemIndex}:${held.item}`).digest("hex").slice(0, 12),
      splitId,
      cardId,
      seq,
      project: String(project || "粉色别墅").slice(0, 48),
      itemIndex,
      item: held.item,
      note: held.note || "",
      branch: branchCreated ? branchName : null,
      plannedBranch: branchName,
      branchCreated,
      baseSha: resolvedSha,
      status: "deferred",
      createdAt: new Date().toISOString(),
      resolution: null,
    };
    created.push(entry);
    existing.push(entry);
  }
  atomicJson(deferredBranchesPath(stateDir), existing);
  return {
    splitId,
    alreadySplit: false,
    approvedItems: parsedDecision.approvedItems,
    heldItems: parsedDecision.heldItems,
    created,
    baseSha: resolvedSha,
  };
}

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
function projectsRegistryPath(stateDir) {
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
  const p = join(cwd, ".aihouse", "RUBRIC.json");
  if (existsSync(p)) {
    try {
      const parsed = JSON.parse(readFileSync(p, "utf8"));
      for (const item of Array.isArray(parsed?.checks) ? parsed.checks : []) {
        const text = typeof item?.check === "string" ? item.check.trim() : "";
        if (text) rules.push(`[${item.id ?? "rule"}] ${text.slice(0, 180)}`);
      }
    } catch {
      /* ignore unreadable optional rubric file */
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
  const touchedDocs = new Set(files.filter((f) => /^(?:WORKFLOW\.md|AGENTS\.md|docs\/STEPS\.md)$/.test(f)));
  const touchedWorkflowOrBridge = files.some((f) => /^(?:status-bridge\/src\/|server\/src\/workbench\.ts|server\/src\/workbench-decision-store\.mjs|server\/src\/schema\.ts)/.test(f));
  if (touchedWorkflowOrBridge && touchedDocs.size === 0) {
    reminders.push("这轮动了工作流或工作台逻辑，记得顺手核对 WORKFLOW.md 或步骤文档是否需要同步。");
  }
  let rulesCount = 0;
  let rulesOverCap = false;
  const workflowPath = join(cwd, "WORKFLOW.md");
  if (existsSync(workflowPath)) {
    try {
      const check = validateConstitution(readFileSync(workflowPath, "utf8"));
      rulesCount = check.count;
      if (check.ok && !constitutionMatches(check.articles)) {
        reminders.push("WORKFLOW.md 的核心条款与开工说明（pipeline-host.mjs 的 CORE_CONSTITUTION）不一致，请同步核对内容和顺序。");
      }
      if (check.count > MAX_CONSTITUTION_ARTICLES) {
        rulesOverCap = true;
        reminders.push(`WORKFLOW.md 核心宪法已有 ${check.count} 条，超过 ${MAX_CONSTITUTION_ARTICLES} 条上限，请先合并精简。`);
      }
    } catch {
      /* ignore */
    }
  }
  return { docSyncNeeded: reminders.length > 0, reminders, rulesCount, rulesOverCap };
}

// One slot per run. Keep the legacy single snapshot for older stationmasters.
function pulsePath(dir, run) {
  return join(dir, "workbench-pulses", createHash("sha256").update(String(run)).digest("hex") + ".json");
}
export function writeHeartbeat(stateDir, data) {
  if (!stateDir) return;
  try {
    mkdirSync(join(stateDir,"workbench-pulses"),{recursive:true,mode:0o700});
    const pulse = { active:true, ...data, updatedAt:Date.now() };
    if (data.run) {
      const file = pulsePath(stateDir,data.run);
      let trail = [];
      try { trail = JSON.parse(readFileSync(file,"utf8")).trail ?? []; } catch {}
      pulse.trail = [...trail.slice(-5), {at:pulse.updatedAt,member:data.member,stage:data.stage}];
      atomicJson(file,pulse);
    }
    atomicJson(join(stateDir,"workbench-heartbeat.json"),pulse);
  } catch { /* progress is advisory */ }
}

export function clearHeartbeat(stateDir, run) {
  if (!stateDir) return;
  if (run) {
    try { unlinkSync(pulsePath(stateDir,run)); } catch {}
  }
  try {
    const path = join(stateDir,"workbench-heartbeat.json");
    if (!run || JSON.parse(readFileSync(path,"utf8")).run === run) unlinkSync(path);
  } catch {}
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
  if(context.mode!==undefined&&!["formal","internal","fast-track","major-project","daily-direct"].includes(context.mode))throw Error("mode must be major-project, daily-direct, formal, internal or fast-track");
  if(context.runMode!==undefined&&!RUN_MODES.includes(context.runMode))throw Error("runMode must be major-project or daily-direct");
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
  const modeInfo = determineRunMode({
    runMode: context.runMode ?? null,
    mode: context.mode ?? "formal",
    lockedRunMode: context.lockedRunMode ?? null,
    plannedFiles: context.plannedFiles,
    spec: context.spec,
    visual: context.visual === true,
    isNewProject: context.isNewProject === true,
    totalSteps: context.totalSteps ?? 1,
    hasStepMap: Boolean(context.stepMap || context.totalSteps > 1),
    downgradeApprovedBy: context.downgradeApprovedBy ?? null,
    sensitivePolicy: context.sensitivePolicy,
  });
  const tierInfo = determineReviewTier({
    mode: modeInfo.runMode === "daily-direct" ? "fast-track" : (context.mode ?? "formal"),
    plannedFiles: context.plannedFiles,
    spec: context.spec,
    visual: context.visual === true,
    requestedTier: context.reviewTier ?? null,
    lockedTier: context.lockedReviewTier ?? null,
    downgradeApprovedBy: context.downgradeApprovedBy ?? null,
    sensitivePolicy: context.sensitivePolicy,
  });
  const mountedHandbooks = selectDomainHandbooks({
    spec: context.spec,
    plannedFiles: context.plannedFiles,
    visual: context.visual === true,
    domain: context.domain ?? null,
  });
  const risks = preflight(context);
  let impact = null;
  try { impact = analyzeImpact({ cwd, plannedFiles: context.plannedFiles }); } catch { impact = null; }
  const advice = checklist(risks, impact);
  atomicJson(join(dir,"construction.json"),{
    preflight:risks,impact,
    cardId:card.id,baseSha,spec:context.spec,originalDirection:context.directionNote??null,
    appearancePolicy:context.visual===true?appearancePolicy(context):null,
    builder:context.builder,reviewer:context.reviewer??null,visual:context.visual===true,
    runMode:modeInfo.runMode,lockedRunMode:modeInfo.runMode,runModeReasons:modeInfo.reasons,
    directPublishAllowed:modeInfo.directPublishAllowed,
    reviewTier:tierInfo.tier,lockedReviewTier:tierInfo.tier,reviewTierReasons:tierInfo.reasons,
    mountedHandbooks:mountedHandbooks.map((h)=>({id:h.id,title:h.title,docs:h.docs})),
    project:context.project??null,stepIndex:context.stepIndex??null,totalSteps:context.totalSteps??null,mapVersion:context.mapVersion??null,
  });
  atomicJson(join(dir,"rubric.json"),{repository:JSON.parse(rubric),additional:context.rubric??""});
  const handbookLines = mountedHandbooks.length
    ? ["", "## 第二层：本步按需挂载的领域手册", ...mountedHandbooks.map((h) => `- ${h.title}（${h.docs.join("、")}）`)]
    : ["", "## 第二层：本步按需挂载的领域手册", "- 本步无需额外挂载领域手册。"];
  writeFileSync(join(dir,"RULES.md"),[
    `# 第一层：核心宪法（全员常驻，≤${MAX_CONSTITUTION_ARTICLES} 条）`,
    ...CORE_CONSTITUTION.map((rule, i) => `${i + 1}. ${rule}`),
    "",
    `> 本步锁定模式：${modeInfo.runMode === "daily-direct" ? "日常直通模式" : "大项目模式"}｜审级：${tierInfo.tier}（只能升不能降）。`,
    ...handbookLines,
    "", advice,
  ].join("\n")+"\n",{mode:0o600});
  // 评审成员只拿 rubric，不读 RULES.md，所以同一份提醒也附在 rubric 后面。
  return {dir,rubric:rubric+"\n"+(context.rubric??"")+"\n"+advice,tierInfo,modeInfo,mountedHandbooks,preflight:risks,impact};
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
