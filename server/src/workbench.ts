import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and, desc, eq, ne } from "drizzle-orm";
import * as schema from "./schema";

/**
 * 别墅工作台（最小版）：仓库仍是干活的地方，这里只看和拍板。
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

const cardShape = z.object({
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
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
  };
}

/**
 * 拍板唤醒：把一条已落库的拍板追加到 room-journal 分支的
 * workbench-decisions.json（桥每 60 秒轮询、敲门铃唤醒小叽）。
 * DB 永远是主记录：写 GitHub 失败只留 decisionEventPending=1，
 * 不抛错、不回滚拍板，下次列表读取时补写。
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

/** 补写所有待发拍板事件（每次最多 3 张，避免列表读取被 GitHub 拖慢）。 */
async function flushPendingDecisionEvents(ctx: Ctx) {
  const pending = await ctx
    .db<typeof schema>()
    .select()
    .from(table)
    .where(
      and(eq(table.decisionEventPending, 1), ne(table.status, "waiting")),
    )
    .limit(3);
  for (const row of pending) await sendDecisionEvent(ctx, row);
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

async function drainWorkbenchReports(ctx:Ctx): Promise<HeartbeatOut | null> {
  const {reports}=await ctx.executePrivileged(privileged.readWorkbenchReports,{});
  let heartbeat: HeartbeatOut | null = null;
  for(const raw of reports){
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "heartbeat"){
      const parsedHb = heartbeatShape.safeParse(raw);
      if(parsedHb.success) heartbeat = parsedHb.data;
      continue;
    }
    const parsed=queuedReportShape.safeParse(raw);
    if(!parsed.success)continue;
    const r=parsed.data;
    try{
      assertPlainWords({标题:r.title,说明:r.summary,评审:r.reviewText,下一步:r.nextStep});
      if([r.title,r.summary,r.reviewText,r.nextStep,...r.changedFiles].some(s=>s&&/(?:\.aihouse[\\/]+runs|data:image\/|screenshot(?:Path)?)/i.test(s)))continue;
      await ctx.db<typeof schema>().insert(table).values({
        id:r.id,actor:r.actor,title:r.title,summary:r.summary,changedFiles:JSON.stringify(r.changedFiles),
        reviewBy:r.reviewBy??null,reviewText:r.reviewText??null,nextStep:r.nextStep,commitSha:r.commitSha??null,
        screenshotKey:null,screenshotCaption:null,status:"waiting",seen:0,
      }).onConflictDoNothing({target:table.id});
      await ctx.executePrivileged(privileged.ackWorkbenchReport,{id:r.id});
    }catch{/* Keep the file for retry; never reset a decided card. */}
  }
  return heartbeat;
}

export const workbenchActions = {
  listWorkbenchCards: defineAction({
    description:
      "List workbench checkpoint cards, newest first: each finished repo step with its change summary, changed files, review, proposed next step and Jade's decision state. Waiting cards never expire or auto-continue.",
    request: z.object({}),
    response: z.object({
      cards: z.array(cardShape),
      heartbeat: heartbeatShape.nullable().optional(),
    }),
    privileged: [
      privileged.workbenchDecision,
      privileged.readWorkbenchReports,
      privileged.ackWorkbenchReport,
    ],
    async handler(ctx) {
      const heartbeat = await drainWorkbenchReports(ctx).catch(() => null);
      // 下次机会补写：之前 GitHub 写失败的拍板事件在这里重试。
      await flushPendingDecisionEvents(ctx).catch(() => {});
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(table)
        .orderBy(desc(table.createdAt))
        .limit(100);
      const cards: CardOut[] = [];
      for (const row of rows) cards.push(await toOut(ctx, row));
      return { cards, heartbeat };
    },
  }),

  reportWorkbenchStep: defineAction({
    description:
      "Host/agent reporting only: file one finished repo step as a workbench card that stops at a checkpoint until Jade decides. A change summary is required; Screenshots are internal review evidence only; never attach them to a card. ALL card copy (title/summary/reviewText/nextStep/nextIfNot) must be plain human language Jade can read at a glance: who did what, what she taps, what happens when she taps it. No jargon (pipeline/typecheck/import/commit/verify/P0/penalty/盲审/流水线/返修) — the server rejects cards containing it.",
    request: z.object({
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
          dataBase64: z.string().min(1),
          mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
          caption: z.string().trim().max(200).optional(),
        })
        .optional(),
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
      if(args.screenshot)throw Error("截图只给内部评审，不能发到工作台。");
      const id = `W-${crypto.randomUUID()}`;
      const [row] = await ctx
        .db<typeof schema>()
        .insert(table)
        .values({
          id,
          actor: args.actor,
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
      "Host/agent only: rewrite an existing card's copy (title/summary/reviewText/nextStep/nextIfNot) into plain human language without changing its status, seen flag or decision. Same no-jargon rule as reporting a card.",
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
      await readRow(ctx, args.id);
      const patch: Partial<typeof table.$inferInsert> = {};
      if (args.title !== undefined) patch.title = args.title;
      if (args.summary !== undefined) patch.summary = args.summary;
      if (args.reviewText !== undefined) patch.reviewText = args.reviewText;
      if (args.nextStep !== undefined) patch.nextStep = args.nextStep;
      if (args.nextIfNot !== undefined) patch.nextIfNot = args.nextIfNot;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set(patch)
        .where(eq(table.id, args.id))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  markWorkbenchSeen: defineAction({
    description:
      "Mark one workbench card as seen by Jade. A card cannot be decided (continue/redirect) until it has been seen; pausing is always allowed.",
    request: z.object({ id: z.string() }),
    response: cardShape,
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.seen === 1) return toOut(ctx, row);
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({ seen: 1 })
        .where(eq(table.id, args.id))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  decideWorkbenchCard: defineAction({
    description:
      "Jade decides one waiting workbench card: continue (run the proposed next step), redirect (requires her new-direction note), or pause (stop here for now). Continue/redirect are rejected while the card is unseen; there is no timeout, so an undecided card simply stays waiting. A successful decision is also appended as an event to the room-journal branch (workbench-decisions.json) so the status bridge can ring the doorbell and wake Chii to act on it; if that write fails the card stays flagged pending and the event is retried on the next list read.",
    request: z.object({
      id: z.string(),
      decision: z.enum(["continue", "redirect", "pause"]),
      note: z.string().trim().max(1000).optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchDecision],
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.status !== "waiting") throw Error("这张卡已经拍过板了，刷新看看。");
      if (args.decision !== "pause" && row.seen !== 1) {
        throw Error("这张卡还没看过，先打开看看再拍板。");
      }
      if (args.decision === "redirect" && !args.note) {
        throw Error("改方向要先写一句新方向是什么。");
      }
      const status =
        args.decision === "continue"
          ? ("continued" as const)
          : args.decision === "redirect"
            ? ("redirected" as const)
            : ("paused" as const);
      const savedNote = args.note?.trim() ? args.note.trim() : null;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({
          status,
          seen: 1,
          directionNote: args.decision === "pause" ? null : savedNote,
          decidedAt: new Date(),
          decisionEventPending: 1,
        })
        .where(and(eq(table.id,args.id),eq(table.status,"waiting")))
        .returning();
      if (!next) throw Error("这张卡已经拍过板了，刷新看看。");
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
};
