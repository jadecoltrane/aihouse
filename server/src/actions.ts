import { dailyChatActions } from "./daily-chat";
import { dispatchActions } from "./dispatch-tasks";
import { workbenchActions } from "./workbench";
import { meetingActions } from "./meetings";
import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, count, desc, eq, lt } from "drizzle-orm";
import {
emitTaskEvent,
ensureTaskEventSnapshot,
listRecentTaskEvents,
} from "./eventBus";
import * as schema from "./schema";
import { privileged } from "@space/privileged";
import { ownerOnly } from "./owner-guard";
const roomContextShape = z.object({rules: z.array(z.string()), residents: z.array(z.object({id:z.string(),name:z.string(),card:z.string(),reserved:z.boolean().optional()})), mood:z.string(), memories:z.array(z.string())});
const roomMessageShape = z.object({id:z.string(),seq:z.number(),author:z.string(),time:z.string(),summary:z.string(),body:z.string(),reply_to:z.string().nullable(),spot:z.string(),mood:z.string()});
const roomContextResult = z.object({context:roomContextShape,tokenUpperBound:z.number(),countKind:z.string()});

// The team as the user set it up: 叽 dispatches as 总执行官, Gemini does
// complex analysis and outward-facing writing, Grok writes long analysis,
// does web research and keeps up with the latest news, GPT executes code.
// Name/role/animal/sort are descriptive seed fields and re-sync from this
// list on every ensure (so a corrected role reaches rows seeded earlier);
// status and task only change through setMemberStatus (by the user tapping
// a desk, or by 叽 when dispatching and collecting work — never by polling).
const TEAM = [
  { id: "chii", name: "叽", role: "总执行官 · 中间站长", animal: "chick" as const, sort: 0 },
  { id: "gemini", name: "Gemini", role: "复杂分析 · 对外输出", animal: "gemini" as const, sort: 1 },
  { id: "grok", name: "Grok", role: "长分析 · 网上调研 · 最新时讯", animal: "grok" as const, sort: 2 },
  { id: "gpt-chat", name: "GPT Chat", role: "普通任务 · 命令行 6.2 Sol", animal: "codex" as const, sort: 3 },
  { id: "gpt-astra", name: "GPT Astra", role: "难任务 · 命令行 6.3 Astra", animal: "codex" as const, sort: 4 },
];

const STATUS_LABEL: Record<string, string> = {
  working: "开始干活",
  idle: "空闲下来",
};

/**
 * 逐级汇报触发词：成员（非叽）工作中任务文字含
 * 求助词或拍板词时，从事件总线既有入口发
 * status=stuck（前端汇报演出第三步人物入住时接回）。
 * 没有这些词就不发
 * stuck，绝不凭「工作超过 X 分钟」之类规则臆造卡住。
 */
const ESCALATION_KEYWORDS = [
  "求助",
  "卡住",
  "不会",
  "帮帮我",
  "需要拍板",
  "升级",
  "决定",
  "你定",
];

/** Activity is kept for the last 7 days only; older rows are cleaned up. */
async function pruneActivity(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  await db.delete(schema.activity).where(lt(schema.activity.createdAt, cutoff));
}

/** One-time backfill: completions already in the 7-day activity log
 *  become the first yard milestones, so the cumulative count starts
 *  from real recorded finishes rather than zero. */
async function ensureMilestones(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select({ id: schema.milestones.id })
    .from(schema.milestones)
    .limit(1);
  if (existing.length > 0) return;
  const acts = await db
    .select()
    .from(schema.activity)
    .orderBy(asc(schema.activity.id));
  const done = acts.filter(
    (a) => !a.text.includes("别墅派活 T-") && (a.text === "空闲下来" || a.text.startsWith("完成")),
  );
  if (done.length === 0) return;
  await db.insert(schema.milestones).values(
    done.map((a) => ({
      memberId: a.memberId,
      text: a.text.startsWith("完成：") ? a.text.slice(3) : "完成一项任务",
      createdAt: a.createdAt,
    })),
  );
}

async function ensureTeam(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  // Descriptive fields (name/role/animal/sort) follow the TEAM list above;
  // status/task/activity/updatedAt of existing rows are left untouched.
  for (const m of TEAM) {
    await db
      .insert(schema.members)
      .values({ ...m, status: "idle" as const, task: "" })
      .onConflictDoUpdate({
        target: schema.members.id,
        set: { name: m.name, role: m.role, animal: m.animal, sort: m.sort },
      });
  }
}

const taskEventShape = z.object({
  id: z.string(),
  agent: z.string(),
  title: z.string(),
  type: z.enum(["kitchen", "bookshelf", "desk", "meeting", "workstation"]),
  status: z.enum(["working", "done", "stuck"]),
  // 行写入时刻：灶台快捷卡片按「今天」筛任务事件用，
  // 事件总线协议本身不读它。
  created_at: z.string().optional(),
});

const memberShape = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  animal: z.enum(["chick", "gemini", "grok", "codex"]),
  status: z.enum(["working", "idle"]),
  /** 蓝绿灯：working 时 self=自己在跑（绿灯），delegated=只有子线程在跑（蓝灯）；idle 时 null。 */
  activity: z.enum(["self", "delegated"]).nullable(),
  task: z.string(),
  updated_at: z.string(),
  /** 队员状态值（Jade 2026-12-21）：饥饿/好感/精力 0–100，
   *  按真实信号算——作息时钟、工作状态与时长、和 Jade 的
   *  聊天量与完成量，不编随机数。 */
  stats: z.object({
    hunger: z.number(), affection: z.number(), energy: z.number(),
  }),
});

const clamp100 = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
/** 每人作息小偏移：小叽起得早、Gemini 夜猫、Grok 晚起、GPT 规律。 */
const MEMBER_RHYTHM: Record<string, { wake: number; hunger: number }> = {
  chii: { wake: -0.5, hunger: 4 },
  gemini: { wake: 1.5, hunger: -2 },
  grok: { wake: 1, hunger: 7 },
  "gpt-chat": { wake: 0, hunger: 0 },
  "gpt-astra": { wake: 0, hunger: 0 },
};
async function memberStats(ctx: Ctx, rows: { id: string; status: string; updatedAt: Date }[]) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const shanghai = new Date(now + 8 * 3600000);
  const hour = shanghai.getUTCHours() + shanghai.getUTCMinutes() / 60;
  // 好感：和 Jade 的真实聊天量（单聊全算、群聊四人均摊）
  // + 真实完成量，封顶不刷爆。
  const inputs = await db.select({
    channel: schema.dailyChatInputs.conversationId, n: count(),
  }).from(schema.dailyChatInputs).groupBy(schema.dailyChatInputs.conversationId);
  const done = await db.select({
    memberId: schema.milestones.memberId, n: count(),
  }).from(schema.milestones).groupBy(schema.milestones.memberId);
  const inputCount = (id: string) =>
    (inputs.find(i => i.channel === id)?.n ?? 0) +
    (id.startsWith("gpt") ? (inputs.find(i => i.channel === "gpt")?.n ?? 0) : 0) +
    (inputs.find(i => i.channel === "group")?.n ?? 0) / 4;
  const doneCount = (id: string) =>
    done.filter(d => d.memberId === id || (id.startsWith("gpt") && d.memberId.startsWith("gpt")))
      .reduce((sum, d) => sum + d.n, 0);
  const meals = [7.5, 12, 18.5];
  return new Map(rows.map(row => {
    const rhythm = MEMBER_RHYTHM[row.id] ?? { wake: 0, hunger: 0 };
    const dayHour = hour - rhythm.wake;
    // 精力：清晨满格、白天缓降、深夜见底；工作中再扣，
    // 连轴转越久扣得越多。
    let energy = dayHour < 7 ? 22 + Math.max(0, dayHour) * 2
      : dayHour < 10 ? 88
      : dayHour < 18 ? 88 - (dayHour - 10) * 3.4
      : dayHour < 23 ? 61 - (dayHour - 18) * 5
      : 30;
    if (row.status === "working") {
      const mins = Math.max(0, (now - row.updatedAt.getTime()) / 60000);
      energy -= 10 + Math.min(14, mins / 12);
    }
    // 饥饿：距上一餐越久越饿，饭点回落；深夜不饿。
    const lastMeal = [...meals].reverse().find(m => hour >= m) ?? 18.5 - 24;
    const hunger = hour < 6.5 ? 18 : (hour - lastMeal) * 17 + rhythm.hunger;
    const affection = 38 + Math.min(38, inputCount(row.id) * 1.6) + Math.min(22, doneCount(row.id) * 2);
    return [row.id, {
      hunger: clamp100(hunger), affection: clamp100(affection), energy: clamp100(energy),
    }] as const;
  }));
}

const rawActions = {
  ...dispatchActions,
  ...workbenchActions,
  ...meetingActions,
  ...dailyChatActions,
  getRoomJournal: defineAction({
    description: "Read the journal for display only; never dispatches or changes member activity.",
    request: z.object({}),
    response: roomContextResult.extend({messages:z.array(roomMessageShape),readers:z.record(z.string(),z.object({contextTokens:z.number().nullable(),readTokens:z.number().nullable()})),revision:z.string()}),
    privileged: [privileged.roomView],
    async handler(ctx) { return ctx.executePrivileged(privileged.roomView, {}); },
  }),
  editRoomRules: defineAction({
    description: "Update the house rules in the journal branch; no member events.",
    request: z.object({rules:z.array(z.string().max(400)).max(40),revision:z.string().max(200)}),
    response: roomContextResult,
    privileged: [privileged.roomEditRules],
    async handler(ctx,args) { return ctx.executePrivileged(privileged.roomEditRules, args); },
  }),
  getTeam: defineAction({
    description:
      "Returns the AI team members (叽/Gemini/Grok/Codex) with status and current task, recent P3 task events, recent activity, and completed-task milestones for the yard souvenirs.",
    request: z.object({ preview: z.object({ activity: z.boolean(), milestones: z.boolean() }).optional() }),
    response: z.object({
      members: z.array(memberShape),
      events: z.array(taskEventShape),
      activity: z.array(
        z.object({
          id: z.number(),
          member_id: z.string(),
          member_name: z.string(),
          text: z.string(),
          created_at: z.string(),
        }),
      ),
      milestones: z.array(
        z.object({
          id: z.number(),
          member_id: z.string(),
          member_name: z.string(),
          text: z.string(),
          created_at: z.string(),
        }),
      ),
      completed_total: z.number(),
    }),
    async handler(ctx, {preview}) {
      await ensureTeam(ctx);
      await ensureMilestones(ctx);
      await pruneActivity(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.members)
        .orderBy(asc(schema.members.sort));
      await ensureTaskEventSnapshot(ctx, rows);
      const events = preview ? [] : await listRecentTaskEvents(
        ctx,
        rows.map((row) => row.id),
      );
      const acts = await db
        .select()
        .from(schema.activity)
        .orderBy(desc(schema.activity.id))
        .limit(preview?.activity ? 4 : 300);
      const nameById = new Map(rows.map((r) => [r.id, r.name]));
      const miles = await db
        .select()
        .from(schema.milestones)
        .orderBy(desc(schema.milestones.id))
        .limit(preview?.milestones ? 4 : 200);
      const totalRows = await db
        .select({ value: count() })
        .from(schema.milestones);
      const stats = preview ? null : await memberStats(ctx, rows);
      return {
        members: preview ? [] : rows.map((r) => ({
          id: r.id,
          name: r.name,
          role: r.role,
          animal: r.animal,
          status: r.status,
          activity: r.activity ?? null,
          task: r.task,
          updated_at: r.updatedAt.toISOString(),
          stats: stats?.get(r.id) ?? { hunger: 0, affection: 0, energy: 0 },
        })),
        events,
        activity: acts.map((a) => ({
          id: a.id,
          member_id: a.memberId,
          member_name: nameById.get(a.memberId) ?? (a.memberId==="codex"?"旧 GPT":a.memberId),
          text: a.text,
          created_at: a.createdAt.toISOString(),
        })),
        milestones: miles.map((m) => ({
          id: m.id,
          member_id: m.memberId,
          member_name: nameById.get(m.memberId) ?? (m.memberId==="codex"?"旧 GPT":m.memberId),
          text: m.text,
          created_at: m.createdAt.toISOString(),
        })),
        completed_total: totalRows[0]?.value ?? miles.length,
      };
    },
  }),

  /** 轻量状态订阅：只给底部成员栏用（状态灯＋最新动态一句）。
   *  状态一变只失效这个键，不再拉 getTeam 的全量
   *  （100 事件＋300 动态＋200 完成记录），免得每次
   *  变状态都整树重渲染。抽屉的动态／完成记录仍走
   *  getTeam，打开抽屉时再读。 */
  getMemberStatus: defineAction({
    description:
      "Lightweight member status for the bottom member bar only: the four members with status/activity/task plus the single latest activity line. Status changes invalidate only this key so the 3D scene is never re-fetched or re-rendered with them.",
    request: z.object({}),
    response: z.object({
      members: z.array(memberShape),
      latestActivity: z
        .object({
          id: z.number(),
          member_name: z.string(),
          text: z.string(),
          created_at: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx) {
      await ensureTeam(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.members)
        .orderBy(asc(schema.members.sort));
      const nameById = new Map(rows.map((r) => [r.id, r.name]));
      const latest = await db
        .select()
        .from(schema.activity)
        .orderBy(desc(schema.activity.id))
        .limit(1);
      const a = latest[0];
      const stats = await memberStats(ctx, rows);
      return {
        members: rows.map((r) => ({
          id: r.id,
          name: r.name,
          role: r.role,
          animal: r.animal,
          status: r.status,
          activity: r.activity ?? null,
          task: r.task,
          updated_at: r.updatedAt.toISOString(),
          stats: stats.get(r.id) ?? { hunger: 0, affection: 0, energy: 0 },
        })),
        latestActivity: a
          ? {
              id: a.id,
              member_name: nameById.get(a.memberId) ?? (a.memberId==="codex"?"旧 GPT":a.memberId),
              text: a.text,
              created_at: a.createdAt.toISOString(),
            }
          : null,
      };
    },
  }),

  setMemberStatus: defineAction({
    description:
      "Updates one team member's status (working/idle) and current task; call this when dispatching work to Gemini/Grok/Codex and when they finish. activity is only meaningful when working: self means the member is running the work themselves (green light), delegated means only their dispatched subagents are running (blue light); omit it and working defaults to self.",
    request: z.object({
      memberId: z.enum(["chii", "gemini", "grok", "gpt-chat", "gpt-astra"]),
      status: z.enum(["working", "idle"]),
      task: z.string().trim().max(120).default(""),
      activity: z.enum(["self", "delegated"]).optional(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      await ensureTeam(ctx);
      await ensureMilestones(ctx);
      const db = ctx.db<typeof schema>();
      const memberRows = await db
        .select()
        .from(schema.members)
        .orderBy(asc(schema.members.sort));
      await ensureTaskEventSnapshot(ctx, memberRows);
      const prev = memberRows.find((row) => row.id === args.memberId);
      const task = args.status === "idle" ? "" : args.task;
      const activity =
        args.status === "idle" ? null : (args.activity ?? "self");
      // 同状态同任务重复调用直接早退：不写 updatedAt、不
      // 插动态行、不发失效，免得无谓刷新让空间闪一下。
      if (
        prev &&
        prev.status === args.status &&
        (prev.activity ?? null) === activity &&
        prev.task === task
      ) {
        return { ok: true };
      }
      await db
        .update(schema.members)
        .set({ status: args.status, activity, task, updatedAt: new Date() })
        .where(eq(schema.members.id, args.memberId));
      const finished =
        prev?.status === "working" && args.status === "idle";
      // Dispatch receipts, not a lease ending, determine whether a named task succeeded.
      const namedDispatch=prev?.task?.includes("别墅派活 T-")??false;
      if (finished && !namedDispatch) {
        await db.insert(schema.milestones).values({
          memberId: args.memberId,
          text: prev.task || "完成一项任务",
        });
      }
      const label = STATUS_LABEL[args.status] ?? args.status;
      await db.insert(schema.activity).values({
        memberId: args.memberId,
        text:
          finished && namedDispatch
            ? `结束：${prev.task}`
            : finished && prev.task
            ? `完成：${prev.task}`
            : task
              ? `${label}：${task}`
              : label,
      });
      await pruneActivity(ctx);
      // P3 事件总线触发源：只挂在这个程序钩子上，状态或
      // 任务真的变了才推。空闲→工作中是派活，工作中换
      // 任务是重新派活，工作中→空闲是完成；同状态同任务
      // 重复调用不推。逐级汇报：成员（非叽）工作中任务
      // 文字含求助/拍板词时改发 stuck（代替 working，
      // 免得纸飞机派活和汇报演出重复走一遍），前端订阅
      // stuck 走 reporting 链；叽自己不向自己汇报，
      // 照常 working。成员状态本身仍是 working，胶囊/
      // 工位暖灯按 stuck=手头有活照常计。
      if (prev) {
        if (
          args.status === "working" &&
          (prev.status === "idle" || prev.task !== task)
        ) {
          const stuck =
            args.memberId !== "chii" &&
            ESCALATION_KEYWORDS.some((keyword) => task.includes(keyword));
          await emitTaskEvent(ctx, {
            agent: args.memberId,
            title: task,
            status: stuck ? "stuck" : "working",
          });
        } else if (prev.status === "working" && args.status === "idle") {
          await emitTaskEvent(ctx, {
            agent: args.memberId,
            title: prev.task,
            status: "done",
          });
        }
      }
      // 定向失效前端轻量状态查询：已打开的页面收到失效通知后
      // 只重读 getMemberStatus（4 人状态＋最新动态一句），
      // 不再拉 getTeam 全量，免得每次变状态都整树重渲染。
      // 抽屉的动态／完成记录走 getTeam 的 30 秒轮询和打开
      // 抽屉时重读。P3 事件总线（人物入住后接回）如需
      // 即时推事件，到时再把 ["team"] 加回失效列表。
      ctx.invalidateQueries(["memberStatus"]);
      return { ok: true };
    },
  }),
} satisfies ActionsModule;

/** 全站 owner 守卫：分享后非主人一律拒绝（见 owner-guard.ts）。 */
export const Actions = ownerOnly(rawActions);
