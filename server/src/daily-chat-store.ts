import type { Ctx } from "@hatch/space-sdk";
import { and, desc, eq, lt } from "drizzle-orm";
import * as schema from "./schema";
import { validateReplies, type ChatChannel, type ChatHistoryTurn } from "./daily-chat-core.mjs";

const table = schema.dailyChatTurns;
const STALE_MS = 120_000;
const PAGE_SIZE = 30;

function toTurn(row: typeof table.$inferSelect) {
  const replies = row.status === "complete"
    ? validateReplies(JSON.parse(row.repliesJson), row.conversationId, { stored: true })
    : [];
  return {
    seq: row.seq, requestId: row.requestId, conversationId: row.conversationId,
    message: row.message, status: row.status, replies,
    createdAt: row.createdAt, completedAt: row.completedAt,
    retryable: row.status === "failed" || (row.status === "generating" && Date.now() - row.updatedAt >= STALE_MS),
  };
}

async function findTurn(ctx: Ctx, requestId: string) {
  const [row] = await ctx.db<typeof schema>().select().from(table).where(eq(table.requestId, requestId)).limit(1);
  return row;
}

export async function listDailyChat(ctx: Ctx, { channel, before }: { channel: ChatChannel; before?: number }) {
  const rows = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.conversationId, channel), before === undefined ? undefined : lt(table.seq, before)))
    .orderBy(desc(table.seq)).limit(PAGE_SIZE + 1);
  return { turns: rows.slice(0, PAGE_SIZE).reverse().map(toTurn), hasMore: rows.length > PAGE_SIZE };
}

export async function sendDailyChat(
  ctx: Ctx,
  { channel, requestId, message }: { channel: ChatChannel; requestId: string; message: string },
  generate: (args: { channel: ChatChannel; message: string; history: ChatHistoryTurn[] }) => Promise<unknown>,
) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const attemptId = crypto.randomUUID();
  await db.insert(schema.dailyChatConversations).values({ id: channel, createdAt: now }).onConflictDoNothing();
  // A lost response, double-click or another tab cannot repeat a completed
  // round. Claim the request before invoking the model.
  let row = await findTurn(ctx, requestId);
  if (!row) {
    const [inserted] = await db.insert(table).values({
      requestId, conversationId: channel, message, status: "generating", attemptId,
      createdAt: now, updatedAt: now,
    }).onConflictDoNothing().returning();
    if (inserted) row = inserted;
    else row = await findTurn(ctx, requestId);
  }
  if (!row) throw Error("这段聊天还有一轮正在回复，请先等它结束或重试那一轮。");
  if (row.conversationId !== channel || row.message !== message) throw Error("聊天请求与原消息不一致。");
  if (row.attemptId !== attemptId) {
    if (row.status === "complete") return toTurn(row);
    if (row.status === "generating" && now - row.updatedAt < STALE_MS) return toTurn(row);
    // Retry failed or interrupted attempts with an atomic compare-and-swap.
    // The old attempt can no longer save a response, even if it finishes late.
    const [claimed] = await db.update(table)
      .set({ status: "generating", attemptId, updatedAt: now })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, row.status)))
      .returning();
    if (!claimed) {
      const current = await findTurn(ctx, requestId);
      if (!current) throw Error("聊天记录暂时无法读取。");
      return toTurn(current);
    }
    row = claimed;
  }
  try {
    const historyRows = await db.select().from(table)
      .where(and(eq(table.conversationId, channel), eq(table.status, "complete"), lt(table.seq, row.seq)))
      .orderBy(desc(table.seq)).limit(8);
    const history = historyRows.reverse().map(r => ({ message: r.message, replies: toTurn(r).replies }));
    // Only this call can generate replies. All replies must validate before
    // the single atomic row update; malformed output is never saved.
    const result = await generate({ channel, message, history });
    const replies = validateReplies(result, channel);
    const completedAt = Date.now();
    const [saved] = await db.update(table).set({
      status: "complete", repliesJson: JSON.stringify(replies), completedAt, updatedAt: completedAt,
    }).where(and(eq(table.seq, row.seq), eq(table.attemptId, attemptId), eq(table.status, "generating"))).returning();
    if (saved) return toTurn(saved);
  } catch {
    await db.update(table).set({ status: "failed", updatedAt: Date.now() })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, attemptId), eq(table.status, "generating")));
  }
  const current = await findTurn(ctx, requestId);
  if (!current) throw Error("聊天记录暂时无法读取。");
  return toTurn(current);
}
