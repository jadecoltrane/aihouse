import { checkProjectEdit, checkDecision } from "./workbench-guards";
import { itemizedNote } from "./workbench-items";
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and, desc, eq, inArray, isNotNull, isNull, lte, ne, sql } from "drizzle-orm";
import * as schema from "./schema";
import { buildProjectDraft } from "./project-draft";
import { checkProjectRoles, normalizeProjectRoles } from "./project-roles.mjs";

/**
 * 别墅工作台：仓库仍是干活的地方。这里看进度、拍板、设角色分工；派活走 dispatch-tasks 并需明确确认。
 *
 * 卡点规则（2026-12-16 定）：
 * - 一步做完先报一张卡，status=waiting 就停住，没有超时、没有
 *   任何自动继续的路径；Jade 点了按钮才变状态。
 * - 没看过的卡（seen=0）服务端直接拒绝拍板，不靠前端自觉。
 * - 每张卡必须带改动说明（summary 必填）和下一步；截图可选，
 *   新卡禁止附截图；历史截图保留，内部检查图片不进工作台。
 *
 * 卡文案铁律（2026-12-16 Jade 定，她原话「这些能不能写人话啊
 * 我已经看不懂你们在干嘛」）：标题/说明/评审/下一步全用人话，
 * 写清谁干什么、你点什么、点了会发生什么。禁止术语进卡
 * （pipeline/typecheck/import/commit/verify/P0/penalty/盲审/
 * 流水线/返修…），服务端直接拒收带术语的卡，报卡的人改成人话
 * 再报。文件名只进 changedFiles、版本号只进 commitSha，
 * 这两个字段不算文案。
 */

const jargonPattern =
  /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修|校验未过|停机/i;

function assertPlainWords(fields: Record<string, string | undefined>) {
  for (const [name, text] of Object.entries(fields)) {
    if (text && jargonPattern.test(text)) {
      throw Error(
        `卡的「${name}」里有术语，Jade 看不懂。改成人话再报：写清谁干什么、你点什么、点了会发生什么。`,
      );
    }
  }
}

const table = schema.workbenchCards;
// Match the established card-title convention, including old unprefixed villa cards.
function cardProject(title: string): string {
  return title.match(/^\[([^\]]+)\]\s*/)?.[1]?.trim() || "粉色别墅";
}
const cardProjectSql=sql<string>`COALESCE(NULLIF(CASE
  WHEN substr(${table.title},1,1)='[' AND instr(${table.title},']')>2
  THEN trim(substr(${table.title},2,instr(${table.title},']')-2))
  END,''),'粉色别墅')`;

const projectsTable = schema.workbenchProjects;

const projectStepShape = z.object({
  index: z.number().int().min(1),
  id: z.string(),
  title: z.string(),
  owner: z.string().optional(),
});
type ProjectStepOut = z.infer<typeof projectStepShape>;

const revision = z.number().int().positive();
const criteriaShape = z.object({
  stepId: z.string().min(1).max(120), version: z.string().min(1).max(24),
  goal: z.string().trim().max(300), proof: z.string().trim().max(300), check: z.string().trim().max(300),
});
const completionShape = z.object({
  index:z.number().int().positive(), at:z.string().nullable(), imported:z.boolean(),
});
const roleMember = z.enum(["chii", "gpt-chat", "gpt-astra", "gemini", "grok"]);
const rolesShape = z.object({
  builder: roleMember, architect: roleMember, artist: roleMember, reviewer: roleMember, translator: roleMember,
});
const projectShape = z.object({
  roles: rolesShape,
  criteria: z.array(criteriaShape), completed: z.array(completionShape),
  pinned:z.boolean(), pauseReason:z.string(),
  revision,
  hostManaged: z.boolean(),
  id: z.string(),
  name: z.string(),
  repo: z.string(),
  summary: z.string(),
  origin: z.enum(["new", "imported"]),
  runMode: z.enum(["major-project", "daily-direct"]),
  status: z.enum(["active", "paused", "done"]),
  archiveState: z.enum(["ongoing", "sealed"]),
  currentStep: z.number().int().min(1),
  totalSteps: z.number().int().min(1),
  steps: z.array(projectStepShape),
  currentOwner: z.string(),
  milestoneInterval: z.number().int().min(1).max(6),
  completedSinceMilestone: z.number().int().min(0),
  milestonePendingApproval: z.boolean(),
  mapVersion: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
type ProjectOut = z.infer<typeof projectShape>;

/** 首次初始化时自动录入仓库里已确认的真实项目与当前步骤（不编造进度）。 */
const SEED_WORKBENCH_PROJECTS: Array<{
  id: string;
  name: string;
  repo: string;
  summary: string;
  origin: "imported";
  runMode: "major-project";
  status: "active" | "paused";
  currentStep: number;
  currentOwner: string;
  milestoneInterval: number;
  steps: Array<{ title: string; owner?: string }>;
}> = [
  {
    id: "P-aihouse",
    name: "粉色别墅",
    repo: "jadecoltrane/aihouse",
    summary: "AI 小团队的粉色法式奶油别墅与多成员协作工作台。",
    origin: "imported",
    runMode: "major-project",
    status: "active",
    currentStep: 5,
    currentOwner: "chii",
    milestoneInterval: 3,
    steps: [
      { title: "平面布局与建筑体块锁定（v19）", owner: "chii" },
      { title: "三层空房与门窗结构搭建", owner: "gpt-chat" },
      { title: "法式精装家具、庭院海滨与夜景光色", owner: "gemini" },
      { title: "工作台与三层协作流程基建落地", owner: "chii" },
      { title: "新流程真任务联调与角色素体接入", owner: "chii" },
      { title: "客厅互动、日常小报与漂流瓶等扩展玩法", owner: "grok" },
    ],
  },
  {
    id: "P-daily-english",
    name: "Daily-English",
    repo: "jadecoltrane/Daily-English",
    summary: "场景与连续剧情导向的英语口语表达练习应用。",
    origin: "imported",
    runMode: "major-project",
    status: "paused",
    currentStep: 3,
    currentOwner: "chii",
    milestoneInterval: 3,
    steps: [
      { title: "核心学习主干与剧情听口表达库搭建", owner: "gpt-chat" },
      { title: "设计系统统一与音频引导界面打磨", owner: "gemini" },
      { title: "已验证邮箱登录与媒体接口鉴权收口", owner: "chii" },
      { title: "补齐核心学习流程的最小自动回归检查", owner: "gpt-chat" },
    ],
  },
];

function normalizeProjectSteps(steps: Array<{ title: string; owner?: string; id?: string }>): ProjectStepOut[] {
  return steps.map((s, i) => ({
    index: i + 1,
    id: typeof s.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
    title: s.title.trim().slice(0, 120),
    ...(s.owner?.trim() ? { owner: s.owner.trim().slice(0, 40) } : {}),
  }));
}

function parseProjectSteps(raw: string): ProjectStepOut[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
      .map((s, i) => ({
        index: i + 1,
        id: typeof s.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
        title: typeof s.title === "string" && s.title.trim() ? s.title.trim() : `第 ${i + 1} 步`,
        ...(typeof s.owner === "string" && s.owner.trim() ? { owner: s.owner.trim() } : {}),
      }));
  } catch {
    return [];
  }
}

function projectRowToOut(row: typeof projectsTable.$inferSelect): ProjectOut {
  const steps = parseProjectSteps(row.stepsJson);
  const totalSteps = Math.max(1, steps.length || row.totalSteps);
  const currentStep = Math.max(1, Math.min(totalSteps, row.currentStep));
  const legacy = steps.filter(step => row.status === "done" || step.index < currentStep)
    .map(step => ({index:step.index,at:null,imported:true}));
  const completed = row.completionJson == null ? legacy :
    z.array(completionShape).parse(JSON.parse(row.completionJson)).filter(c=>c.index<=totalSteps);
  return {
    roles: normalizeProjectRoles(row.rolesJson),
    pinned: !!row.pinned, pauseReason:row.pauseReason,
    criteria:z.array(criteriaShape).parse(JSON.parse(row.criteriaJson)),
    completed,
    id: row.id,
    revision: row.revision,
    hostManaged: row.hostUpdatedMs !== null,
    name: row.name,
    repo: row.repo,
    summary: row.summary,
    origin: row.origin,
    runMode: row.runMode,
    status: row.status,
    archiveState: row.archiveState ?? (row.status === "done" ? "sealed" : "ongoing"),
    currentStep,
    totalSteps,
    steps,
    currentOwner: row.currentOwner,
    milestoneInterval: row.milestoneInterval,
    completedSinceMilestone: row.completedSinceMilestone,
    milestonePendingApproval: row.milestonePendingApproval === 1,
    mapVersion: row.mapVersion,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const hostProjectShape = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(60),
  repo: z.string().max(160).optional().default(""),
  summary: z.string().max(400).optional().default(""),
  origin: z.enum(["new", "imported"]).optional().default("imported"),
  runMode: z.enum(["major-project", "daily-direct"]).optional().default("major-project"),
  status: z.enum(["active", "paused", "done"]).optional().default("active"),
  archiveState: z.enum(["ongoing", "sealed"]).optional(),
  currentStep: z.number().int().min(1).optional().default(1),
  totalSteps: z.number().int().min(1).optional().default(1),
  steps: z.array(projectStepShape).min(1).max(30),
  completed: z.array(completionShape).optional(),
  currentOwner: z.string().max(40).optional().default("chii"),
  milestoneInterval: z.number().int().min(1).max(6).optional().default(3),
  completedSinceMilestone: z.number().int().min(0).optional().default(0),
  milestonePendingApproval: z.boolean().optional().default(false),
  mapVersion: z.string().max(24).optional().default("v1"),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const STATUS_SORT_ORDER: Record<ProjectOut["status"], number> = {
  active: 0,
  paused: 1,
  done: 2,
};

async function ensureAndSyncProjects(ctx: Ctx, hostProjects: unknown[] = []): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(projectsTable);
  if (existing.length === 0) {
    const now = new Date();
    for (const seed of SEED_WORKBENCH_PROJECTS) {
      const steps = normalizeProjectSteps(seed.steps);
      await db
        .insert(projectsTable)
        .values({
          id: seed.id,
          name: seed.name,
          repo: seed.repo,
          summary: seed.summary,
          origin: seed.origin,
          runMode: seed.runMode,
          status: seed.status,
          currentStep: seed.currentStep,
          totalSteps: steps.length,
          stepsJson: JSON.stringify(steps),
          currentOwner: seed.currentOwner,
          milestoneInterval: seed.milestoneInterval,
          completedSinceMilestone: 0,
          milestonePendingApproval: 0,
          mapVersion: "v1",
          createdAt: now,
          // Fresh seed data must yield to an existing host record on the first read.
          updatedAt: hostProjects.some(h => hostProjectShape.safeParse(h).data?.name === seed.name)
            ? new Date(0) : now,
        })
        .onConflictDoNothing({ target: projectsTable.name });
    }
  }

  // 与主机侧 workbench-projects.json / step-maps/*.json 合并（CLI 新录项目或后台推进一步自动入库）。
  const currentRows = await db.select().from(projectsTable);
  const byName = new Map(currentRows.map((r) => [r.name, r]));

  for (const raw of hostProjects) {
    const parsed = hostProjectShape.safeParse(raw);
    if (!parsed.success) continue;
    const hp = parsed.data;
    const hostUpdatedMs = hp.updatedAt ? Date.parse(hp.updatedAt) : 0;
    const hostCreatedMs = hp.createdAt ? Date.parse(hp.createdAt) : (hostUpdatedMs || Date.now());
    const dbRow = byName.get(hp.name);
    const priorSteps = dbRow && parseProjectSteps(dbRow.stepsJson);
    const steps = normalizeProjectSteps(hp.steps);
    const clampedStep = Math.max(1, Math.min(steps.length, hp.currentStep));
    if (!dbRow) {
      await db
        .insert(projectsTable)
        .values({
          id: hp.id,
          hostUpdatedMs: hostUpdatedMs || 0,
          name: hp.name,
          repo: hp.repo,
          summary: hp.summary,
          origin: hp.origin,
          runMode: hp.runMode,
          status: hp.status,
          archiveState: hp.archiveState,
          currentStep: clampedStep,
          totalSteps: steps.length,
          stepsJson: JSON.stringify(steps),
          completionJson: hp.completed ? JSON.stringify(hp.completed) : null,
          currentOwner: hp.currentOwner,
          milestoneInterval: hp.milestoneInterval,
          completedSinceMilestone: hp.completedSinceMilestone,
          milestonePendingApproval: hp.milestonePendingApproval ? 1 : 0,
          mapVersion: hp.mapVersion,
          createdAt: new Date(Number.isFinite(hostCreatedMs) ? hostCreatedMs : Date.now()),
          updatedAt: new Date(Number.isFinite(hostUpdatedMs) && hostUpdatedMs > 0 ? hostUpdatedMs : Date.now()),
        })
        .onConflictDoNothing({ target: projectsTable.name });
    } else if (Number.isFinite(hostUpdatedMs) && hostUpdatedMs > (dbRow.hostUpdatedMs ?? dbRow.updatedAt.getTime())) {
      await db
        .update(projectsTable)
        .set({
          currentStep: clampedStep,
          totalSteps: steps.length,
          stepsJson: JSON.stringify(steps),
          completionJson: hp.completed ? JSON.stringify(hp.completed) : null,
          completedSinceMilestone: hp.completedSinceMilestone,
          milestonePendingApproval: hp.milestonePendingApproval ? 1 : 0,
          mapVersion: hp.mapVersion,
          status: hp.status,
          revision: dbRow.revision + 1,
          hostUpdatedMs,
          ...(dbRow.archiveState == null && hp.archiveState ? { archiveState: hp.archiveState } : {}),
          ...(dbRow.ownerOverride ? {} : { currentOwner: hp.currentOwner }),
          updatedAt: new Date(hostUpdatedMs),
        })
        .where(and(eq(projectsTable.id, dbRow.id), eq(projectsTable.revision, dbRow.revision)));
    } else if (hp.completed && dbRow.completionJson===null && hostUpdatedMs===dbRow.hostUpdatedMs &&
        hp.mapVersion===dbRow.mapVersion && dbRow.currentStep===clampedStep &&
        steps.length===priorSteps?.length && steps.every((step,i)=>priorSteps?.[i]?.id===step.id)) {
      // First read after migration may have the very same host timestamp.
      await db.update(projectsTable).set({completionJson:JSON.stringify(hp.completed),revision:dbRow.revision+1})
        .where(and(eq(projectsTable.id,dbRow.id),eq(projectsTable.revision,dbRow.revision)));
    } else if (dbRow.hostUpdatedMs === null && Number.isFinite(hostUpdatedMs) && hostUpdatedMs > 0) {
      // Adopt the clock without replaying a stale host snapshot over local progress.
      await db.update(projectsTable).set({ hostUpdatedMs, revision: dbRow.revision + 1 })
        .where(and(eq(projectsTable.id, dbRow.id), eq(projectsTable.revision, dbRow.revision)));
    }
  }

}

async function listProjectsSnapshot(ctx: Ctx): Promise<ProjectOut[]> {
  const finalRows = await ctx.db<typeof schema>().select().from(projectsTable);
  return finalRows
    .map(projectRowToOut)
    .sort((a, b) => {
      const diff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
      if (diff !== 0) return diff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

const cardShape = z.object({
  projectId:z.string().nullable(), stepId:z.string().nullable(), stepNumber:z.number().nullable(),
  stepVersion:z.string().nullable(), effect:z.string().nullable(),
  revision,
  id: z.string(),
  actor: z.string(),
  title: z.string(),
  summary: z.string(),
  changedFiles: z.array(z.string()),
  reviewBy: z.string().nullable(),
  reviewText: z.string().nullable(),
  nextStep: z.string(),
  nextIfNot: z.string().nullable(),
  commitSha: z.string().nullable(),
  screenshotUrl: z.string().nullable(),
  screenshotCaption: z.string().nullable(),
  status: z.enum(["waiting", "continued", "redirected", "paused"]),
  seen: z.boolean(),
  directionNote: z.string().nullable(),
  harvestKind: z.enum(["milestone", "decision"]).nullable(),
  harvestState: z.enum(["pending", "kept", "skipped"]).nullable(),
  designerNote: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});
type CardOut = z.infer<typeof cardShape>;

function parseFiles(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function toOut(ctx: Ctx, row: typeof table.$inferSelect): Promise<CardOut> {
  return {
    id: row.id,
    revision: row.revision,
    projectId:row.projectId, stepId:row.stepId, stepVersion:row.stepVersion,
    stepNumber:row.stepNumber, effect:row.effect,
    actor: row.actor,
    title: row.title,
    summary: row.summary,
    changedFiles: parseFiles(row.changedFiles),
    reviewBy: row.reviewBy ?? null,
    reviewText: row.reviewText ?? null,
    nextStep: row.nextStep,
    nextIfNot: row.nextIfNot ?? null,
    commitSha: row.commitSha ?? null,
    screenshotUrl: row.screenshotKey ? await ctx.blobs.getUrl(row.screenshotKey) : null,
    screenshotCaption: row.screenshotCaption ?? null,
    status: row.status,
    seen: row.seen === 1,
    directionNote: row.directionNote ?? null,
    harvestKind: row.harvestKind ?? null,
    harvestState: row.harvestState ?? null,
    designerNote: row.designerNote ?? null,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
  };
}

/**
 * 拍板唤醒：把一条已落库的拍板（含私密说明 note）写入主机本地私有通道
 * （stateDir/workbench-decision-outbox.json，mode 0600），绝不写公开
 * room-journal 分支。本机状态桥每 5 秒轮询私有通道、去重并敲门铃唤醒小叽。
 * DB 永远是主记录：本地通道写失败只留 decisionEventPending=1，
 * 不抛错、不回滚拍板，下次后台同步时补写。
 */
async function sendDecisionEvent(
  ctx: Ctx,
  row: typeof table.$inferSelect,
): Promise<boolean> {
  if (!row.decidedAt || row.status === "waiting") return false;
  const decision =
    row.status === "continued"
      ? ("continue" as const)
      : row.status === "redirected"
        ? ("redirect" as const)
        : ("pause" as const);
  try {
    const r = await ctx.executePrivileged(privileged.workbenchDecision, {
      cardId: row.id,
      decision,
      note: row.directionNote ?? null,
      decidedAt: row.decidedAt.toISOString(),
      seen: row.seen === 1,
    });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  await ctx
    .db<typeof schema>()
    .update(table)
    .set({ decisionEventPending: 0 })
    .where(eq(table.id, row.id));
  return true;
}

/** 补写所有待发拍板事件（每次最多 3 张）。 */
async function flushPendingDecisionEvents(ctx: Ctx) {
  const pending = await ctx
    .db<typeof schema>()
    .select()
    .from(table)
    .where(
      and(eq(table.decisionEventPending, 1), ne(table.status, "waiting")),
    )
    .limit(3);
  let allSent=true;
  for (const row of pending) if(!await sendDecisionEvent(ctx, row))allSent=false;
  return allSent;
}

/**
 * 作品集收割提醒的自动判断（拍板后触发，Jade 2026-12-16 选「接上」）：
 * - 里程碑卡 → milestone：过关后顺口问一句设计手记（选填，可跳过）。
 * - 带方案对比/取舍、或逐条确认的拍板 → decision：提醒「留这个」，
 *   留了小叽顺手把矛盾、方案利弊、为什么选这个收进 Memory 故事板。
 * - 普通小卡 → null，完全不打扰；Jade 想留可在卡上手动点「留进作品集」。
 * 先停（pause）不触发：还没定下来的事不收割。
 */
function classifyHarvest(
  row: typeof table.$inferSelect,
  decision: "continue" | "redirect" | "pause",
  note: string | null,
): "milestone" | "decision" | null {
  if (decision === "pause") return null;
  if (/里程碑/.test(row.title)) return "milestone";
  const text = `${row.title}\n${row.summary}\n${row.reviewText ?? ""}\n${note ?? ""}`;
  if (/方案\s*[ABＡＢ]|二选一|取舍|对比|选了|为什么选|逐条确认/.test(text)) return "decision";
  const numbered = row.summary
    .split("\n")
    .filter((l) => /^\s*(?:[1-9]\d*[.)、]|[-·•*])/.test(l)).length;
  if (numbered >= 2 && row.reviewText) return "decision";
  return null;
}

/**
 * Jade 点了「留这个」：把收割事件追加到同一条拍板事件通道，桥收到后
 * 只敲门铃唤醒小叽去收进故事板，绝不重跑下一步。写失败不回滚，
 * 卡上 kept 状态是主记录，小叽下次看工作台也能补收。
 */
async function sendHarvestEvent(
  ctx: Ctx,
  row: typeof table.$inferSelect,
): Promise<boolean> {
  if (row.harvestState !== "kept" || !row.harvestAt) return false;
  const project = row.title.match(/^\[([^\]]+)\]/)?.[1]?.trim() || "粉色别墅";
  const note = [
    `🎞️ 留进作品集：[${project}] ${row.title.replace(/^\[[^\]]+\]\s*/, "")}`,
    row.harvestKind === "milestone" ? "种类：里程碑" : "种类：拍板取舍",
    row.designerNote ? `设计手记原话：${row.designerNote}` : "设计手记：未留",
    "请小叽顺手收进 Memory 对应项目的故事板（01-storyboard.md），配图走 Google Drive 只贴链接。",
  ].join("｜").slice(0, 500);
  try {
    const r = await ctx.executePrivileged(privileged.workbenchDecision, {
      cardId: row.id,
      decision: "harvest-keep",
      note,
      decidedAt: row.harvestAt.toISOString(),
      seen: true,
    });
    return Boolean(r.ok);
  } catch {
    return false;
  }
}

async function readRow(ctx: Ctx, id: string) {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  if (!row) throw Error("这张卡找不到了，刷新后再试。");
  return row;
}

// Import the text-only host outbox into the actual waiting-card table.
const queuedReportShape=z.object({
  stepId:z.string().optional(), stepNumber:z.number().int().positive().optional(),
  stepVersion:z.string().optional(), effect:z.enum(["handoff","milestone","advance","record"]).optional(),
  id:z.string().regex(/^W-[0-9a-f]{32}$/),
  actor:z.string().trim().min(1).max(40),
  title:z.string().trim().min(1).max(120),
  summary:z.string().trim().min(1).max(2000),
  changedFiles:z.array(z.string().trim().min(1).max(300)).max(60),
  reviewBy:z.string().trim().max(40).optional(),
  reviewText:z.string().trim().max(4000).optional(),
  nextStep:z.string().trim().min(1).max(500),
  commitSha:z.string().trim().max(64).optional(),
}).strict();
const heartbeatShape = z.object({
  stepId:z.string().optional(),version:z.string().optional(),
  trail:z.array(z.object({at:z.number(),member:z.string(),stage:z.string()})).optional(),
  active: z.boolean(),
  project: z.string().optional(),
  member: z.string(),
  stage: z.string(),
  iter: z.number(),
  maxIters: z.number(),
  stepIndex: z.number().optional(),
  totalSteps: z.number().optional(),
  reviewTier: z.enum(["L0", "L1", "L2"]).optional(),
  runMode: z.enum(["major-project", "daily-direct"]).optional(),
  milestoneHint: z.string().optional(),
  alertText: z.string().optional(),
  title: z.string(),
  startedAt: z.number(),
  updatedAt: z.number(),
  timeoutMs: z.number(),
});
type HeartbeatOut = z.infer<typeof heartbeatShape>;

const deliveryShape = z.enum(["queued","blocked","failed","unconfirmed"]);
const receiptShape = z.object({cardId:z.string(), delivery:deliveryShape});
async function drainWorkbenchReports(ctx:Ctx) {
  const receipts = new Map<string, z.infer<typeof deliveryShape>>();
  const {reports}=await ctx.executePrivileged(privileged.readWorkbenchReports,{});
  const pulses: HeartbeatOut[] = [];
  const hostProjects: unknown[] = [];
  let syncDelayed = false;
  for(const raw of reports){
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "decisionReceipt"){
      const r = receiptShape.safeParse(raw);
      if(r.success) receipts.set(r.data.cardId,r.data.delivery);
      else syncDelayed = true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "syncDelayed"){
      syncDelayed = true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "heartbeat"){
      const parsedHb = heartbeatShape.safeParse(raw);
      if(parsedHb.success) pulses.push(parsedHb.data);
      else syncDelayed=true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "project"){
      if (!hostProjectShape.safeParse(raw).success) syncDelayed = true;
      else hostProjects.push(raw);
      continue;
    }
    const parsed=queuedReportShape.safeParse(raw);
    if(!parsed.success){syncDelayed = true; continue;}
    const r=parsed.data;
    try{
      assertPlainWords({标题:r.title,说明:r.summary,评审:r.reviewText,下一步:r.nextStep});
      if([r.title,r.summary,r.reviewText,r.nextStep,...r.changedFiles].some(s=>s&&/(?:\.aihouse[\\/]+runs|data:image\/|screenshot(?:Path)?)/i.test(s)))continue;
      await ctx.db<typeof schema>().insert(table).values({
        stepId:r.stepId,stepNumber:r.stepNumber,stepVersion:r.stepVersion,effect:r.effect,
        id:r.id,actor:r.actor,title:r.title,summary:r.summary,changedFiles:JSON.stringify(r.changedFiles),
        reviewBy:r.reviewBy??null,reviewText:r.reviewText??null,nextStep:r.nextStep,commitSha:r.commitSha??null,
        screenshotKey:null,screenshotCaption:null,status:"waiting",seen:0,
      }).onConflictDoNothing({target:table.id});
      const ack=await ctx.executePrivileged(privileged.ackWorkbenchReport,{id:r.id});
      if(!ack.ok)syncDelayed=true;
    }catch{syncDelayed = true; /* Keep the file for retry. */}
  }
  pulses.sort((a,b)=>b.updatedAt-a.updatedAt);
  return { heartbeat:pulses[0] ?? null, pulses, hostProjects, syncDelayed, receipts };
}

const syncTable=schema.workbenchSyncSnapshot;
const SYNC_MAX_AGE=60_000;
const SYNC_MIN_INTERVAL=8_000;
const SYNC_LEASE_MS=120_000;
const snapshotShape=z.object({
  pulses:z.array(heartbeatShape),
  receipts:z.array(receiptShape),
  syncDelayed:z.boolean(),
});
async function readWorkbenchSnapshot(ctx: Ctx) {
  const [row]=await ctx.db<typeof schema>().select({
    updatedAt:syncTable.updatedAt,snapshotJson:syncTable.snapshotJson,
  }).from(syncTable).where(eq(syncTable.id,1)).limit(1);
  if(row) try {
    const snap=snapshotShape.parse(JSON.parse(row.snapshotJson));
    return {...snap,heartbeat:snap.pulses[0]??null,
      receipts:new Map(snap.receipts.map(r=>[r.cardId,r.delivery])),
      syncDelayed:snap.syncDelayed||Date.now()-row.updatedAt>=SYNC_MAX_AGE};
  } catch { /* do not present invalid/absent snapshots as fresh */ }
  return {pulses:[],heartbeat:null,receipts:new Map<string,z.infer<typeof deliveryShape>>(),syncDelayed:true};
}
async function syncWorkbench(ctx: Ctx) {
  const db=ctx.db<typeof schema>();
  const now=Date.now();
  const token=crypto.randomUUID();
  const [claim]=await db.update(syncTable).set({leaseToken:token,leaseUntil:now+SYNC_LEASE_MS})
    .where(and(eq(syncTable.id,1),lte(syncTable.leaseUntil,now),lte(syncTable.updatedAt,now-SYNC_MIN_INTERVAL)))
    .returning({id:syncTable.id});
  if(!claim)return {ran:false,syncDelayed:(await readWorkbenchSnapshot(ctx)).syncDelayed};
  try{
    const drained=await drainWorkbenchReports(ctx);
    const sent=await flushPendingDecisionEvents(ctx).catch(()=>false);
    await ensureAndSyncProjects(ctx,drained.hostProjects);
    const syncDelayed=drained.syncDelayed||!sent;
    const [published]=await db.update(syncTable).set({
      updatedAt:Date.now(),
      snapshotJson:JSON.stringify({pulses:drained.pulses,receipts:[...drained.receipts].map(([cardId,delivery])=>({cardId,delivery})),syncDelayed}),
    }).where(and(eq(syncTable.id,1),eq(syncTable.leaseToken,token))).returning({id:syncTable.id});
    return {ran:!!published,syncDelayed:!published||syncDelayed};
  }catch{
    // Keep the previous snapshot, timestamps and original work on disk.
    return {ran:false,syncDelayed:true};
  }finally{
    await db.update(syncTable).set({leaseToken:null,leaseUntil:0})
      .where(and(eq(syncTable.id,1),eq(syncTable.leaseToken,token)));
  }
}

const changeShape = z.object({
  seq:z.number(), at:z.number(), project:z.string(), label:z.string(), cardId:z.string().nullable(),
});
const changes = schema.workbenchChanges;
export const workbenchActions = {
  syncWorkbenchHost: defineAction({
    description:"Authenticated bridge synchronization; does not approve or dispatch new work.",
    request:z.object({token:z.string().min(1).max(512)}),
    response:z.object({ran:z.boolean(),syncDelayed:z.boolean()}),
    privileged:[privileged.verifyMemberToken,privileged.workbenchDecision,privileged.readWorkbenchReports,privileged.ackWorkbenchReport],
    async handler(ctx,{token}){
      const {ok}=await ctx.executePrivileged(privileged.verifyMemberToken,{actor:"chii",token});
      if(!ok)throw Error("workbench host credential rejected");
      return syncWorkbench(ctx);
    },
  }),
  syncWorkbenchNow: defineAction({
    description:"Explicit workbench refresh and compatibility fallback; shares the host sync lease.",
    request:z.object({}),
    response:z.object({ran:z.boolean(),syncDelayed:z.boolean()}),
    privileged:[privileged.workbenchDecision,privileged.readWorkbenchReports,privileged.ackWorkbenchReport],
    async handler(ctx){return syncWorkbench(ctx);},
  }),
  listWorkbenchCards: defineAction({
    description:
      "List workbench checkpoint cards (newest first), live heartbeat, and registered projects with their current steps. Waiting cards never expire or auto-continue.",
    request: z.object({ summary: z.boolean().optional() }),
    response: z.object({
      pendingCount: z.number(), waitingActors: z.array(z.string()),
      cards: z.array(cardShape),
      pulses:z.array(heartbeatShape), changes:z.array(changeShape), serverTime:z.number(),
      meetingCount: z.number(),
      pendingMeetings:z.array(z.object({id:z.string(),question:z.string()})),
      deliveries: z.array(receiptShape.extend({title:z.string(),project:z.string()})),
      heartbeat: heartbeatShape.nullable().optional(),
      projects: z.array(projectShape).optional(),
      cardProjects: z.array(z.string()).optional(),
      syncDelayed: z.boolean(),
    }),
    async handler(ctx, {summary}) {
      const [snapshot,projects]=await Promise.all([readWorkbenchSnapshot(ctx),listProjectsSnapshot(ctx)]);
      const db = ctx.db<typeof schema>();
      const m = schema.workbenchMeetings;
      const pendingMeetings = await db.select({id:m.id,question:m.question}).from(m)
        .where(and(isNotNull(m.opinionsJson),isNull(m.conclusion))).orderBy(desc(m.createdAt));
      const reminders = (waiting: {title:string;actor:string}[]) => {
        const covered = new Set(waiting.map(row => cardProject(row.title)));
        const milestones = projects.filter(p => p.milestonePendingApproval && !covered.has(p.name));
        return {
          waitingActors: [...new Set(waiting.map(row => row.actor))],
          pendingCount: waiting.length + milestones.length,
          pendingMeetings, meetingCount: pendingMeetings.length,
          serverTime: Date.now(), syncDelayed: snapshot.syncDelayed,
        };
      };
      // Dock/home reads only: no queue consumption or privileged calls.
      if (summary) {
        const waiting = await db.select({actor:table.actor,title:table.title}).from(table)
          .where(eq(table.status, "waiting"));
        // 主页「最近动态」只看工作台动态（Jade 2026-12-21）：
        // summary 带最近 30 条工作台变化，不拉卡片全文。
        const recentChanges = await db.select().from(changes).orderBy(desc(changes.seq)).limit(30);
        return { ...reminders(waiting), cards: [], deliveries: [], changes: recentChanges, pulses: [] };
      }
      const recentChanges = await db.select().from(changes).orderBy(desc(changes.seq)).limit(50);
      // Preserve existing recent-card consumers, and never hide a waiting
      // checkpoint merely because over 100 newer records exist.
      const recent = await db.select().from(table).orderBy(desc(table.createdAt)).limit(100);
      const pending = await db.select().from(table).where(eq(table.status, "waiting")).orderBy(desc(table.createdAt));
      const rows = [...new Map([...recent, ...pending].map(row => [row.id, row])).values()]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      // Deduplicate project names in SQLite. Only fetch titles for cards
      // with an outstanding delivery, not all historical cards per poll.
      const cardFields={id:table.id,title:table.title,pending:table.decisionEventPending};
      const queued=await db.select(cardFields).from(table).where(eq(table.decisionEventPending,1));
      const receiptIds=[...snapshot.receipts.keys()];
      const noticeRows=new Map(queued.map(row=>[row.id,row]));
      for(let start=0;start<receiptIds.length;start+=400){
        const matches=await db.select(cardFields).from(table).where(inArray(table.id,receiptIds.slice(start,start+400)));
        for(const row of matches)noticeRows.set(row.id,row);
      }
      const deliveries=[...noticeRows.values()].flatMap(row=>{
        const delivery=row.pending?"queued" as const:snapshot.receipts.get(row.id);
        return delivery?[{cardId:row.id,title:row.title,project:cardProject(row.title),delivery}]:[];
      });
      const cardProjects=(await db.select({project:cardProjectSql}).from(table).groupBy(cardProjectSql)).map(row=>row.project);
      const cards: CardOut[] = [];
      for (const row of rows) cards.push(await toOut(ctx, row));
      return { ...reminders(pending), cards, deliveries, changes:recentChanges, pulses:snapshot.pulses,
        heartbeat:snapshot.heartbeat, projects, cardProjects };
    },
  }),

  listWorkbenchHistory: defineAction({
    description: "Read all decided cards for one project, including older records beyond the recent-card window. No state change.",
    request: z.object({ project: z.string().trim().min(1).max(120) }),
    response: z.object({ cards: z.array(cardShape), changes:z.array(changeShape) }),
    async handler(ctx, { project }) {
      const rows = await ctx.db<typeof schema>().select().from(table)
        .where(and(ne(table.status,"waiting"),sql`${cardProjectSql} = ${project}`)).orderBy(desc(table.createdAt)).limit(200);
      const cards: CardOut[] = [];
      for (const row of rows) if (cardProject(row.title) === project) cards.push(await toOut(ctx, row));
      const log = await ctx.db<typeof schema>().select().from(changes)
        .where(eq(changes.project,project)).orderBy(desc(changes.seq)).limit(200);
      return { cards, changes:log };
    },
  }),

  listWorkbenchProjects: defineAction({
    description:"Read the saved project snapshot without synchronizing or mutating it.",
    request:z.object({}),
    response:z.object({projects:z.array(projectShape)}),
    async handler(ctx){return {projects:await listProjectsSnapshot(ctx)};},
  }),

  draftWorkbenchProject: defineAction({
    description: "Turn a one-line idea into an editable project draft without creating a project or dispatching work.",
    request: z.object({ idea: z.string().trim().min(1).max(400) }),
    response: z.object({
      name: z.string().min(1).max(60),
      summary: z.string().min(1).max(400),
      steps: z.array(z.object({ title: z.string().min(1).max(120) })).min(1).max(30),
    }),
    async handler(_ctx, { idea }) {
      return buildProjectDraft(idea);
    },
  }),

  registerWorkbenchProject: defineAction({
    description:
      "Register a brand-new project (origin=new) or import an existing project along with its step map and current step (origin=imported). New projects and multi-step projects automatically lock into major-project mode. Plain human language required; never dispatches work.",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      repo: z.string().trim().max(160).default(""),
      summary: z.string().trim().max(400).default(""),
      origin: z.enum(["new", "imported"]).default("new"),
      runMode: z.enum(["major-project", "daily-direct"]).default("major-project"),
      status: z.enum(["active", "paused", "done"]).default("active"),
      steps: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(120),
            owner: z.string().trim().max(40).optional(),
          }),
        )
        .min(1)
        .max(30),
      archiveState: z.enum(["ongoing", "sealed"]).optional(),
      currentStep: z.number().int().min(1).default(1),
      currentOwner: z.string().trim().min(1).max(40).default("chii"),
      milestoneInterval: z.number().int().min(1).max(6).default(3),
    }),
    response: projectShape,
    async handler(ctx, args) {
      assertPlainWords({
        项目名: args.name,
        项目说明: args.summary,
        ...Object.fromEntries(args.steps.map((s, i) => [`第${i + 1}步`, s.title])),
      });
      await ensureAndSyncProjects(ctx);
      const db = ctx.db<typeof schema>();
      const [dup] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.name, args.name))
        .limit(1);
      if (dup) {
        throw Error(`项目「${args.name}」已经录过了，直接点开它就能改当前步骤。`);
      }
      const normalizedSteps = normalizeProjectSteps(args.steps);
      const currentStep = args.origin === "new"
        ? 1
        : Math.max(1, Math.min(normalizedSteps.length, args.currentStep));
      // 护栏：新建项目或多步骤项目强制走大项目模式；只有已有录入的单步小项才允许日常直通。
      const resolvedRunMode: "major-project" | "daily-direct" =
        args.origin === "new" || normalizedSteps.length > 1
          ? "major-project"
          : args.runMode;
      const now = new Date();
      const id = `P-${crypto.randomUUID().slice(0, 10)}`;
      const [inserted] = await db
        .insert(projectsTable)
        .values({
          id,
          name: args.name,
          repo: args.repo,
          summary: args.summary,
          origin: args.origin,
          runMode: resolvedRunMode,
          status: args.status,
          archiveState: args.archiveState,
          currentStep,
          totalSteps: normalizedSteps.length,
          stepsJson: JSON.stringify(normalizedSteps),
          currentOwner: args.currentOwner,
          milestoneInterval: args.milestoneInterval,
          completedSinceMilestone: 0,
          milestonePendingApproval: 0,
          mapVersion: "v1",
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!inserted) throw Error("项目没存上，再试一次。");
      const out = projectRowToOut(inserted);
      ctx.invalidateQueries(["workbenchCards"]);
      ctx.invalidateQueries(["workbenchProjects"]);
      return out;
    },
  }),

  updateWorkbenchProject: defineAction({
    description:
      "Update a registered workbench project's current step, status, owner, summary, repo, or step map.",
    request: z.object({
      id: z.string().min(1),
      pinned:z.boolean().optional(), pauseReason:z.string().trim().max(240).optional(),
      criteria:criteriaShape.optional(),
      archiveState: z.enum(["ongoing", "sealed"]).optional(),
      currentStep: z.number().int().min(1).optional(),
      status: z.enum(["active", "paused", "done"]).optional(),
      currentOwner: z.string().trim().min(1).max(40).optional(),
      roles: rolesShape.optional(),
      summary: z.string().trim().max(400).optional(),
      repo: z.string().trim().max(160).optional(),
      steps: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(120),
            owner: z.string().trim().max(40).optional(),
            id: z.string().trim().max(120).optional(),
          }),
        )
        .min(1)
        .max(30)
        .optional(),
      expectedRevision: revision,
      confirmProgress: z.boolean().optional(),
    }),
    response: projectShape,
    privileged: [privileged.workbenchProjectRoles],
    async handler(ctx, args) {
      const roles = args.roles ? normalizeProjectRoles(args.roles) : null;
      const roleProblems = roles ? checkProjectRoles(roles) : [];
      if (roleProblems.length) throw Error(roleProblems[0]);
      assertPlainWords({
        项目说明: args.summary,
        ...(args.steps ? Object.fromEntries(args.steps.map((s, i) => [`第${i + 1}步`, s.title])) : {}),
      });
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(projectsTable)
        .where(eq(projectsTable.id, args.id))
        .limit(1);
      if (!row) throw Error("这个项目找不到了，刷新后再试。");

      const project = projectRowToOut(row);
      const guarded = checkProjectEdit(project, args);
      const nextSteps = args.steps ? normalizeProjectSteps(args.steps) : project.steps;
      if (args.steps && nextSteps.length !== project.steps.length) throw Error("请保留原有步骤数量。");
      const totalSteps = Math.max(1, nextSteps.length);
      const nextStep = args.currentStep ?? row.currentStep;
      const nextRunMode: "major-project" | "daily-direct" =
        totalSteps > 1 ? "major-project" : row.runMode;

      // Shelf-only changes must not rewrite the locked step map, owner routes,
      // progress, or host progress timestamp. Other explicit edits retain the
      // existing update behavior.
      const patch: Partial<typeof projectsTable.$inferInsert> = { revision: row.revision + 1 };
      if (args.pinned !== undefined) patch.pinned = args.pinned ? 1 : 0;
      if (args.pauseReason !== undefined && args.status !== "paused") throw Error("请在暂挂项目时填写原因。");
      if (args.status === "paused") patch.pauseReason = args.pauseReason ?? "";
      if (args.status === "active") patch.pauseReason = "";
      if (args.criteria) {
        const c = args.criteria;
        if (c.version !== project.mapVersion || project.steps.filter(s=>s.id===c.stepId).length !== 1)
          throw Error("这一步已变化，请重新核对。");
        patch.criteriaJson = JSON.stringify([...project.criteria.filter(item =>
          item.version === c.version && item.stepId !== c.stepId), c]);
      }
      if (args.steps && nextSteps.some((step,i)=>step.id!==project.steps[i]?.id))
        throw Error("请保留原步骤编号。");
      if (args.currentStep !== undefined || args.status === "done") {
        const completed = project.completed.filter(c => c.index < Math.min(row.currentStep,nextStep));
        if (nextStep > row.currentStep || args.status === "done")
          completed.push({index:row.currentStep,at:new Date().toISOString(),imported:false});
        patch.completionJson = JSON.stringify(completed);
      }
      if (args.steps !== undefined) Object.assign(patch, {
        currentStep: nextStep, totalSteps, stepsJson: JSON.stringify(nextSteps), runMode: nextRunMode,
      });
      else if (args.currentStep !== undefined) patch.currentStep = nextStep;
      if (args.archiveState !== undefined) patch.archiveState = args.archiveState;
      if (args.status !== undefined) patch.status = args.status;
      if (args.currentOwner !== undefined) Object.assign(patch, { currentOwner: args.currentOwner, ownerOverride: 1 });
      if (args.summary !== undefined) patch.summary = args.summary;
      if (args.repo !== undefined) patch.repo = args.repo;
      // 角色只影响之后开工的施工单，不改步骤和进度，等拍板时也可以调整。
      if (roles) patch.rolesJson = JSON.stringify(roles);
      if (guarded || args.repo !== undefined || args.summary !== undefined || roles) patch.updatedAt = new Date();
      // Match the same [project] prefix as cardProject, including legacy villa cards.
      // Test at UPDATE time so a newly arrived card blocks a stale open panel.
      const noWaiting = sql`NOT EXISTS (
        SELECT 1 FROM workbench_cards WHERE status = 'waiting'
        AND COALESCE(NULLIF(CASE WHEN substr(title,1,1) = '[' AND instr(title, ']') > 2
          THEN trim(substr(title, 2, instr(title, ']') - 2)) END, ''), '粉色别墅') = ${row.name}
      )`;
      const [updated] = await db.update(projectsTable).set(patch)
        .where(and(eq(projectsTable.id, args.id), eq(projectsTable.revision, args.expectedRevision),
          guarded || args.archiveState !== undefined ? noWaiting : undefined))
        .returning();
      if (!updated) throw Error("项目已变化或有成果等你拍板，请刷新核对。");
      const out = projectRowToOut(updated);
      ctx.invalidateQueries(["workbenchCards"]);
      ctx.invalidateQueries(["workbenchProjects"]);
      if (roles) {
        const synced = await ctx.executePrivileged(privileged.workbenchProjectRoles, { project: updated.name, roles })
          .catch(() => ({ ok: false }));
        if (!synced.ok) throw Error("角色已保存在工作台，但还没同步到主机；新开工仍按旧分工。稍后再点一次保存。");
      }
      return out;
    },
  }),

  reportWorkbenchStep: defineAction({
    description:
      "Host/agent reporting only: file one finished repo step as a workbench card that stops at a checkpoint until Jade decides. A change summary is required; Screenshots are internal review evidence only; never attach them to a card. ALL card copy (title/summary/reviewText/nextStep/nextIfNot) must be plain human language Jade can read at a glance: who did what, what she taps, what happens when she taps it. No jargon (pipeline/typecheck/import/commit/verify/P0/penalty/盲审/流水线/返修) — the server rejects cards containing it.",
    request: z.object({
      step: z.object({projectId:z.string(),id:z.string(),version:z.string(),index:z.number().int().positive()}).optional(),
      actor: z.string().trim().min(1).max(40),
      title: z.string().trim().min(1).max(120),
      summary: z.string().trim().min(1).max(2000),
      changedFiles: z.array(z.string().trim().min(1).max(300)).max(60).default([]),
      reviewBy: z.string().trim().max(40).optional(),
      reviewText: z.string().trim().max(4000).optional(),
      nextStep: z.string().trim().min(1).max(500),
      nextIfNot: z.string().trim().max(500).optional(),
      commitSha: z.string().trim().max(64).optional(),
      screenshot: z
        .object({
          dataBase64: z.string().min(1).max(2_800_000),
          mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
          caption: z.string().trim().max(200).optional(),
        })
        .optional(),
    }),
    response: cardShape,
    async handler(ctx, args) {
      // actor 白名单（审计 P0）：报卡人只能是团队成员，
      // 不能任意字符串伪造。owner 守卫之外再收一层。
      if (!["chii","gemini","grok","gpt-chat","gpt-astra","gpt","codex","小叽","叽","Gemini","Grok","GPT"].includes(args.actor))
        throw Error("报卡人不在团队名单里。");
      assertPlainWords({
        标题: args.title,
        说明: args.summary,
        评审: args.reviewText,
        下一步: args.nextStep,
        不做会怎样: args.nextIfNot,
      });
      if(args.screenshot)throw Error("截图只给内部评审，不能发到工作台。");
      if (args.step) {
        const [project] = await ctx.db<typeof schema>().select().from(projectsTable)
          .where(eq(projectsTable.id,args.step.projectId)).limit(1);
        if (!project || project.name !== cardProject(args.title) || args.step.version !== project.mapVersion ||
            parseProjectSteps(project.stepsJson)[args.step.index-1]?.id !== args.step.id)
          throw Error("项目或步骤已变化，请刷新后再提交成果。");
      }
      const id = `W-${crypto.randomUUID()}`;
      const [row] = await ctx
        .db<typeof schema>()
        .insert(table)
        .values({
          id,
          actor: args.actor,
          projectId:args.step?.projectId,stepId:args.step?.id,stepNumber:args.step?.index,stepVersion:args.step?.version,
          title: args.title,
          summary: args.summary,
          changedFiles: JSON.stringify(args.changedFiles),
          reviewBy: args.reviewBy ?? null,
          reviewText: args.reviewText ?? null,
          nextStep: args.nextStep,
          nextIfNot: args.nextIfNot ?? null,
          commitSha: args.commitSha ?? null,
          screenshotKey:null,
          screenshotCaption:null,
          status: "waiting",
          seen: 0,
        })
        .returning();
      if (!row) throw Error("卡没报上，再试一次。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, row);
    },
  }),

  rewriteWorkbenchCardCopy: defineAction({
    description:
      "Host/agent only: rewrite an existing card's copy (title/summary/reviewText/nextStep/nextIfNot) into plain human language on waiting cards only. Changes require a new review. Same no-jargon rule as reporting a card.",
    request: z.object({
      id: z.string(),
      title: z.string().trim().min(1).max(120).optional(),
      summary: z.string().trim().min(1).max(2000).optional(),
      reviewText: z.string().trim().max(4000).optional(),
      nextStep: z.string().trim().min(1).max(500).optional(),
      nextIfNot: z.string().trim().max(500).optional(),
    }),
    response: cardShape,
    async handler(ctx, args) {
      assertPlainWords({
        标题: args.title,
        说明: args.summary,
        评审: args.reviewText,
        下一步: args.nextStep,
        不做会怎样: args.nextIfNot,
      });
      const original = await readRow(ctx, args.id);
      if (original.status !== "waiting") throw Error("已拍板的记录不能改写。");
      if (args.title && cardProject(args.title) !== cardProject(original.title)) throw Error("不能更换成果卡所属项目。");
      const patch: Partial<typeof table.$inferInsert> = {};
      if (args.title !== undefined) patch.title = args.title;
      if (args.summary !== undefined) patch.summary = args.summary;
      if (args.reviewText !== undefined) patch.reviewText = args.reviewText;
      if (args.nextStep !== undefined && args.nextStep !== original.nextStep) { patch.nextStep = args.nextStep; patch.effect = null; }
      if (args.nextIfNot !== undefined) patch.nextIfNot = args.nextIfNot;
      if (Object.entries(patch).every(([k, v]) => original[k as keyof typeof original] === v)) return toOut(ctx, original);
      patch.revision = original.revision + 1;
      patch.seen = 0;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set(patch)
        .where(and(eq(table.id, args.id), eq(table.revision, original.revision), eq(table.status, "waiting")))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  markWorkbenchSeen: defineAction({
    description:
      "Mark one workbench card as seen by Jade. A card cannot be decided (continue/redirect) until it has been seen; pausing is always allowed.",
    request: z.object({ id: z.string(), expectedRevision: revision }),
    response: cardShape,
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.status !== "waiting" || row.revision !== args.expectedRevision) throw Error("内容已变化，请重新展开核对。");
      if (row.seen === 1) return toOut(ctx, row);
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({ seen: 1 })
        .where(and(eq(table.id, args.id), eq(table.revision, args.expectedRevision), eq(table.status, "waiting")))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  decideWorkbenchCard: defineAction({
    description:
      "Jade decides one waiting workbench card: continue (run the proposed next step), redirect (requires her new-direction note), or pause (stop here for now). Continue/redirect are rejected while the card is unseen; there is no timeout, so an undecided card simply stays waiting. A successful decision (including note) is written ONLY to the host-local private decision outbox (never to public GitHub / room-journal) so the status bridge can ring the doorbell and wake Chii; if that write fails the card stays flagged pending and is retried on the next list read.",
    request: z.object({
      id: z.string(),
      expectedRevision: revision,
      decision: z.enum(["continue", "redirect", "pause"]),
      choices: z.array(z.object({
        index: z.number().int().nonnegative(), approved: z.boolean(), note: z.string().max(80),
      })).min(2).max(1000).optional(),
      note: z.string().trim().max(1000).optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchDecision],
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      checkDecision(row, args);
      let checkedProjectRevision: number | undefined;
      if (args.decision !== "pause" && row.projectId && row.stepId && row.stepNumber) {
        const [project] = await ctx.db<typeof schema>().select().from(projectsTable)
          .where(eq(projectsTable.id,row.projectId)).limit(1);
        if (!project || project.mapVersion !== row.stepVersion ||
            parseProjectSteps(project.stepsJson)[row.stepNumber-1]?.id !== row.stepId)
          throw Error("步骤计划已变，请先停下并核对新版成果。");
        checkedProjectRevision = project.revision;
      }
      if (args.choices && (args.note || args.decision === "pause" ||
          (args.decision === "redirect") !== args.choices.some(c => !c.approved))) {
        throw Error("勾选结果和拍板操作不一致，请重新核对。");
      }
      if (args.note?.startsWith("逐条确认：")) throw Error("请直接勾选要放行的条目。");
      if (args.decision === "redirect" && !args.note && !args.choices) {
        throw Error("改方向要先写一句新方向是什么。");
      }
      const status =
        args.decision === "continue"
          ? ("continued" as const)
          : args.decision === "redirect"
            ? ("redirected" as const)
            : ("paused" as const);
      const savedNote = args.choices ? itemizedNote(row.summary, args.choices) : args.note?.trim() || null;
      const harvestKind = classifyHarvest(row, args.decision, savedNote);
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({
          status,
          seen: row.seen,
          directionNote: savedNote,
          decidedAt: new Date(),
          decisionEventPending: 1,
          harvestKind,
          harvestState: harvestKind ? "pending" : null,
        })
        .where(and(eq(table.id,args.id),eq(table.status,"waiting"),eq(table.revision,args.expectedRevision),
          checkedProjectRevision === undefined ? undefined : sql`EXISTS (
            SELECT 1 FROM workbench_projects WHERE id=${row.projectId} AND revision=${checkedProjectRevision})`,
          args.decision === "pause" ? undefined : eq(table.seen, 1)))
        .returning();
      if (!next) throw Error("项目或拍板状态已经变化，请刷新后再核对。");
      // 拍板已落库（主记录）；事件写出失败不回滚，pending 标记会
      // 在下次列表读取时补写。桥轮询到事件后敲门铃唤醒小叽。
      await sendDecisionEvent(ctx, next);
      const [fresh] = await ctx
        .db<typeof schema>()
        .select()
        .from(table)
        .where(eq(table.id, args.id))
        .limit(1);
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, fresh ?? next);
    },
  }),

  answerWorkbenchHarvest: defineAction({
    description:
      "Jade answers the portfolio-harvest reminder on an already-decided card: keep （留这个） wakes Chii via the decision-event channel to file the decision capsule / milestone chapter into the Memory storyboard (images via Google Drive links only), optionally with her one-sentence designer note kept verbatim; skip （不用留） just records the choice and never nags again. Also allows manually keeping a decided card that got no automatic reminder. Never re-runs the card's next step.",
    request: z.object({
      id: z.string(),
      answer: z.enum(["keep", "skip"]),
      designerNote: z.string().trim().max(300).optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchDecision],
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.status === "waiting") throw Error("这张卡还没拍板，先拍板再决定留不留。");
      if (row.harvestState === "kept" && args.answer === "keep") return toOut(ctx, row);
      const note = args.designerNote?.trim() ? args.designerNote.trim() : null;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({
          harvestKind: row.harvestKind ?? "decision",
          harvestState: args.answer === "keep" ? "kept" : "skipped",
          designerNote: args.answer === "keep" ? (note ?? row.designerNote ?? null) : row.designerNote ?? null,
          harvestAt: new Date(),
        })
        .where(and(eq(table.id, args.id),
          row.harvestState === null ? sql`${table.harvestState} IS NULL` : eq(table.harvestState, row.harvestState)))
        .returning();
      if (!next) { // 并发已处理：读回现状，不重复唤醒（审计 P2）
        const fresh = await readRow(ctx, args.id);
        return toOut(ctx, fresh);
      }
      if (args.answer === "keep" && row.harvestState !== "kept") await sendHarvestEvent(ctx, next);
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),
};
