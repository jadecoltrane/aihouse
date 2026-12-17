import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { listDailyChat, sendDailyChat, dailyChatUnread, markDailyChatRead, clearDailyChat, catchUpDailyChat } from "./daily-chat-store";
import { conversationPrompt, membersFor, type ChatChannel, type ChatHistoryTurn } from "./daily-chat-core.mjs";
const channelShape = z.enum(["group", "chii", "gemini", "grok", "gpt"]);
const generationShape = z.number().int().nonnegative();
const replyShape = z.object({
  memberId: z.enum(["chii", "gemini", "grok", "gpt"]),
  content: z.string(),
});
const turnShape = z.object({
  seq: z.number(),
  requestId: z.string(),
  conversationId: channelShape,
  generation: generationShape,
  kind: z.enum(["jade", "catchup_group", "catchup_direct", "scheduled_group", "scheduled_direct", "work_record"]),
  unreadCount: z.number(),
  message: z.string(),
  status: z.enum(["generating", "failed", "complete"]),
  replies: z.array(replyShape),
  createdAt: z.number(),
  completedAt: z.number().nullable(),
  retryable: z.boolean(),
});

function generator(ctx: Ctx) {
  return async ({ channel, message, history, autonomous }: { channel: ChatChannel; message: string; history: ChatHistoryTurn[]; autonomous: boolean }) => {
    const schema = z.object({ replies: z.array(z.object({
      memberId: z.enum(["chii", "gemini", "grok", "gpt"]),
      content: z.string().min(1).max(autonomous ? 120 : 600),
    })).length(membersFor(channel).length) });
    const result = await ctx.inference.complete(JSON.stringify({ history, message, autonomous }), {
      schema, system: conversationPrompt(channel, autonomous), timeout_secs: 60,
    });
    return result.replies;
  };
}

export const dailyChatActions = {
  listDailyChat: defineAction({
    description: "Read one private everyday chat conversation, without writing or waking members.",
    request: z.object({ channel: channelShape, before: z.number().int().positive().optional() }),
    response: z.object({ generation: generationShape, turns: z.array(turnShape), hasMore: z.boolean() }),
    handler: listDailyChat,
  }),
  sendDailyChat: defineAction({
    description: "Generate one everyday chat round, or retry the same failed round. Never dispatches tasks.",
    request: z.object({ channel: channelShape, generation: generationShape, requestId: z.string().uuid(), message: z.string().trim().min(1).max(2000) }),
    response: turnShape,
    async handler(ctx, args) { return sendDailyChat(ctx, args, generator(ctx)); },
  }),
  dailyChatUnread: defineAction({
    description: "Read persisted unread counts for the five private conversations.",
    request: z.object({}),
    response: z.object({ counts: z.array(z.object({ channel: channelShape, count: z.number() })) }),
    handler: dailyChatUnread,
  }),
  markDailyChatRead: defineAction({
    description: "Mark only the displayed completed rounds read.",
    request: z.object({ channel: channelShape, generation: generationShape, seqs: z.array(z.number().int().positive()).max(100) }),
    response: z.object({ ok: z.boolean() }),
    handler: markDailyChatRead,
  }),
  clearDailyChat: defineAction({
    description: "Permanently delete this conversation's turns and unread messages; retain only content-free frequency claims.",
    request: z.object({ channel: channelShape, generation: generationShape }),
    response: z.object({ generation: generationShape }),
    handler: clearDailyChat,
  }),
  catchUpDailyChat: defineAction({
    description: "On arrival only, fill eligible daytime chat windows with honest catch-up labels; no task dispatch or member wake.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) { return catchUpDailyChat(ctx, generator(ctx)); },
  }),
  scheduledDailyChat: defineAction({
    description: "Hourly background trigger (space cron): run the same Shanghai quiet-hours, daytime-slot, daily-cap and unread rules as arrival catch-up, but stamp messages with their real generation time as scheduled turns, never labelled catch-up. No task dispatch or member wake.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) { return catchUpDailyChat(ctx, generator(ctx), Date.now, "scheduled"); },
  }),
};
