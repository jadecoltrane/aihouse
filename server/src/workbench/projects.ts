// workbench 拆分（2026-12-21）：projects 职责，纯搬运。
// action 薄封装在 ../workbench.ts。
import { normalizeProjectRoles } from "../project-roles.mjs";
import { z } from "@hatch/space-sdk";
import { and, eq } from "drizzle-orm";
import * as schema from "../schema";
import type { Ctx } from "@hatch/space-sdk";

export const projectsTable = schema.workbenchProjects;

export const projectStepShape = z.object({
  index: z.number().int().min(1),
  id: z.string(),
  title: z.string(),
  owner: z.string().optional(),
});

export type ProjectStepOut = z.infer<typeof projectStepShape>;

export const revision = z.number().int().positive();

export const criteriaShape = z.object({
  stepId: z.string().min(1).max(120), version: z.string().min(1).max(24),
  goal: z.string().trim().max(300), proof: z.string().trim().max(300), check: z.string().trim().max(300),
});

export const completionShape = z.object({
  index:z.number().int().positive(), at:z.string().nullable(), imported:z.boolean(),
});

export const roleMember = z.enum(["chii", "gpt-chat", "gpt-astra", "gemini", "grok"]);

export const rolesShape = z.object({
  builder: roleMember, architect: roleMember, artist: roleMember, reviewer: roleMember, translator: roleMember,
});

export const projectShape = z.object({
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

export type ProjectOut = z.infer<typeof projectShape>;

/** 首次初始化时自动录入仓库里已确认的真实项目与当前步骤（不编造进度）。 */

/** 首次初始化时自动录入仓库里已确认的真实项目与当前步骤（不编造进度）。 */
export const SEED_WORKBENCH_PROJECTS: Array<{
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

export function normalizeProjectSteps(steps: Array<{ title: string; owner?: string; id?: string }>): ProjectStepOut[] {
  return steps.map((s, i) => ({
    index: i + 1,
    id: typeof s.id === "string" && s.id.trim() ? s.id.trim() : `S${i + 1}`,
    title: s.title.trim().slice(0, 120),
    ...(s.owner?.trim() ? { owner: s.owner.trim().slice(0, 40) } : {}),
  }));
}

export function parseProjectSteps(raw: string): ProjectStepOut[] {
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

export function projectRowToOut(row: typeof projectsTable.$inferSelect): ProjectOut {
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

export const hostProjectShape = z.object({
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

export const STATUS_SORT_ORDER: Record<ProjectOut["status"], number> = {
  active: 0,
  paused: 1,
  done: 2,
};

export async function ensureAndSyncProjects(ctx: Ctx, hostProjects: unknown[] = []): Promise<void> {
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

export async function listProjectsSnapshot(ctx: Ctx): Promise<ProjectOut[]> {
  const finalRows = await ctx.db<typeof schema>().select().from(projectsTable);
  return finalRows
    .map(projectRowToOut)
    .sort((a, b) => {
      const diff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
      if (diff !== 0) return diff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}
