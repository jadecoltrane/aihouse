// pipeline-host 拆分（2026-12-21）：member-routing 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { APPEARANCE_WORDS } from "../../../server/src/keywords.mjs";
import { memberFamily } from "../../../server/src/members.mjs";
import { analyzeImpact } from "../impact.mjs";
import { configuredArgv, createCliAdapter, memberEnv } from "../member-adapter.mjs";
import { checklist, preflight } from "../preflight.mjs";
import { CORE_CONSTITUTION, constitutionMatches, selectDomainHandbooks, validateConstitution } from "./constitution.mjs";
import { CLI_MEMBERS, DEFAULT_BLAST_RADIUS_MAX_FILES, DEFAULT_STEP_TIMEOUT_MS, MAX_CONSTITUTION_ARTICLES, WEB_FALLBACK, WEB_MEMBERS, appearanceStandard, atomicJson, command, repoRoot } from "./io.mjs";
import { RUN_MODES, determineReviewTier, determineRunMode } from "./tiering.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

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

export const ARCH_SPEC_PATTERN = /数据结构|表结构|数据库|迁移|架构|schema|migration|重构|协议变更/i;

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

const appearanceWords = new RegExp(APPEARANCE_WORDS.zh.join("|") + "|\b(?:" + APPEARANCE_WORDS.en.join("|") + ")\b", "i");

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
