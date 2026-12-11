import type { Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

/**
 * P3 统一事件总线（服务端触发源）。
 *
 * 对外协议只有 { id, agent, title, type, status }：
 * - id：task_events 的单调递增行号转字符串，前端靠它去重和排序；
 * - agent：成员 id（chii / gemini / grok / codex）；
 * - title：任务文字（完成事件带刚完成的那项任务）；
 * - type：按任务关键词推断的任务类型；
 * - status：working（派活/换任务）/ done（完成）/ stuck（卡住）。
 * listRecentTaskEvents 另外带 created_at（行写入时刻），
 * 只供灶台快捷卡片按「今天」筛任务事件，总线协议不变。
 *
 * 现在只有 setMemberStatus 这个程序钩子调用 emitTaskEvent：
 * 状态或任务真的变了才写事件，重复调用同一状态不重复推送。
 * 前端靠 setMemberStatus 的 invalidateQueries(["team"])
 * 失效通知与平台 viewer 推送频道，重新读取 getTeam
 * 里的近期事件，
 * 再由前端中央分发器统一派发给胶囊、工位暖灯、小光团、
 * 纸飞机、礼盒和打字等订阅者；这里不做轮询。
 */
export type TaskEventType =
  | "kitchen"
  | "bookshelf"
  | "desk"
  | "meeting"
  | "workstation";
export type TaskEventStatus = "working" | "done" | "stuck";
export type TaskEvent = {
  id: string;
  agent: string;
  title: string;
  type: TaskEventType;
  status: TaskEventStatus;
  /** 行写入时刻（ISO）；只有 listRecentTaskEvents 带，
   *  emitTaskEvent 的返回值不带。 */
  created_at?: string;
};

/** 关键词 → type，顺序匹配、先匹配到的为准；都不中落到
 *  workstation（该成员自己的工位）。这是唯一的分类实现，
 *  小光团飞去哪件家具只读事件里的 type，不再自己推断。 */
const TASK_TYPE_RULES: { type: TaskEventType; keywords: string[] }[] = [
  { type: "kitchen", keywords: ["做饭", "菜", "厨房", "灶"] },
  { type: "bookshelf", keywords: ["书", "读", "查", "资料", "文章", "稿"] },
  { type: "desk", keywords: ["代码", "修", "改", "写", "开发", "测试", "BUG"] },
  { type: "meeting", keywords: ["开会", "讨论", "聊", "评审"] },
];

export function taskTypeForTitle(title: string): TaskEventType {
  const upper = title.toUpperCase();
  for (const rule of TASK_TYPE_RULES) {
    if (rule.keywords.some((keyword) => upper.includes(keyword.toUpperCase())))
      return rule.type;
  }
  return "workstation";
}

type MemberSnapshot = {
  id: string;
  status: "working" | "idle";
  task: string;
};

/**
 * 旧数据第一次接入事件总线时，为每人补一条当前状态快照，
 * 这样页面刚加载就能用同一套协议点亮胶囊/暖灯/小光团，
 * 不需要前端再拿 members.status 做一份初始 diff。
 * 已有任何事件后不再补，避免把历史状态误当新事件重播。
 */
export async function ensureTaskEventSnapshot(
  ctx: Ctx,
  members: MemberSnapshot[],
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select({ id: schema.taskEvents.id })
    .from(schema.taskEvents)
    .limit(1);
  if (existing.length > 0 || members.length === 0) return;
  await db.insert(schema.taskEvents).values(
    members.map((member) => ({
      agent: member.id,
      title: member.status === "working" ? member.task : "",
      type:
        member.status === "working"
          ? taskTypeForTitle(member.task)
          : ("workstation" as const),
      status:
        member.status === "working"
          ? ("working" as const)
          : ("done" as const),
    })),
  );
}

/**
 * 唯一的事件 emit 入口。
 *
 * 卡住也从这里发：
 * `emitTaskEvent(ctx, { agent, title, status: "stuck" })`，
 * 再调用 ctx.invalidateQueries(["team"]) 通知打开的页面。
 * 现在唯一的 stuck 来源是 setMemberStatus：成员任务
 * 文字含求助/拍板词（逐级汇报，见 actions.ts 的
 * ESCALATION_KEYWORDS）时发 stuck，绝不凭“工作超过
 * 多少分钟”之类规则臆造卡住事件。
 *
 * 与该成员最新事件完全相同（agent/title/type/status 都同）
 * 时直接去重返回 null；同一成员短时间内重复派活以最新
 * 写入的事件为准，前端状态也只保留最新一条。
 */
export async function emitTaskEvent(
  ctx: Ctx,
  input: {
    agent: string;
    title: string;
    status: TaskEventStatus;
    type?: TaskEventType;
  },
): Promise<TaskEvent | null> {
  const db = ctx.db<typeof schema>();
  const type = input.type ?? taskTypeForTitle(input.title);
  const latestRows = await db
    .select()
    .from(schema.taskEvents)
    .where(eq(schema.taskEvents.agent, input.agent))
    .orderBy(desc(schema.taskEvents.id))
    .limit(1);
  const latest = latestRows[0];
  if (
    latest &&
    latest.title === input.title &&
    latest.type === type &&
    latest.status === input.status
  ) {
    return null;
  }
  const inserted = await db
    .insert(schema.taskEvents)
    .values({
      agent: input.agent,
      title: input.title,
      type,
      status: input.status,
    })
    .returning({ id: schema.taskEvents.id });
  const row = inserted[0];
  if (!row) return null;
  return {
    id: String(row.id),
    agent: input.agent,
    title: input.title,
    type,
    status: input.status,
  };
}

/** 近期事件按 id 从旧到新返回，并保证每位成员的最新
 *  事件都在其中（胶囊/暖灯靠它恢复当前状态）；前端总线
 *  靠 id 去重，重复读到同一批事件不会重复触发订阅者。 */
export async function listRecentTaskEvents(
  ctx: Ctx,
  agents: string[],
  limit = 100,
): Promise<TaskEvent[]> {
  const db = ctx.db<typeof schema>();
  const recent = await db
    .select()
    .from(schema.taskEvents)
    .orderBy(desc(schema.taskEvents.id))
    .limit(limit);
  const byId = new Map(recent.map((row) => [row.id, row]));
  for (const agent of agents) {
    const latestRows = await db
      .select()
      .from(schema.taskEvents)
      .where(eq(schema.taskEvents.agent, agent))
      .orderBy(desc(schema.taskEvents.id))
      .limit(1);
    const latest = latestRows[0];
    if (latest) byId.set(latest.id, latest);
  }
  return [...byId.values()]
    .sort((a, b) => a.id - b.id)
    .map((row) => ({
      id: String(row.id),
      agent: row.agent,
      title: row.title,
      type: row.type,
      status: row.status,
      created_at: row.createdAt.toISOString(),
    }));
}
