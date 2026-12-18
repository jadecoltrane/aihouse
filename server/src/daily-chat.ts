import * as schema from "./schema";
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { readDailyAttachment, listDailyChat, sendDailyChat, flushDailyChat, dailyChatUnread, markDailyChatRead, clearDailyChat, catchUpDailyChat, type Generator } from "./daily-chat-store";
import { naturalConversationPrompt } from "./daily-chat-core.mjs";
const channelShape = z.enum(["group", "chii", "gemini", "grok", "gpt"]);
const generationShape = z.number().int().nonnegative();
const memberShape = z.enum(["chii", "gemini", "grok", "gpt"]);
const replyShape = z.object({ memberId: memberShape, content: z.string(), at: z.number() });
const turnShape = z.object({
  seq: z.number(), requestId: z.string(), conversationId: channelShape, generation: generationShape,
  kind: z.enum(["jade", "catchup_group", "catchup_direct", "scheduled_group", "scheduled_direct", "work_record"]),
  unreadCount: z.number(), message: z.string(),
  inputs: z.array(z.object({ attachmentName:z.string().optional(), requestId: z.string(), message: z.string(), createdAt: z.number() })),
  status: z.enum(["queued", "generating", "failed", "complete"]),
  replies: z.array(replyShape), replyCount: z.number(), nextReplyAt: z.number().nullable(), readyAt: z.number().nullable(),
  createdAt: z.number(), completedAt: z.number().nullable(), retryable: z.boolean(),
});

function generator(ctx: Ctx): Generator {
  return async ({ channel, messages, history, autonomous, selection, facts }) => {
    const schema = z.object({ replies: z.array(z.object({
      memberId: memberShape, content: z.string().min(1).max(120),
    })).min(selection.count).max(selection.count * 2) });
    const result = await ctx.inference.complete(JSON.stringify({ history, jadeMessages: messages, autonomous, realEvidence: facts }), {
      schema, system: naturalConversationPrompt(channel, autonomous, selection), timeout_secs: 60,
    });
    return result.replies;
  };
}

export const dailyChatActions = {
  listDailyChat: defineAction({
    description: "Read private everyday chat; expose only bubbles whose stored delivery time has arrived.",
    request: z.object({ channel: channelShape, before: z.number().int().positive().optional(), after: z.number().int().positive().optional(),
      known: z.object({ generation: generationShape, seqs: z.array(z.number().int().positive()).max(30) }).optional() }),
    response: z.object({ generation: generationShape, turns: z.array(turnShape), hasMore: z.boolean(), serverNow: z.number(), order: z.array(z.number()).optional() }),
    handler: listDailyChat,
  }),
  sendDailyChat: defineAction({
    description: "Persist Jade's message immediately, joining the current short debounce batch. Does not generate or dispatch work.",
    request: z.object({ channel: channelShape, generation: generationShape, requestId: z.string().uuid(), message: z.string().trim().min(1).max(2000),
      attachment:z.object({
        name:z.string().min(1).max(120).regex(/^[^/\\\x00-\x1f\u202a-\u202e\u2066-\u2069]+\.(?:txt|md|csv|pdf|png|jpe?g|webp)$/i),
        data:z.string().min(4).max(699052).base64(),
      }).optional() }),
    response: turnShape,
    handler: sendDailyChat,
  }),
  readDailyAttachment: defineAction({
    description:"Download a private attachment from a specific conversation and generation.",
    request:z.object({channel:channelShape,generation:generationShape,requestId:z.string().uuid()}),
    response:z.object({name:z.string(),data:z.string()}),
    handler:readDailyAttachment,
  }),
  flushDailyChat: defineAction({
    description: "Claim an eligible stored chat batch and generate at most one simulated reply round. Durable per-bubble delivery timestamps; no work or member wake.",
    request: z.object({ channel: channelShape }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, { channel }) { return flushDailyChat(ctx, channel, generator(ctx)); },
  }),
  retryDailyChat: defineAction({
    description: "Explicitly retry a failed chat batch without repeating Jade's messages.",
    request: z.object({ channel: channelShape, generation: generationShape, seq: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, { channel, generation, seq }) { return flushDailyChat(ctx, channel, generator(ctx), Date.now, Math.random, { generation, seq }); },
  }),
  dailyChatUnread: defineAction({
    description: "Read persisted unread counts for arrived bubbles in the five private conversations.",
    request: z.object({}),
    response: z.object({ counts: z.array(z.object({ channel: channelShape, count: z.number() })) }),
    handler: dailyChatUnread,
  }),
  markDailyChatRead: defineAction({
    description: "Mark only the displayed prefix of each completed round read, never future bubbles.",
    request: z.object({ channel: channelShape, generation: generationShape,
      reads: z.array(z.object({ seq: z.number().int().positive(), count: z.number().int().min(1).max(8) })).max(100) }),
    response: z.object({ ok: z.boolean() }),
    handler: markDailyChatRead,
  }),
  clearDailyChat: defineAction({
    description: "Permanently delete this conversation's turns, inputs and all pending deliveries; retain only content-free frequency claims.",
    request: z.object({ channel: channelShape, generation: generationShape }),
    response: z.object({ generation: generationShape }),
    handler: clearDailyChat,
  }),
  catchUpDailyChat: defineAction({
    description: "On arrival, service stored Jade chat and fill eligible daytime chat windows; never dispatch work.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) { return catchUpDailyChat(ctx, generator(ctx)); },
  }),
  dailyChatScheduleStatus: defineAction({
    description: "Time of last successful scheduled invocation. Opening the house never counts.",
    request: z.object({}), response: z.object({ lastSuccessMs: z.number().nullable(), now: z.number() }),
    async handler(ctx) {
      const [row] = await ctx.db<typeof schema>().select().from(schema.dailyChatScheduleStatus).limit(1);
      return { lastSuccessMs: row?.lastSuccessMs ?? null, now: Date.now() };
    },
  }),
  scheduledDailyChat: defineAction({
    description: "Hourly background trigger: service stored Jade messages; autonomous chat follows the shared Shanghai quiet hours, daytime slots, daily cap and unread guard. Scheduled turns keep their source and real delivery times.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const result = await catchUpDailyChat(ctx, generator(ctx), Date.now, "scheduled");
      const lastSuccessMs = Date.now();
      await ctx.db<typeof schema>().insert(schema.dailyChatScheduleStatus).values({ id: 1, lastSuccessMs })
        .onConflictDoUpdate({ target: schema.dailyChatScheduleStatus.id, set: { lastSuccessMs } });
      return result;
    },
  }),
};
