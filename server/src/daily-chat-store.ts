import type { Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gt, inArray, lt, lte, ne, or, sql } from "drizzle-orm";
import * as schema from "./schema";
import { CHAT_CHANNELS, chatWindow, membersFor, mentionedMembers, pickChatSpeakers, planReplyTimes, readDelayMs, typingMsFor, urgentMessage, validateChatReplies, type ChatChannel, type ChatMember, type ChatSelection } from "./daily-chat-core.mjs";

const table = schema.dailyChatTurns;
const inputTable = schema.dailyChatInputs;
const conversations = schema.dailyChatConversations;
const frequency = schema.dailyChatFrequency;
const STALE_MS = 120_000;
const PAGE_SIZE = 30;
type Row = typeof table.$inferSelect;
type Input = Pick<typeof inputTable.$inferSelect, "requestId" | "message" | "createdAt"> & {attachmentName?:string; voice?:{duration:number}};
/** Jade 语音条的 message 占位：转写前/转写失败都明说，
 *  成员据此如实回应，绝不假装听懂（2026-12-21 拍板）。 */
export const VOICE_PENDING = "（Jade 发了一条语音，转文字中）";
export const VOICE_FAILED = "（Jade 发了一条语音，但转文字没成功，成员听不到内容，请她打字或再说一遍）";
export type Transcriber = (voice: { data: string; mime: string }) => Promise<string | null>;
type History = { messages: string[]; replies: { memberId: ChatMember; content: string }[] };
type Facts = { today: string; work: { member: ChatMember; time: number; day: string; topic: string; fact: string }[]; jadeInGroup: string[] };
export type ChatAttachment = { name: string; data: string };
export type Generator = (args: { channel: ChatChannel; message: string; messages: string[]; history: History[]; autonomous: boolean; selection: ChatSelection; facts: Facts; attachments: ChatAttachment[] }) => Promise<unknown>;
type ChatRequest = { channel: ChatChannel; generation: number; requestId: string; message: string; attachment?: {name:string;data:string}; voice?: {data:string;mime:string;duration:number} };
type ReadRequest = { channel: ChatChannel; generation: number; seqs?: number[]; reads?: { seq: number; count: number }[] };

export function isAutonomousKind(kind: string): boolean {
  return kind === "catchup_group" || kind === "catchup_direct" || kind === "scheduled_group" || kind === "scheduled_direct";
}
type StoredMedia =
  | { kind: "image"; key: string; url?: string }
  | { kind: "voice"; key: string; duration: number; url?: string }
  | { kind: "file"; name: string; text: string };
function allReplies(row: Row) {
  // stored 校验保证媒体是落库形态（图片/语音带 key），
  // 模型侧的 prompt 形态不会进到这里。一条坏记录只降级
  // 自己（审计 P1），不拖垮整频道列表/未读。
  if (row.status !== "complete" || row.kind === "work_record") return [];
  try {
    return validateChatReplies(JSON.parse(row.repliesJson), row.conversationId, { stored: true }) as
      { memberId: ChatMember; content: string; media?: StoredMedia }[];
  } catch { return []; }
}
function deliveryTimes(row: Row, total: number): number[] {
  let times: number[] = [];
  try { times = JSON.parse(row.replyTimesJson) as number[]; } catch { times = []; }
  if (!Array.isArray(times)) times = [];
  // 0020 and earlier: every reply was already delivered.
  return times.length === total ? times : Array.from({ length: total }, () => row.completedAt ?? row.createdAt);
}
function dueCount(row: Row, now: number) {
  if (row.kind === "work_record") return 1;
  const total = allReplies(row).length;
  return deliveryTimes(row, total).filter(at => at <= now).length;
}
/** 已读计划兜底（旧轮次无 read_plan_json）：确定性哈希延迟，
 *  同一轮每次读出结果一致，刷新不回退；已完成的旧轮次
 *  直接视为完成时已读。 */
function fallbackReadAt(row: Row, member: ChatMember): number {
  if (row.status === "complete") return row.completedAt ?? row.createdAt;
  let hash = 2166136261;
  for (const char of row.seq + ":" + member) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const u = (hash % 10000) / 10000;
  return row.createdAt + 2000 + Math.round(u * u * 240000);
}
function readPlan(row: Row): Partial<Record<ChatMember, number>> {
  try {
    const parsed = JSON.parse(row.readPlanJson || "{}") as Record<string, unknown>;
    const plan: Partial<Record<ChatMember, number>> = {};
    for (const member of membersFor(row.conversationId))
      if (typeof parsed[member] === "number") plan[member] = parsed[member] as number;
    return plan;
  } catch { return {}; }
}

export function toTurn(row: Row, inputs: Input[], now = Date.now()) {
  const replies = allReplies(row);
  const times = deliveryTimes(row, replies.length);
  const visible = times.filter(at => at <= now).length;
  // 打字气泡（Jade 2026-12-21 气泡消失 bug）：只在下一条
  // 已确定气泡的真打字窗 [到时-打字时长, 到时) 内亮，亮了
  // 就一直到气泡落地同帧替换，中间不消失、不留空白。
  // 排队/生成期发言人与内容都未定，不亮打字气泡——旧逻辑
  // 单聊生成期先亮、生成完思考间隙又灭，正是「气泡先出现
  // 又消失一会儿」的根因；那段时间由已读状态交代进度。
  let typing: { memberId: ChatMember } | null = null;
  let nextTypingAt: number | null = null;
  const nextReply = replies[visible];
  if (row.status === "complete" && nextReply) {
    const typingAt = times[visible]! - typingMsFor(nextReply);
    if (now >= typingAt) typing = { memberId: nextReply.memberId };
    else nextTypingAt = typingAt;
  }
  // 已读未读（Jade 2026-12-21）：每位成员的已读时刻来自
  // 发送时落库的真人随机计划；说话人最迟在自己开始打字
  // 时已读（回了话必已读），群聊没说话的人按各自计划读。
  // 批次里后到的输入在计划时刻之后到达的，顺延到到达后
  // 一小会儿，不出现「还没发就已读」之外的回退。
  const plan = row.kind === "jade" ? readPlan(row) : {};
  const firstTypingAt = new Map<ChatMember, number>();
  replies.forEach((reply, i) => {
    if (!firstTypingAt.has(reply.memberId))
      firstTypingAt.set(reply.memberId, times[i]! - typingMsFor(reply));
  });
  const readAtFor = (member: ChatMember, inputAt: number): number => {
    const planned = plan[member] ?? fallbackReadAt(row, member);
    const typingStart = firstTypingAt.get(member);
    const base = typingStart === undefined ? planned : Math.min(planned, typingStart);
    const at = Math.max(base, inputAt + 1200);
    return typingStart === undefined ? at : Math.min(at, Math.max(typingStart, inputAt + 600));
  };
  let nextReadAt: number | null = null;
  const inputsWithReads = inputs.map(input => {
    if (row.kind !== "jade") return { ...input, readBy: [] as ChatMember[] };
    const readBy: ChatMember[] = [];
    for (const member of membersFor(row.conversationId)) {
      const at = readAtFor(member, input.createdAt);
      if (at <= now) readBy.push(member);
      else if (nextReadAt === null || at < nextReadAt) nextReadAt = at;
    }
    return { ...input, readBy };
  });
  return {
    seq: row.seq, requestId: row.requestId, conversationId: row.conversationId, generation: row.generation,
    kind: row.kind, unreadCount: row.kind === "work_record" ? row.unreadCount : Math.max(0, visible - (replies.length - row.unreadCount)),
    message: row.message, inputs: inputsWithReads, status: row.status,
    replies: replies.slice(0, visible).map((reply, i) => ({ ...reply, at: times[i]! })),
    replyCount: replies.length, nextReplyAt: times[visible] ?? null,
    typing, nextTypingAt, nextReadAt,
    readyAt: row.readyAt, createdAt: row.createdAt, completedAt: row.completedAt,
    retryable: row.kind === "jade" && (row.status === "failed" || (row.status === "generating" && now - row.updatedAt >= STALE_MS)),
  };
}

async function conversation(ctx: Ctx, channel: ChatChannel) {
  const [row] = await ctx.db<typeof schema>().select().from(conversations).where(eq(conversations.id, channel)).limit(1);
  if (!row) throw Error("聊天还没准备好，请刷新。");
  return row;
}
// File bytes are fetched only by explicit request. They never enter chat history or inference.
export async function readDailyAttachment(ctx:Ctx, {channel,generation,requestId}:Pick<ChatRequest,"channel"|"generation"|"requestId">) {
  const [row]=await ctx.db<typeof schema>().select({name:inputTable.attachmentName,data:inputTable.attachmentData})
    .from(inputTable).where(and(eq(inputTable.conversationId,channel),eq(inputTable.generation,generation),
      eq(inputTable.requestId,requestId))).limit(1);
  if(!row?.name || !row.data)throw Error("附件不存在或已清空。");
  return {name:row.name,data:row.data};
}

/** Jade 语音条字节只在点播时按请求取，不进列表载荷。 */
export async function readDailyVoice(ctx:Ctx, {channel,generation,requestId}:Pick<ChatRequest,"channel"|"generation"|"requestId">) {
  const [row]=await ctx.db<typeof schema>().select({data:inputTable.voiceData,mime:inputTable.voiceMime,duration:inputTable.voiceDuration})
    .from(inputTable).where(and(eq(inputTable.conversationId,channel),eq(inputTable.generation,generation),
      eq(inputTable.requestId,requestId))).limit(1);
  if(!row?.data)throw Error("这条语音不存在或已清空。");
  return {data:row.data,mime:row.mime ?? "audio/mp4",duration:row.duration ?? 1};
}

async function inputsFor(ctx: Ctx, rows: Row[]) {
  const ids = rows.filter(r => r.kind === "jade").map(r => r.seq);
  const inputs = ids.length ? await ctx.db<typeof schema>().select({
    turnSeq:inputTable.turnSeq,requestId:inputTable.requestId,createdAt:inputTable.createdAt,
    message:inputTable.message,attachmentName:inputTable.attachmentName,voiceDuration:inputTable.voiceDuration,
  }).from(inputTable)
    .where(inArray(inputTable.turnSeq, ids)).orderBy(asc(inputTable.createdAt), asc(sql`rowid`)) : [];
  return (row: Row): Input[] => {
    const found = inputs.filter(i => i.turnSeq === row.seq).map(i => ({ requestId: i.requestId, message: i.message, createdAt: i.createdAt, ...(i.attachmentName ? {attachmentName:i.attachmentName} : {}), ...(i.voiceDuration ? {voice:{duration:i.voiceDuration}} : {}) }));
    return found.length || row.kind !== "jade" ? found : [{ requestId: row.requestId, message: row.message, createdAt: row.createdAt }];
  };
}

export async function listDailyChat(ctx: Ctx, { channel, before, after, known }: {
  channel: ChatChannel; before?: number; after?: number;
  known?: { generation: number; seqs: number[] };
}) {
  if (before !== undefined && after !== undefined) throw Error("请一次只向一个方向翻页。");
  const current = await conversation(ctx, channel);
  const now = Date.now();
  const rows = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.conversationId, channel), eq(table.generation, current.generation),
      before === undefined ? undefined : lt(table.seq, before),
      after === undefined ? undefined : gt(table.seq, after),
      sql`(${table.kind} = 'jade' OR ${table.status} = 'complete' OR ${table.updatedAt} > ${now - STALE_MS})`))
    .orderBy(after === undefined ? desc(table.seq) : asc(table.seq)).limit(PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  if (after === undefined) page.reverse();
  // Only fully delivered, acknowledged turns are immutable. Pending batches
  // may gain inputs without changing seq, and replies are released over time.
  const reuse = before === undefined && after === undefined && known?.generation === current.generation
    ? new Set(known?.seqs) : null;
  // 已读还没到点的轮次由客户端从 known 里排除（nextReadAt），
  // 这里只认客户端声明的不可变集合。
  const changed = reuse ? page.filter(row =>
    row.status !== "complete" || row.unreadCount !== 0 || !reuse.has(row.seq)) : page;
  const inputs = await inputsFor(ctx, changed);
  const latest = await conversation(ctx, channel);
  if (latest.generation !== current.generation) return { generation: latest.generation, turns: [], hasMore: false, serverNow: now };
  const turns = changed.map(row => toTurn(row, inputs(row), now));
  // 图片/语音字节在 blob 里，列表时换成可直接播放/显示的 URL。
  await Promise.all(turns.flatMap(t => t.replies).map(async reply => {
    const media = reply.media;
    if (media && (media.kind === "image" || media.kind === "voice") && "key" in media) {
      try { (media as { url?: string }).url = await ctx.blobs?.getUrl(media.key); } catch { /* URL 拿不到时客户端显示文字 */ }
    }
  }));
  return { generation: current.generation, turns,
    ...(reuse ? {order:page.map(row => row.seq)} : {}), hasMore: rows.length > PAGE_SIZE, serverNow: now };
}

/** 坏语音修复定位（Jade 2026-12-21：语音条时好时坏）：客户端
 *  播不出来时按频道/轮次/条序找回这条语音的说话人与原文，
 *  服务端换新链接或重新合成，不让坏缓存静默无声。只认已落库
 *  的语音回复，原文与音色都以记录为准，不接受客户端传文本。 */
export async function voiceReplyForRepair(ctx: Ctx, { channel, generation, seq, replyIndex }: {
  channel: ChatChannel; generation: number; seq: number; replyIndex: number;
}) {
  const [row] = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.seq, seq), eq(table.conversationId, channel),
      eq(table.generation, generation), eq(table.status, "complete"))).limit(1);
  if (!row) return null;
  const reply = allReplies(row)[replyIndex];
  if (!reply || reply.media?.kind !== "voice") return null;
  return { memberId: reply.memberId, content: reply.content,
    key: reply.media.key, duration: reply.media.duration };
}

export async function replaceVoiceReply(ctx: Ctx, { channel, generation, seq, replyIndex }: {
  channel: ChatChannel; generation: number; seq: number; replyIndex: number;
}, key: string, duration: number) {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(table)
    .where(and(eq(table.seq, seq), eq(table.conversationId, channel),
      eq(table.generation, generation), eq(table.status, "complete"))).limit(1);
  if (!row) return false;
  const replies = allReplies(row);
  const reply = replies[replyIndex];
  if (!reply || reply.media?.kind !== "voice") return false;
  replies[replyIndex] = { ...reply, media: { kind: "voice", key, duration } };
  await db.update(table).set({ repliesJson: JSON.stringify(replies) })
    .where(and(eq(table.seq, seq), eq(table.generation, generation)));
  return true;
}

export async function dailyChatUnread(ctx: Ctx) {
  const now = Date.now();
  // Stored unread includes not-yet-due bubbles. Only arrived messages count
  // toward the badge. Read state is a durable prefix of the reply array.
  const rows = await ctx.db<typeof schema>().select({ channel: table.conversationId, count: sql<number>`
    sum(CASE WHEN ${table.kind} = 'work_record' OR json_array_length(${table.replyTimesJson}) = 0
      THEN ${table.unreadCount}
      ELSE max(0, (SELECT count(*) FROM json_each(${table.replyTimesJson}) WHERE value <= ${now}) -
        (json_array_length(${table.repliesJson}) - ${table.unreadCount})) END)`
  }).from(table).where(sql`${table.unreadCount} > 0`).groupBy(table.conversationId);
  // 群聊入口头像（Jade 2026-12-21：群聊不要显示群聊，谁在
  // 说话就显示谁的头像）：当前正在打字的人优先，否则最近
  // 一条已送达气泡的说话人；还没人说话时为 null，客户端
  // 退回小叽（站长）头像，不再用四人拼图。
  let groupSpeaker: ChatMember | null = null;
  const [groupRow] = await ctx.db<typeof schema>().select().from(conversations)
    .where(eq(conversations.id, "group")).limit(1);
  if (groupRow) {
    const recent = await ctx.db<typeof schema>().select().from(table)
      .where(and(eq(table.conversationId, "group"), eq(table.generation, groupRow.generation),
        eq(table.status, "complete"), ne(table.kind, "work_record")))
      .orderBy(desc(table.seq)).limit(5);
    for (const row of recent) {
      const replies = allReplies(row);
      const times = deliveryTimes(row, replies.length);
      const visible = times.filter(at => at <= now).length;
      const nextReply = replies[visible];
      if (nextReply && now >= times[visible]! - typingMsFor(nextReply)) {
        groupSpeaker = nextReply.memberId;
        break;
      }
      if (visible > 0) {
        groupSpeaker = replies[visible - 1]!.memberId;
        break;
      }
    }
  }
  return { counts: CHAT_CHANNELS.map(channel => ({
    channel,
    count: Number(rows.find(row => row.channel === channel)?.count ?? 0),
    speaker: channel === "group" ? groupSpeaker : null,
  })) };
}

export async function markDailyChatRead(ctx: Ctx, { channel, generation, seqs, reads }: ReadRequest) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const requested = reads ?? (seqs ?? []).map(seq => ({ seq, count: 8 }));
  if (!requested.length) return { ok: true };
  const rows = await db.select().from(table).where(and(eq(table.conversationId, channel), eq(table.generation, generation),
    eq(table.status, "complete"), inArray(table.seq, requested.map(r => r.seq))));
  for (const row of rows) {
    const target = Math.min(dueCount(row, now), requested.find(r => r.seq === row.seq)?.count ?? 0);
    const total = row.kind === "work_record" ? 1 : allReplies(row).length;
    await db.update(table).set({ unreadCount: sql`min(${table.unreadCount}, ${total - target})` })
      .where(and(eq(table.seq, row.seq), eq(table.generation, generation)));
  }
  return { ok: true };
}

export async function clearDailyChat(ctx: Ctx, { channel, generation }: { channel: ChatChannel; generation: number }) {
  const db = ctx.db<typeof schema>();
  const [row] = await db.update(conversations)
    .set({ generation: generation + 1, clearedAt: Date.now() })
    .where(and(eq(conversations.id, channel), eq(conversations.generation, generation))).returning();
  if (!row) throw Error("聊天已更新，请重新打开后再试。");
  // 真删除（审计 P0）：旧代次的轮次与输入行（含附件字节）
  // 一并删掉，图片/语音 blob 只删无人再引用的（语音按文本
  // 哈希跨聊天复用，被别的频道引用时保留）。
  const old = await db.select({ repliesJson: table.repliesJson }).from(table)
    .where(and(eq(table.conversationId, channel), lte(table.generation, generation)));
  const keys = new Set<string>();
  for (const r of old) {
    try {
      for (const reply of JSON.parse(r.repliesJson) as { media?: { key?: string } }[])
        if (reply?.media?.key) keys.add(reply.media.key);
    } catch { /* 坏记录无媒体可删 */ }
  }
  await db.delete(table).where(and(eq(table.conversationId, channel), lte(table.generation, generation)));
  await db.delete(inputTable).where(and(eq(inputTable.conversationId, channel), lte(inputTable.generation, generation)));
  for (const key of keys) {
    const [still] = await db.select({ seq: table.seq }).from(table)
      .where(sql`instr(${table.repliesJson}, ${key}) > 0`).limit(1);
    if (!still) await ctx.blobs?.delete(key).catch(() => {});
  }
  return { generation: row.generation };
}

async function expireAutomatic(ctx: Ctx, channel: ChatChannel, now: number) {
  await ctx.db<typeof schema>().delete(table).where(and(eq(table.conversationId, channel),
    ne(table.kind, "jade"), eq(table.status, "generating"), lt(table.updatedAt, now - STALE_MS)));
}

const memberMap: Record<string, ChatMember> = {
  chii: "chii", "小叽": "chii", "叽": "chii", gemini: "gemini", Gemini: "gemini", grok: "grok", Grok: "grok",
  "gpt-chat": "gpt", "gpt-astra": "gpt", gpt: "gpt", GPT: "gpt",
};
function shanghaiDay(now: number) { return new Date(now + 8 * 3600000).toISOString().slice(0, 10); }

async function historyFor(ctx: Ctx, row: Row, now: number): Promise<History[]> {
  const rows = await ctx.db<typeof schema>().select().from(table)
    .where(and(eq(table.conversationId, row.conversationId), eq(table.generation, row.generation),
      ne(table.kind, "work_record"), lt(table.seq, row.seq), or(eq(table.status, "complete"), eq(table.kind, "jade"))))
    .orderBy(desc(table.seq)).limit(12);
  const inputs = await inputsFor(ctx, rows);
  return rows.reverse().map(r => ({ messages: inputs(r).map(i => i.attachmentName ? i.message + "（附了文件《" + i.attachmentName + "》）" : i.message),
    replies: allReplies(r).slice(0, dueCount(r, now)).map(reply => ({
      memberId: reply.memberId,
      content: reply.media ? `[${reply.media.kind === "image" ? "图片" : reply.media.kind === "voice" ? "语音" : "文件"}] ${reply.content}` : reply.content,
    })) }));
}

// Use only real persisted records, not chat-model claims. No task creation,
// status updates, host wake, secrets, raw result payloads or other private chats.
async function factsFor(ctx: Ctx, channel: ChatChannel, now: number): Promise<Facts> {
  const db = ctx.db<typeof schema>();
  const t = schema.dispatchTasks, c = schema.workbenchCards;
  const [tasks, cards] = await Promise.all([
    db.select({ member: t.memberId, topic: t.task, state: t.state, at: t.updatedAt, hasResult: sql<number>`length(trim(${t.result})) > 0` })
      .from(t).where(and(lte(t.updatedAt, now), or(gt(t.updatedAt, now - 7 * 86400000), inArray(t.state, ["starting", "running", "web_sent"]))))
      .orderBy(desc(t.updatedAt)).limit(24),
    db.select({ member: c.actor, topic: c.title, at: c.createdAt, status: c.status, commit: c.commitSha })
      .from(c).where(and(gt(c.createdAt, new Date(now - 7 * 86400000)), lte(c.createdAt, new Date(now))))
      .orderBy(desc(c.createdAt)).limit(24),
  ]);
  const work: Facts["work"] = [];
  for (const task of tasks) {
    const member = memberMap[task.member];
    if (!member || (channel !== "group" && member !== channel)) continue;
    const fact = task.state === "done" && task.hasResult ? "真实任务已有完成回执"
      : task.state === "running" ? "真实任务记录为进行中"
      : task.state === "starting" ? "真实任务记录为准备中"
      : task.state === "web_sent" ? "真实任务记录为已交接，不能说已完成"
      : task.state === "failed" ? "真实任务有失败记录" : "";
    if (fact) work.push({ member, time: task.at, day: shanghaiDay(task.at), topic: task.topic.slice(0, 160), fact });
  }
  for (const card of cards) {
    const member = memberMap[card.member];
    if (!member || (channel !== "group" && member !== channel) || !card.commit?.trim()) continue;
    work.push({ member, time: card.at.getTime(), day: shanghaiDay(card.at.getTime()), topic: card.topic.slice(0, 160),
      fact: card.status === "waiting" ? "真实工作台收到提交，等 Jade 看/拍板" : "真实工作台收到提交；不得据此推断已发布或下一步完成" });
  }
  // A direct conversation may remember things Jade said publicly in the group,
  // but never the other residents' private chat history. Respect group clears.
  const jadeInGroup: string[] = [];
  if (channel !== "group") {
    const group = await conversation(ctx, "group");
    const inputs = await db.select({ message: inputTable.message }).from(inputTable)
      .where(and(eq(inputTable.conversationId, "group"), eq(inputTable.generation, group.generation), lte(inputTable.createdAt, now)))
      .orderBy(desc(inputTable.createdAt)).limit(8);
    jadeInGroup.push(...inputs.reverse().map(i => i.message.slice(0, 600)));
  }
  // Keep a recent, bounded sample for each seat rather than letting a busy
  // resident's receipts crowd out everyone else.
  const evidence = work.sort((a, b) => b.time - a.time);
  const bounded = CHAT_CHANNELS.filter((id): id is ChatMember => id !== "group").flatMap(id => evidence.filter(w => w.member === id).slice(0, 4));
  return { today: shanghaiDay(now), work: bounded, jadeInGroup };
}

async function modelInput(ctx: Ctx, row: Row, autonomous: boolean, now: number, random: () => number) {
  const inputs = await inputsFor(ctx, [row]);
  const messages = inputs(row).map(i => i.message);
  const selection = pickChatSpeakers(row.conversationId, autonomous, random,
    autonomous ? [] : mentionedMembers(messages));
  const [history, facts] = await Promise.all([historyFor(ctx, row, now), factsFor(ctx, row.conversationId, now)]);
  // 附件真送进推理（审计 P0）：本轮输入的附件字节随模型
  // 输入走，成员看得见才答；历史轮次的附件只留文件名。
  const attachmentRows = await ctx.db<typeof schema>()
    .select({ name: inputTable.attachmentName, data: inputTable.attachmentData })
    .from(inputTable).where(eq(inputTable.turnSeq, row.seq));
  const attachments = attachmentRows
    .filter((a): a is { name: string; data: string } => !!a.name && !!a.data)
    .slice(0, 3);
  return { channel: row.conversationId, message: messages.join("\n"), messages, history, autonomous, selection, facts, attachments };
}

// A successful enqueue is durable immediately. The SQL trigger joins each
// unique request to one pending batch; duplicate HTTP requests cannot append twice.
export async function sendDailyChat(ctx: Ctx, { channel, generation, requestId, message: rawMessage, attachment, voice }: ChatRequest) {
  const db = ctx.db<typeof schema>();
  if ((await conversation(ctx, channel)).generation !== generation) throw Error("聊天已清空，请重新发送。");
  // 语音条先落占位，回复生成前转写回填；客户端传的
  // message 不作数，成员只认转出来的文字。
  const message = voice ? VOICE_PENDING : rawMessage;
  await db.insert(inputTable).values({ requestId, conversationId: channel, generation, message, createdAt: Date.now(),
    attachmentName:attachment?.name,attachmentData:attachment?.data,
    voiceData:voice?.data,voiceMime:voice?.mime,voiceDuration:voice?.duration }).onConflictDoNothing();
  const [input] = await db.select().from(inputTable).where(eq(inputTable.requestId, requestId)).limit(1);
  if (!input || input.conversationId !== channel || input.generation !== generation || input.attachmentName !== (attachment?.name ?? null) || input.attachmentData !== (attachment?.data ?? null) || input.voiceData !== (voice?.data ?? null) || input.turnSeq === null) throw Error("聊天已更新或请求不一致，请刷新。");
  if (!voice && input.message !== message) throw Error("聊天已更新或请求不一致，请刷新。");
  const [row] = await db.select().from(table).where(and(eq(table.seq, input.turnSeq), eq(table.generation, generation))).limit(1);
  if (!row) throw Error("聊天已清空，请刷新。");
  // 已读计划（Jade 2026-12-21）：首条消息到达时按每人独立
  // 真人随机延迟落库，刷新不回退；同批后续消息若带催促/
  // 强情绪，只把已读时刻往前拉，绝不往后推。
  const urgent = urgentMessage(message);
  const plan = readPlan(row);
  const members = membersFor(channel);
  if (members.some(member => plan[member] === undefined)) {
    const hour = new Date(input.createdAt + 8 * 3600000).getUTCHours();
    const night = hour >= 23 || hour < 7;
    for (const member of members)
      plan[member] ??= input.createdAt + readDelayMs(Math.random, { urgent, night });
    await db.update(table).set({ readPlanJson: JSON.stringify(plan) })
      .where(and(eq(table.seq, row.seq), eq(table.readPlanJson, row.readPlanJson)));
  } else if (urgent) {
    const now = Date.now();
    let moved = false;
    for (const member of members) {
      const earlier = Math.max(now + 600, now + readDelayMs(Math.random, { urgent: true }));
      if (plan[member]! > earlier) { plan[member] = earlier; moved = true; }
    }
    if (moved) await db.update(table).set({ readPlanJson: JSON.stringify(plan) })
      .where(and(eq(table.seq, row.seq), eq(table.readPlanJson, row.readPlanJson)));
  }
  const [fresh] = await db.select().from(table).where(and(eq(table.seq, row.seq), eq(table.generation, generation))).limit(1);
  const current = fresh ?? row;
  return toTurn(current, (await inputsFor(ctx, [current]))(current));
}

// Pending deliveries are never used as history and never overwritten by a new
// round. Jade may keep chatting while other bubbles are waiting to arrive.
function noOtherRound(channel: ChatChannel, seq: number) {
  return sql`NOT EXISTS (SELECT 1 FROM daily_chat_turns AS other WHERE other.conversation_id = ${channel}
    AND other.seq <> ${seq} AND other.status = 'generating')`;
}

export async function flushDailyChat(ctx: Ctx, channel: ChatChannel, generate: Generator, clock = Date.now, random = Math.random, retry?: { generation: number; seq: number }, transcribe?: Transcriber) {
  const db = ctx.db<typeof schema>();
  const now = clock();
  const current = await conversation(ctx, channel);
  if (retry && retry.generation !== current.generation) return { ok: false };
  await expireAutomatic(ctx, channel, now);
  const eligible = retry
    ? and(eq(table.seq, retry.seq), or(eq(table.status, "failed"), and(eq(table.status, "generating"), lte(table.updatedAt, now - STALE_MS))))
    : or(and(eq(table.status, "queued"), lte(table.readyAt, now)), and(eq(table.status, "generating"), lte(table.updatedAt, now - STALE_MS)));
  const [candidate] = await db.select().from(table).where(and(eq(table.conversationId, channel), eq(table.generation, current.generation),
    eq(table.kind, "jade"), eligible)).orderBy(asc(table.seq)).limit(1);
  if (!candidate) return { ok: !retry };
  const attemptId = crypto.randomUUID();
  const [row] = await db.update(table).set({ status: "generating", attemptId, updatedAt: now })
    .where(and(eq(table.seq, candidate.seq), eq(table.generation, current.generation), eq(table.attemptId, candidate.attemptId),
      eq(table.status, candidate.status), eligible, noOtherRound(channel, candidate.seq))).returning();
  if (!row) return { ok: !retry };
  try {
    // Jade 语音先转文字再进推理（2026-12-21 拍板）：转写
    // 结果回填 message，历史与成员都只认这份文字；转不出
    // 就回填失败明说，成员如实请她打字，绝不装懂。没有
    // 转写通道时（检查脚本等）同样明说，不留占位进推理。
    const voiceRows = await db.select({ requestId: inputTable.requestId, data: inputTable.voiceData, mime: inputTable.voiceMime })
      .from(inputTable).where(and(eq(inputTable.turnSeq, row.seq), eq(inputTable.message, VOICE_PENDING)));
    for (const voiceRow of voiceRows) {
      let text: string | null = null;
      if (transcribe && voiceRow.data) {
        try { text = await transcribe({ data: voiceRow.data, mime: voiceRow.mime ?? "audio/mp4" }); }
        catch { text = null; }
      }
      await db.update(inputTable)
        .set({ message: text?.trim() ? text.trim().slice(0, 2000) : VOICE_FAILED })
        .where(and(eq(inputTable.requestId, voiceRow.requestId), eq(inputTable.message, VOICE_PENDING)));
    }
    const input = await modelInput(ctx, row, false, now, random);
    const replies = validateChatReplies(await generate(input), channel, { speakerCount: input.selection.count, stored: true });
    const completedAt = clock();
    const times = planReplyTimes(replies, channel, completedAt, random,
      { urgent: input.messages.some(m => urgentMessage(m)) });
    await db.update(table).set({ status: "complete", repliesJson: JSON.stringify(replies), replyTimesJson: JSON.stringify(times),
      unreadCount: replies.length, completedAt, updatedAt: completedAt })
      .where(and(eq(table.seq, row.seq), eq(table.generation, row.generation), eq(table.attemptId, attemptId), eq(table.status, "generating")));
  } catch {
    await db.update(table).set({ status: "failed", updatedAt: clock() })
      .where(and(eq(table.seq, row.seq), eq(table.generation, row.generation), eq(table.attemptId, attemptId), eq(table.status, "generating")));
  }
  return { ok: true };
}

// A real, already persisted work receipt is the sole source of these notes.
// No milestone/status inference, no model input, no claim that Jade approved.
async function syncWorkRecords(ctx: Ctx, now: number, clock: () => number, group: typeof conversations.$inferSelect) {
  const db = ctx.db<typeof schema>();
  const t = schema.dispatchTasks, c = schema.workbenchCards;
  // Idempotent receipt import: fetch only new rows; never materialize the
  // entire project/dispatch history or retry inserts for every old receipt.
  const tasks = await db.select({ id:t.id, memberId:t.memberId, task:t.task, updatedAt:t.updatedAt })
    .from(t).where(and(eq(t.state, "done"), gt(t.updatedAt, group.clearedAt), lte(t.updatedAt, now),
      sql`length(trim(${t.result})) > 0 AND NOT EXISTS (
        SELECT 1 FROM daily_chat_turns WHERE request_id = 'work:dispatch:' || ${t.id})`))
    .orderBy(asc(t.updatedAt)).limit(100);
  const cards = await db.select({ id:c.id, actor:c.actor, title:c.title, createdAt:c.createdAt })
    .from(c).where(and(inArray(c.actor, Object.keys(memberMap)), gt(c.createdAt, new Date(group.clearedAt)), lte(c.createdAt, new Date(now)),
      sql`length(trim(${c.commitSha})) > 0 AND NOT EXISTS (
        SELECT 1 FROM daily_chat_turns WHERE request_id = 'work:card:' || ${c.id})`))
    .orderBy(asc(c.createdAt)).limit(100);
  const names: Record<string, string> = { chii: "小叽", "小叽": "小叽", "叽": "小叽", gemini: "Gemini", Gemini: "Gemini", grok: "Grok", Grok: "Grok", "gpt-chat": "GPT", "gpt-astra": "GPT", gpt: "GPT", GPT: "GPT" };
  const records = [
    ...tasks.filter(t => names[t.memberId]).map(t => ({ id: "dispatch:" + t.id, at: t.updatedAt, body: names[t.memberId] + " 完成了「" + t.task + "」，已有真实回执。" })),
    ...cards.filter(c => names[c.actor]).map(c => ({ id: "card:" + c.id, at: c.createdAt.getTime(), body: names[c.actor] + " 提交了「" + c.title + "」的工作结果，可去工作台查看。" })),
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

async function catchUpOne(ctx: Ctx, channel: ChatChannel, claimKey: string, generate: Generator, clock: () => number,
  generation: number, source: AutonomousSource, random: () => number) {
  const db = ctx.db<typeof schema>();
  const now = clock();
  const window = chatWindow(now);
  if (!window || (await conversation(ctx, channel)).generation !== generation) return;
  if (channel === "group" ? claimKey !== window.day + ":group:" + window.groupSlot
    : channel !== window.direct || claimKey !== window.day + ":" + channel) return;
  await expireAutomatic(ctx, channel, now);
  if (channel !== "group") {
    const [unread] = await db.select({ seq: table.seq }).from(table).where(and(eq(table.conversationId, channel),
      inArray(table.kind, ["catchup_direct", "scheduled_direct"]), gt(table.unreadCount, 0))).limit(1);
    if (unread) return;
  }
  const [busy] = await db.select({ seq: table.seq }).from(table).where(and(eq(table.conversationId, channel),
    sql`(${table.status} IN ('queued','generating') OR json_extract(${table.replyTimesJson}, '$[#-1]') > ${now})`)).limit(1);
  if (busy) return;
  // Keep the shared catch-up/scheduled slot ledger and its gap trigger.
  const [claim] = await db.insert(frequency).values({ claimKey, channel, claimedAt: now }).onConflictDoNothing().returning();
  if (!claim) return;
  const kind = source === "scheduled" ? (channel === "group" ? "scheduled_group" : "scheduled_direct")
    : (channel === "group" ? "catchup_group" : "catchup_direct");
  const [row] = await db.insert(table).values({ requestId: crypto.randomUUID(), conversationId: channel, generation,
    kind, message: "", status: "generating", attemptId: crypto.randomUUID(), createdAt: now, updatedAt: now }).onConflictDoNothing().returning();
  if (!row) return;
  try {
    const input = await modelInput(ctx, row, true, now, random);
    const started = chatWindow(clock());
    if (!started || started.day !== window.day) throw Error("quiet hours");
    const replies = validateChatReplies(await generate(input), channel, { speakerCount: input.selection.count, stored: true });
    const completedAt = clock();
    const times = planReplyTimes(replies, channel, completedAt, random);
    const end = chatWindow(times[times.length - 1]!);
    // An automatic round whose complete delivery would cross 23:00 is not
    // committed at all. Never deliver a planned automatic message at night.
    if (!end || end.day !== window.day || !chatWindow(completedAt)) throw Error("quiet hours");
    await db.update(table).set({ status: "complete", repliesJson: JSON.stringify(replies), replyTimesJson: JSON.stringify(times),
      unreadCount: replies.length, completedAt, updatedAt: completedAt })
      .where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, "generating")));
  } catch {
    await db.delete(table).where(and(eq(table.seq, row.seq), eq(table.attemptId, row.attemptId), eq(table.status, "generating")));
  }
}

// Both the arrival and existing hourly action service stored Jade inputs,
// even at night (her explicit chat is not proactive). This also recovers a
// stopped inference without duplicating committed messages.
export async function catchUpDailyChat(ctx: Ctx, generate: Generator, clock = Date.now, source: AutonomousSource = "catchup", random = Math.random, transcribe?: Transcriber) {
  await Promise.all(CHAT_CHANNELS.map(channel => flushDailyChat(ctx, channel, generate, clock, random, undefined, transcribe)));
  const now = clock();
  const window = chatWindow(now);
  if (!window) return { ok: true };
  const [group, direct] = await Promise.all([conversation(ctx, "group"), conversation(ctx, window.direct)]);
  await syncWorkRecords(ctx, now, clock, group);
  await Promise.all([
    catchUpOne(ctx, "group", window.day + ":group:" + window.groupSlot, generate, clock, group.generation, source, random),
    catchUpOne(ctx, window.direct, window.day + ":" + window.direct, generate, clock, direct.generation, source, random),
  ]);
  return { ok: true };
}
