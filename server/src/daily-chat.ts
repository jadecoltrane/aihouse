import { defineAction, z } from "@hatch/space-sdk";
import { listDailyChat, sendDailyChat } from "./daily-chat-store";
import { conversationPrompt, membersFor } from "./daily-chat-core.mjs";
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
    async handler(ctx, args) {
      // Space built-in model (Muse): one structured call per round, no
      // external API key or provider configuration.
      return sendDailyChat(ctx, args, async ({ channel, message, history }) => {
        const members = membersFor(channel);
        const schema = z.object({
          replies: z.array(z.object({
            memberId: z.enum(["chii", "gemini", "grok", "gpt-chat", "gpt-astra"]),
            content: z.string().min(1).max(600),
          })).length(members.length),
        });
        const prompt = JSON.stringify({ history, message });
        try {
          const result = await ctx.inference.complete(prompt, {
            schema, system: conversationPrompt(channel), timeout_secs: 60,
          });
          return result.replies;
        } catch {
          // One silent retry for a transient/schema failure, then surface
          // the failure so the same requestId can be retried by Jade.
          const result = await ctx.inference.complete(prompt, {
            schema, system: conversationPrompt(channel), timeout_secs: 60,
          });
          return result.replies;
        }
      });
    },
  }),
};
