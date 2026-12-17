import type { Ctx } from "@hatch/space-sdk";
import { and, desc, eq, gt, inArray, lt, ne, sql } from "drizzle-orm";
import * as schema from "./schema";
import { CHAT_CHANNELS, chatWindow, validateReplies, type ChatChannel, type ChatHistoryTurn } from "./daily-chat-core.mjs";

const table = schema.dailyChatTurns;
const conversations = schema.dailyChatConversations;
const frequency = schema.dailyChatFrequency;
const STALE_MS = 120_000;
const PAGE_SIZE = 30;
type Generator = (args: { channel: ChatChannel; message: string; history: ChatHistoryTurn[]; autonomous: boolean }) => Promise<unknown>;
type ChatRequest = { channel: ChatChannel; generation: number; requestId: string; message: string };

/** 自主闲聊的两种来源共用同一套校验/频控：catchup_* 是 Jade 回屋时
 *  补的，scheduled_* 是后台定时在真实时刻生成的。kind 是唯一区别，
 *  前端只给 catchup_* 标「回屋时补聊」。 */
export function isAutonomousKind(kind: string): boolean {
  return kind === "catchup_group" || kind === "catchup_direct" || kind === "scheduled_group" || kind === "scheduled_direct";
}

function toTurn(row: typeof table.$inferSelect) {
  const autonomous = isAutonomousKind(row.kind);
  const replies = row.status === "complete" && row.kind !== "work_record"
    ? validateReplies(JSON.parse(row.repliesJson), row.conversationId, { stored: true, autonomous })
    : [];
  return {
    seq: row.seq, requestId: row.requestId, conversationId: row.conversationId, generation: row.generation,
    kind: row.kind, unreadCount: row.unreadCount, message: row.message, status: row.status, replies,
    createdAt: row.createdAt, completedAt: row.completedAt,
    retryable: row.kind === "jade" && (row.status === "failed" || (row.status === "generating" && Date.now() - row.updatedAt >= STALE_MS)),
  };
}

async function findTurn(ctx: Ctx, requestId: string) {
  const [row] = await ctx.db<typeof schema>().select().from(table).where(eq(table.requestId, requestId)).limit(1);
  return row;
}

async function conversation(ctx: Ctx, channel: ChatChannel) {
  const [row] = await ctx.db<typeof schema>().select().from(conversations).where(eq(conversations.id, channel)).limit(1);
  if (!row) throw Error("聊天还没准备好，请刷新。");
  return row;
}

export async function listDailyChat(ctx: Ctx, { channel, before }: { channel: ChatChannel; before?: number }) {
  const current = await conversation(ctx, channel);
  const rows = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.conversationId, channel), eq(table.generation, current.generation),
      before === undefined ? undefined : lt(table.seq, before),
      sql`(${table.kind} = 'jade' OR ${table.status} = 'complete' OR ${table.updatedAt} > ${Date.now() - STALE_MS})`))
    .orderBy(desc(table.seq)).limit(PAGE_SIZE + 1);
  // Do not offer stale pages following a concurrent clear.
  if ((await conversation(ctx, channel)).generation !== current.generation) return { generation: (await conversation(ctx, channel)).generation, turns: [], hasMore: false };
  return { generation: current.generation, turns: rows.slice(0, PAGE_SIZE).reverse().map(toTurn), hasMore: rows.length > PAGE_SIZE };
}

export async function dailyChatUnread(ctx: Ctx) {
  const rows = await ctx.db<typeof schema>().select({ channel: table.conversationId, count: sql<number>`coalesce(sum(${table.unreadCount}), 0)` })
    .from(table).groupBy(table.conversationId);
  return { counts: CHAT_CHANNELS.map(channel => ({ channel, count: Number(rows.find(row => row.channel === channel)?.count ?? 0) })) };
}

export async function markDailyChatRead(ctx: Ctx, { channel, generation, seqs }: { channel: ChatChannel; generation: number; seqs: number[] }) {
  if (seqs.length) await ctx.db<typeof schema>().update(table).set({ unreadCount: 0 })
    .where(and(eq(table.conversationId, channel), eq(table.generation, generation), eq(table.status, "complete"), inArray(table.seq, seqs)));
  return { ok: true };
}

export async function clearDailyChat(ctx: Ctx, { channel, generation }: { channel: ChatChannel; generation: number }) {
  // SQLite trigger deletes all turns in the same statement. No copy/archive.
  // Generation guard prevents a stale browser or inference from restoring them.
  const [row] = await ctx.db<typeof schema>().update(conversations)
    .set({ generation: generation + 1, clearedAt: Date.now() })
    .where(and(eq(conversations.id, channel), eq(conversations.generation, generation))).returning();
  if (!row) throw Error("聊天已更新，请重新打开后再试。");
  return { generation: row.generation };
}

async function expireAutomatic(ctx: Ctx, channel: ChatChannel, now: number) {
  // Interrupted automatic rounds are not retried or used as history.
  await ctx.db<typeof schema>().delete(table).where(and(eq(table.conversationId, channel),
    ne(table.kind, "jade"), eq(table.status, "generating"), lt(table.updatedAt, now - STALE_MS)));
}

async function historyFor(ctx: Ctx, row: typeof table.$inferSelect) {
  const rows = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.conversationId, row.conversationId), eq(table.generation, row.generation),
      eq(table.status, "complete"), ne(table.kind, "work_record"), lt(table.seq, row.seq)))
    .orderBy(desc(table.seq)).limit(8);
  return rows.reverse().map(r => ({ message: r.message, replies: toTurn(r).replies }));
}

export async function sendDailyChat(ctx: Ctx, { channel, generation, requestId, message }: ChatRequest, generate: Generator) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const attemptId = crypto.randomUUID();
  if ((await conversation(ctx, channel)).generation !== generation) throw Error("聊天已清空，请重新发送。");
  // Jade can join whenever she wants: cancel an unfinished simulated round,
  // not real work. Its claim remains spent and late inference cannot save.
  await db.delete(table).where(and(eq(table.conversationId, channel), eq(table.generation, generation),
    ne(table.kind, "jade"), eq(table.status, "generating")));
  let row = await findTurn(ctx, requestId);
  if (!row) {
    const [inserted] = await db.insert(table).values({
      requestId, conversationId: channel, generation, message, status: "generating", attemptId,
      createdAt: now, updatedAt: now,
    }).onConflictDoNothing().returning();
    row = inserted ?? await findTurn(ctx, requestId);
  }
  if (!row) throw Error("这段聊天还有一轮正在回复，请先等它结束或重试那一轮。");
  if (row.conversationId !== channel || row.message !== message || row.generation !== generation || row.kind !== "jade") throw Error("聊天请求与原消息不一致。");
  if (row.attemptId !== attemptId) {
    if (row.status === "complete") return toTurn(row);
    if (row.status === "generating" && now - row.updatedAt < STALE_MS) return toTurn(row);
    const [claimed] = await db.update(table).set({ status: "generating", attemptId, updatedAt: now })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, row.status))).returning();
    if (!claimed) {
      const current = await findTurn(ctx, requestId);
      if (!current) throw Error("聊天记录暂时无法读取。");
      return toTurn(current);
    }
    row = claimed;
  }
  try {
    const history = await historyFor(ctx, row);
    const result = await generate({ channel, message, history, autonomous: false });
    const replies = validateReplies(result, channel);
    const completedAt = Date.now();
    const [saved] = await db.update(table).set({
      status: "complete", repliesJson: JSON.stringify(replies), unreadCount: replies.length, completedAt, updatedAt: completedAt,
    }).where(and(eq(table.seq, row.seq), eq(table.attemptId, attemptId), eq(table.status, "generating"))).returning();
    if (saved) return toTurn(saved);
  } catch {
    await db.update(table).set({ status: "failed", updatedAt: Date.now() })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, attemptId), eq(table.status, "generating")));
  }
  const current = await findTurn(ctx, requestId);
  if (!current) throw Error("聊天已清空或暂时无法读取。");
  return toTurn(current);
}

// A real, already persisted work receipt is the sole source of these notes.
// No milestone/status inference, no model input, no claim that Jade approved.
async function syncWorkRecords(ctx: Ctx, now: number, clock: () => number, group: typeof conversations.$inferSelect) {
  const db = ctx.db<typeof schema>();
  const tasks = await db.select().from(schema.dispatchTasks).where(and(eq(schema.dispatchTasks.state, "done"), gt(schema.dispatchTasks.updatedAt, group.clearedAt)));
  const cards = await db.select().from(schema.workbenchCards).where(gt(schema.workbenchCards.createdAt, new Date(group.clearedAt)));
  const names: Record<string, string> = { chii: "小叽", "小叽": "小叽", "叽": "小叽", gemini: "Gemini", Gemini: "Gemini", grok: "Grok", Grok: "Grok", "gpt-chat": "GPT", "gpt-astra": "GPT", gpt: "GPT", GPT: "GPT" };
  const records = [
    ...tasks.filter(t => t.result.trim() && names[t.memberId]).map(t => ({ id: "dispatch:" + t.id, at: t.updatedAt, body: names[t.memberId] + " 完成了「" + t.task + "」，已有真实回执。" })),
    ...cards.filter(c => c.commitSha?.trim() && names[c.actor]).map(c => ({ id: "card:" + c.id, at: c.createdAt.getTime(), body: names[c.actor] + " 提交了「" + c.title + "」的工作结果，可去工作台查看。" })),
  ].sort((a, b) => a.at - b.at);
  for (const record of records) {
    if (!chatWindow(clock())) break;
    if (record.at > now) continue;
    await db.insert(table).values({
      requestId: "work:" + record.id, conversationId: "group", generation: group.generation, kind: "work_record",
      message: record.body.slice(0, 2000), status: "complete", attemptId: "receipt", unreadCount: 1,
      createdAt: record.at, completedAt: now, updatedAt: now,
    }).onConflictDoNothing();
  }
}

type AutonomousSource = "catchup" | "scheduled";

async function catchUpOne(ctx: Ctx, channel: ChatChannel, claimKey: string, generate: Generator, clock: () => number, generation: number, source: AutonomousSource) {
  const db = ctx.db<typeof schema>();
  const now = clock();
  const window = chatWindow(now);
  if (!window) return;
  if ((await conversation(ctx, channel)).generation !== generation) return;
  await expireAutomatic(ctx, channel, now);
  // No repeat proactive messages while the previous contact is unread.
  // 两种来源互相也算数：回屋补的未读没看，定时不再发，反之亦然。
  if (channel !== "group") {
    const [unread] = await db.select({ seq: table.seq }).from(table).where(and(
      eq(table.conversationId, channel), inArray(table.kind, ["catchup_direct", "scheduled_direct"]), gt(table.unreadCount, 0))).limit(1);
    if (unread) return;
  }
  const [busy] = await db.select({ seq: table.seq }).from(table).where(and(eq(table.conversationId, channel), eq(table.status, "generating"))).limit(1);
  if (busy) return;
  // Unique slot claim shared by all tabs and by the hourly background
  // trigger; failures still consume the slot. 定时与回屋补聊共用同一
  // claimKey，所以同一时段两边加起来也只聊一轮、每天上限不翻倍。
  const [claim] = await db.insert(frequency).values({ claimKey, channel, claimedAt: now }).onConflictDoNothing().returning();
  if (!claim) return;
  const kind = source === "scheduled"
    ? (channel === "group" ? "scheduled_group" : "scheduled_direct")
    : (channel === "group" ? "catchup_group" : "catchup_direct");
  const [row] = await db.insert(table).values({
    requestId: crypto.randomUUID(), conversationId: channel, generation, kind, message: "",
    status: "generating", attemptId: crypto.randomUUID(), createdAt: now, updatedAt: now,
  }).onConflictDoNothing().returning();
  if (!row) return;
  try {
    const history = await historyFor(ctx, row);
    const started = chatWindow(clock());
    if (!started || started.day !== window.day) throw Error("quiet hours");
    const replies = validateReplies(await generate({ channel, message: "", history, autonomous: true }), channel, { autonomous: true });
    const completedAt = clock();
    const end = chatWindow(completedAt);
    if (!end || end.day !== window.day) throw Error("quiet hours");
    await db.update(table).set({ status: "complete", repliesJson: JSON.stringify(replies),
      unreadCount: replies.length, completedAt, updatedAt: completedAt })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, "generating")));
  } catch {
    await db.delete(table).where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, "generating")));
  }
}

/**
 * 自主闲聊的唯一入口，回屋补聊与后台定时共用：
 * - chatWindow 按上海时间判免打扰（23:00–07:00 直接返回）与时段；
 * - 群聊每天最多三轮（三时段 claim），主动私聊每人每天最多一次
 *   （按人 claim），且上次未读不再发 —— 全部在 catchUpOne 里，
 *   两种来源共用 claimKey 与未读判断，总量不因双入口翻倍。
 * source 只决定落库 kind：catchup_* 标「回屋时补聊」，scheduled_*
 * 用真实生成时间、不标补聊。
 */
export async function catchUpDailyChat(ctx: Ctx, generate: Generator, clock = Date.now, source: AutonomousSource = "catchup") {
  const now = clock();
  const window = chatWindow(now);
  if (!window) return { ok: true };
  // Real receipt synchronization is independent of chat inference.
  const [group, direct] = await Promise.all([conversation(ctx, "group"), conversation(ctx, window.direct)]);
  await syncWorkRecords(ctx, now, clock, group);
  await Promise.all([
    catchUpOne(ctx, "group", window.day + ":group:" + window.groupSlot, generate, clock, group.generation, source),
    catchUpOne(ctx, window.direct, window.day + ":" + window.direct, generate, clock, direct.generation, source),
  ]);
  return { ok: true };
}
