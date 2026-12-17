import { defineAction, z } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { listDailyChat, sendDailyChat } from "./daily-chat-store";
const channelShape = z.enum(["group", "chii", "gemini", "grok", "gpt-chat", "gpt-astra"]);
const replyShape = z.object({
  memberId: z.enum(["chii", "gemini", "grok", "gpt-chat", "gpt-astra"]),
  content: z.string(),
});
const turnShape = z.object({
  seq: z.number(),
  requestId: z.string(),
  conversationId: channelShape,
  message: z.string(),
  status: z.enum(["generating", "failed", "complete"]),
  replies: z.array(replyShape),
  createdAt: z.number(),
  completedAt: z.number().nullable(),
  retryable: z.boolean(),
});
export const dailyChatActions = {
  listDailyChat: defineAction({
    description: "Read one private everyday chat conversation, without writing or waking members.",
    request: z.object({ channel: channelShape, before: z.number().int().positive().optional() }),
    response: z.object({ turns: z.array(turnShape), hasMore: z.boolean() }),
    handler: listDailyChat,
  }),
  sendDailyChat: defineAction({
    description: "Generate one everyday chat round (one model call), or retry the same failed round. Never dispatches tasks.",
    request: z.object({
      channel: channelShape,
      requestId: z.string().uuid(),
      message: z.string().trim().min(1).max(2000),
    }),
    response: turnShape,
    privileged: [privileged.dailyChatGenerate],
    async handler(ctx, args) {
      return sendDailyChat(ctx, args, async (input) => {
        const result = await ctx.executePrivileged(privileged.dailyChatGenerate, input);
        return result.replies;
      });
    },
  }),
};
