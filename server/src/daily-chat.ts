import { voiceKey } from "./chatVoice";
import * as schema from "./schema";
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { readDailyAttachment, readDailyVoice, listDailyChat, sendDailyChat, flushDailyChat, dailyChatUnread, markDailyChatRead, clearDailyChat, catchUpDailyChat, voiceReplyForRepair, replaceVoiceReply, type Generator, type Transcriber } from "./daily-chat-store";
import { naturalConversationPrompt, validateChatReplies, voiceRequest, voiceWorthy } from "./daily-chat-core.mjs";
import { privileged } from "@space/privileged";
const channelShape = z.enum(["group", "chii", "gemini", "grok", "gpt"]);
const generationShape = z.number().int().nonnegative();
const memberShape = z.enum(["chii", "gemini", "grok", "gpt"]);
const mediaShape = z.union([
  z.object({ kind: z.literal("image"), key: z.string(), url: z.string().optional() }),
  z.object({ kind: z.literal("voice"), key: z.string(), duration: z.number(), url: z.string().optional() }),
  z.object({ kind: z.literal("file"), name: z.string(), text: z.string() }),
]);
const replyShape = z.object({ memberId: memberShape, content: z.string(), at: z.number(), media: mediaShape.optional() });
const turnShape = z.object({
  seq: z.number(), requestId: z.string(), conversationId: channelShape, generation: generationShape,
  kind: z.enum(["jade", "catchup_group", "catchup_direct", "scheduled_group", "scheduled_direct", "work_record"]),
  unreadCount: z.number(), message: z.string(),
  inputs: z.array(z.object({ attachmentName:z.string().optional(), voice:z.object({duration:z.number()}).optional(), requestId: z.string(), message: z.string(), createdAt: z.number(), readBy: z.array(memberShape) })),
  status: z.enum(["queued", "generating", "failed", "complete"]),
  replies: z.array(replyShape), replyCount: z.number(), nextReplyAt: z.number().nullable(), readyAt: z.number().nullable(),
  // 打字气泡：谁正在打就亮谁的头像+名字（群聊生成中发言人
  // 未定时不亮，绝不显示「群聊」）、何时开始亮（未来时刻
  // 客户端到点再拉一次）。
  typing: z.object({ memberId: memberShape }).nullable(),
  nextTypingAt: z.number().nullable(),
  // 下一位成员已读到点的时刻，客户端到点再拉翻已读状态。
  nextReadAt: z.number().nullable(),
  createdAt: z.number(), completedAt: z.number().nullable(), retryable: z.boolean(),
});

function generator(ctx: Ctx): Generator {
  return async ({ channel, messages, history, autonomous, selection, facts, attachments }) => {
    // 附件真给成员看（审计 P0）：文本附件解码进消息，图片
    // 走视觉输入；PDF 读不了就明说读不了，绝不装看过。
    const attachmentNotes: string[] = [];
    const images: { dataBase64: string; mimeType: "image/jpeg" | "image/png"; filename?: string }[] = [];
    for (const file of attachments ?? []) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (["txt", "md", "csv"].includes(ext)) {
        try {
          const text = new TextDecoder().decode(Uint8Array.from(atob(file.data), c => c.charCodeAt(0)));
          attachmentNotes.push(`Jade 附了文件《${file.name}》，全文如下（成员看得见）：\n${text.slice(0, 6000)}`);
        } catch { attachmentNotes.push(`Jade 附了文件《${file.name}》，但没能读出来，不要假装看过内容。`); }
      } else if (["png", "jpg", "jpeg"].includes(ext)) {
        images.push({ dataBase64: file.data, mimeType: ext === "png" ? "image/png" : "image/jpeg", filename: file.name });
        attachmentNotes.push(`Jade 附了图片《${file.name}》，图片已随本轮消息给你看。`);
      } else {
        attachmentNotes.push(`Jade 附了文件《${file.name}》，这种格式成员暂时读不了内容；请如实说看不了里面的内容，不要猜。`);
      }
    }
    const schema = z.object({ replies: z.array(z.object({
      memberId: memberShape, content: z.string().min(1).max(120),
      media: z.union([
        z.object({ kind: z.literal("image"), prompt: z.string().min(2).max(300) }),
        z.object({ kind: z.literal("voice") }),
        z.object({ kind: z.literal("file"), name: z.string().min(1).max(64), text: z.string().min(1).max(2000) }),
      ]).optional(),
    })).min(selection.count).max(selection.count * 2) });
    const result = await ctx.inference.complete(JSON.stringify({ history, jadeMessages: messages, attachments: attachmentNotes, autonomous, realEvidence: facts }), {
      schema, system: naturalConversationPrompt(channel, autonomous, selection), timeout_secs: 60,
      ...(images.length ? { images } : {}),
    });
    // 先过一遍核心校验（无黄豆、媒体整轮至多一条、语音限长），
    // 再把图片/语音的字节真正生成出来；生成失败只丢媒体、
    // 留文字，不让整轮聊天作废。
    const replies = validateChatReplies(result.replies, channel, { speakerCount: selection.count });
    // 语音触发（Jade 2026-12-21 定）：情绪激动或想说出口时
    // 发语音条，平淡日常不发——不再按每几轮配额硬塞。模型
    // 先按提示词判断情绪/意图自己配；漏配时服务端认强情绪
    // 台词兜底配上。Jade 明说要语音时这轮必发（保底保留）。
    if (voiceRequest(messages) === "no")
      for (const r of replies) if (r.media?.kind === "voice") delete r.media;
    if (!replies.some(r => r.media?.kind === "voice")) {
      const askedVoice = voiceRequest(messages) === "yes";
      const emotional = replies.find(r => voiceWorthy(r.content));
      if (askedVoice || emotional) {
        const target = emotional ?? replies
          .filter(r => r.content.length <= 60)
          .sort((a, b) => a.content.length - b.content.length)[0];
        if (target) {
          // 整轮最多一条非文字：已有图片/文件时，Jade 要语音
          // 就让语音顶掉它；情绪兜底不抢图片/文件的轮次。
          const other = replies.find(r => r.media && r !== target);
          if (askedVoice || !other) {
            if (other) delete other.media;
            target.media = { kind: "voice" };
          }
        }
      }
    }
    for (const reply of replies) {
      const media = reply.media;
      if (!media) continue;
      try {
        if (media.kind === "image" && "prompt" in media) {
          const made = await ctx.tool.generate_media(
            media.prompt + "。可爱治愈的插画风格，画面里不要出现任何文字。",
            { orientation: "square" });
          reply.media = { kind: "image", key: made.blobKey };
        } else if (media.kind === "voice" && !("key" in media)) {
          // 同成员同一句只合成一次：按文本哈希查缓存 blob，
          // 命中直接复用（时长编码在 key 后缀里）。
          const base = await voiceKey(reply.memberId, reply.content);
          const cached = (await ctx.blobs.list(base)).find(b => b.key.startsWith(base + "-"));
          if (cached) {
            const duration = Number(cached.key.slice(base.length + 1).replace(/\.mp3$/, "")) || Math.max(1, Math.round(reply.content.length / 4.2));
            reply.media = { kind: "voice", key: cached.key, duration };
          } else {
            const made = await ctx.executePrivileged(privileged.chatVoice,
              { memberId: reply.memberId, text: reply.content });
            if (!made.data) { delete reply.media; if (reply.content.length <= 100) reply.content += "（刚才想发的语音条没发出来）"; continue; }
            const duration = made.duration ?? Math.max(1, Math.round(reply.content.length / 4.2));
            const key = `${base}-${duration}.mp3`;
            const bytes = Uint8Array.from(atob(made.data), c => c.charCodeAt(0));
            await ctx.blobs.put(key, bytes, { contentType: "audio/mpeg" });
            reply.media = { kind: "voice", key, duration };
          }
        }
      } catch {
        // 生成失败明说（审计 P1），不让台词说「画好了」却没图。
        const kind = media.kind === "image" ? "图片" : media.kind === "voice" ? "语音条" : "文件";
        delete reply.media;
        if (reply.content.length <= 100) reply.content += `（刚才想发的${kind}没发出来）`;
      }
    }
    return replies;
  };
}

/** Jade 语音转文字走主机本地模型（privileged.chatTranscribe），
 *  失败回 null 由存储层明说，成员不装懂。 */
function transcriber(ctx: Ctx): Transcriber {
  return async (voice) => {
    const made = await ctx.executePrivileged(privileged.chatTranscribe, voice);
    return made.text;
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
      }).optional(),
      voice:z.object({
        data:z.string().min(4).max(2800000).base64(),
        mime:z.string().min(3).max(80).regex(/^audio\/[a-z0-9.+-]+(?:;[^\x00-\x1f]*)?$/i),
        duration:z.number().int().min(1).max(60),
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
  readDailyVoice: defineAction({
    description:"Fetch Jade's own voice bubble bytes for playback in a specific conversation and generation.",
    request:z.object({channel:channelShape,generation:generationShape,requestId:z.string().uuid()}),
    response:z.object({data:z.string(),mime:z.string(),duration:z.number()}),
    handler:readDailyVoice,
  }),
  flushDailyChat: defineAction({
    description: "Claim an eligible stored chat batch and generate at most one simulated reply round. Durable per-bubble delivery timestamps; no work or member wake.",
    request: z.object({ channel: channelShape }),
    response: z.object({ ok: z.boolean() }),
    privileged: [privileged.chatVoice, privileged.chatTranscribe],
    async handler(ctx, { channel }) { return flushDailyChat(ctx, channel, generator(ctx), Date.now, Math.random, undefined, transcriber(ctx)); },
  }),
  retryDailyChat: defineAction({
    description: "Explicitly retry a failed chat batch without repeating Jade's messages.",
    request: z.object({ channel: channelShape, generation: generationShape, seq: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    privileged: [privileged.chatVoice, privileged.chatTranscribe],
    async handler(ctx, { channel, generation, seq }) { return flushDailyChat(ctx, channel, generator(ctx), Date.now, Math.random, { generation, seq }, transcriber(ctx)); },
  }),
  repairDailyVoice: defineAction({
    description: "Repair a stored voice bubble that will not play: return a fresh URL, or re-synthesize it in the member's current voice and update the stored reply.",
    request: z.object({ channel: channelShape, generation: generationShape,
      seq: z.number().int().positive(), replyIndex: z.number().int().min(0).max(7),
      force: z.boolean().default(false) }),
    response: z.object({ url: z.string(), duration: z.number(), key: z.string() }),
    privileged: [privileged.chatVoice],
    async handler(ctx, args) {
      const target = await voiceReplyForRepair(ctx, args);
      if (!target) throw Error("这条语音找不到了，请刷新聊天。");
      // 先只换新链接：旧 URL 失效/过期时这一步就够，不重合成。
      if (!args.force) {
        const head = await ctx.blobs.head(target.key).catch(() => null);
        if (head && head.size > 100)
          return { url: await ctx.blobs.getUrl(target.key), duration: target.duration, key: target.key };
      }
      // blob 缺失/为空/客户端确认仍播不出（force）：按说话人
      // 当前定版音色重新合成，回写这条回复，下次直接播新的。
      const made = await ctx.executePrivileged(privileged.chatVoice,
        { memberId: target.memberId, text: target.content });
      if (!made.data) throw Error("这条语音重新合成失败，请稍后再点。");
      const duration = made.duration ?? Math.max(1, Math.round(target.content.length / 4.2));
      const key = `${await voiceKey(target.memberId, target.content)}-${duration}.mp3`;
      const bytes = Uint8Array.from(atob(made.data), c => c.charCodeAt(0));
      await ctx.blobs.put(key, bytes, { contentType: "audio/mpeg" });
      await replaceVoiceReply(ctx, args, key, duration);
      return { url: await ctx.blobs.getUrl(key), duration, key };
    },
  }),
  dailyChatUnread: defineAction({
    description: "Read persisted unread counts for arrived bubbles in the five private conversations, plus the group chat's current/last speaker for its avatar.",
    request: z.object({}),
    response: z.object({ counts: z.array(z.object({ channel: channelShape, count: z.number(), speaker: memberShape.nullable() })) }),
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
    privileged: [privileged.chatVoice, privileged.chatTranscribe],
    async handler(ctx) { return catchUpDailyChat(ctx, generator(ctx), Date.now, "catchup", Math.random, transcriber(ctx)); },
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
    privileged: [privileged.chatVoice, privileged.chatTranscribe],
    async handler(ctx) {
      const result = await catchUpDailyChat(ctx, generator(ctx), Date.now, "scheduled", Math.random, transcriber(ctx));
      const lastSuccessMs = Date.now();
      await ctx.db<typeof schema>().insert(schema.dailyChatScheduleStatus).values({ id: 1, lastSuccessMs })
        .onConflictDoUpdate({ target: schema.dailyChatScheduleStatus.id, set: { lastSuccessMs } });
      return result;
    },
  }),
};
