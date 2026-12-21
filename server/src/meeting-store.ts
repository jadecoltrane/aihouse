import type { Ctx } from "@hatch/space-sdk";
import { and, desc, eq, isNull, isNotNull } from "drizzle-orm";
import * as schema from "./schema";
import { validateReplies } from "./daily-chat-core.mjs";
import { buildProjectDraft } from "./project-draft";

const table = schema.workbenchMeetings;
type ProjectDraft = ReturnType<typeof buildProjectDraft>;
type TodoDraft = { title: string; body: string };

function safeParse<T>(json: string | null, fallback: T): T {
  if (!json) return fallback;
  try { return JSON.parse(json) as T; } catch { return fallback; }
}
function toMeeting(row: typeof table.$inferSelect) {
  // 一条坏记录只降级自己（审计 P1），不拖垮全部会议。
  let opinions: ReturnType<typeof validateReplies> = [];
  if (row.opinionsJson) {
    try { opinions = validateReplies(JSON.parse(row.opinionsJson), "group"); } catch { opinions = []; }
  }
  return {
    id: row.id, question: row.question, createdAt: row.createdAt,
    opinions,
    conclusion: row.conclusion, decidedAt: row.decidedAt,
    projectDraft: safeParse<ProjectDraft | null>(row.projectDraftJson, null),
    todoDraft: safeParse<TodoDraft | null>(row.todoDraftJson, null),
  };
}

async function readMeeting(ctx: Ctx, id: string) {
  const [row] = await ctx.db<typeof schema>().select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) throw Error("这场会议找不到了，刷新后再试。");
  return row;
}

export async function listWorkbenchMeetings(ctx: Ctx, limit = 50) {
  const rows = await ctx.db<typeof schema>().select().from(table)
    .orderBy(desc(table.createdAt)).limit(Math.min(100, Math.max(1, limit)));
  return { meetings: rows.map(toMeeting) };
}

export async function deleteWorkbenchMeeting(ctx: Ctx, id: string) {
  await ctx.db<typeof schema>().delete(table).where(eq(table.id, id));
  return { ok: true as const };
}

export async function createWorkbenchMeeting(ctx: Ctx, { id, question }: { id: string; question: string }) {
  await ctx.db<typeof schema>().insert(table).values({ id, question, createdAt: Date.now() }).onConflictDoNothing();
  const row = await readMeeting(ctx, id);
  if (row.question !== question) throw Error("议题已改变，请另开一场会议。");
  return toMeeting(row);
}

export async function generateWorkbenchOpinions(ctx: Ctx, id: string, generate: (question: string) => Promise<unknown>) {
  const row = await readMeeting(ctx, id);
  if (row.opinionsJson) return toMeeting(row);
  const replies = validateReplies(await generate(row.question), "group");
  // Atomic first complete response wins if two devices request opinions.
  // Failed/interrupted calls leave the question intact; retry is manual.
  await ctx.db<typeof schema>().update(table).set({ opinionsJson: JSON.stringify(replies) })
    .where(and(eq(table.id, id), isNull(table.opinionsJson), isNull(table.conclusion)));
  return toMeeting(await readMeeting(ctx, id));
}

export async function decideWorkbenchMeeting(ctx: Ctx, { id, conclusion }: { id: string; conclusion: string }) {
  const row = await readMeeting(ctx, id);
  if (!row.opinionsJson) throw Error("先听完大家的意见，再拍板。");
  if (row.conclusion && row.conclusion !== conclusion) throw Error("这场会议已经拍板了。");
  await ctx.db<typeof schema>().update(table).set({ conclusion, decidedAt: Date.now() })
    .where(and(eq(table.id, id), isNotNull(table.opinionsJson), isNull(table.conclusion)));
  const saved = await readMeeting(ctx, id);
  if (saved.conclusion !== conclusion) throw Error("这场会议已在别处拍板，请刷新。");
  return toMeeting(saved);
}

export async function draftFromWorkbenchMeeting(ctx: Ctx, { id, kind }: { id: string; kind: "project" | "todo" }) {
  const row = await readMeeting(ctx, id);
  if (!row.conclusion || !row.opinionsJson) throw Error("会议还没拍板，先留下结论。");
  if (kind === "project" && !row.projectDraftJson) {
    const draft = buildProjectDraft(row.conclusion);
    await ctx.db<typeof schema>().update(table).set({ projectDraftJson: JSON.stringify(draft) })
      .where(and(eq(table.id, id), isNull(table.projectDraftJson), isNotNull(table.conclusion)));
  }
  if (kind === "todo" && !row.todoDraftJson) {
    const draft = { title: row.question, body: row.conclusion };
    await ctx.db<typeof schema>().update(table).set({ todoDraftJson: JSON.stringify(draft) })
      .where(and(eq(table.id, id), isNull(table.todoDraftJson), isNotNull(table.conclusion)));
  }
  return toMeeting(await readMeeting(ctx, id));
}
