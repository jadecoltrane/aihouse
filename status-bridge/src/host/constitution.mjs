// pipeline-host 拆分（2026-12-21）：constitution 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { HANDBOOK_KEYWORDS, wordsPattern } from "../../../server/src/keywords.mjs";
import { listAppeals } from "./appeals.mjs";
import { MAX_CONSTITUTION_ARTICLES } from "./io.mjs";
import { checkWriteLock, isQuotaBlocked } from "./member-routing.mjs";
import { listProjects } from "./projects.mjs";
import { listDeferredBranches, listPublishRequests } from "./publish-queue.mjs";
import { loadStepMap } from "./step-map.mjs";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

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
  "内部截图、大文件与隐私隔离：内部截图只存本机 .aihouse/runs/，绝不进工作台卡、绝不进 Git；重型素材不塞仓库；拍板说明（note）等私有数据不写公开 room-journal 分支（公开分支只留手账）。",
  "工作台卡片全人话，派活须明确确认：标题带 [项目名]，正文禁用术语、JSON 与堆栈，写清做了啥、评审结论、看哪儿和按钮后果；允许工作台独立派活，登记不派发，派发不代替拍板。",
];

/** WORKFLOW.md 的编号条款是否与代码里写进开工说明的核心宪法逐字一致（内容和顺序）。 */

/** WORKFLOW.md 的编号条款是否与代码里写进开工说明的核心宪法逐字一致（内容和顺序）。 */
export function constitutionMatches(articles) {
  return Array.isArray(articles) && articles.length === CORE_CONSTITUTION.length &&
    articles.every((line, i) => line === `${i + 1}. ${CORE_CONSTITUTION[i]}`);
}

/** 机器校验核心宪法条数（必须 1..7 条）。 */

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

/** 第二层：领域手册按需挂载（干哪类活只挂哪本，不全员塞满）。 */
export const DOMAIN_HANDBOOKS = [
  {
    id: "villa-appearance",
    title: "别墅外观与空间手册",
    docs: ["docs/specs/anti-whack-a-mole.md", "docs/specs/villa-standards.md"],
    pathPatterns: HANDBOOK_KEYWORDS["villa-appearance"].paths,
    specPattern: wordsPattern(HANDBOOK_KEYWORDS["villa-appearance"].words),
  },
  {
    id: "workflow-engine",
    title: "流程引擎与工作台手册",
    docs: ["WORKFLOW.md"],
    pathPatterns: HANDBOOK_KEYWORDS["workflow-engine"].paths,
    specPattern: wordsPattern(HANDBOOK_KEYWORDS["workflow-engine"].words),
  },
  {
    id: "ui-craft",
    title: "手机 UI 与 UE 手册",
    docs: ["docs/specs/07-villa-functional-ui.md", "client/src/theme.css", "client/src/workbench.css"],
    pathPatterns: HANDBOOK_KEYWORDS["ui-craft"].paths,
    specPattern: wordsPattern(HANDBOOK_KEYWORDS["ui-craft"].words),
  },
  {
    id: "docs-rules",
    title: "文档与规矩治理手册",
    docs: ["WORKFLOW.md", "docs/STEPS.md", "AGENTS.md"],
    pathPatterns: HANDBOOK_KEYWORDS["docs-rules"].paths,
    specPattern: wordsPattern(HANDBOOK_KEYWORDS["docs-rules"].words),
  },
  {
    id: "repo-assets",
    title: "模型与大文件资产手册",
    docs: ["docs/specs/repository-assets.md"],
    pathPatterns: HANDBOOK_KEYWORDS["repo-assets"].paths,
    specPattern: wordsPattern(HANDBOOK_KEYWORDS["repo-assets"].words),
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
