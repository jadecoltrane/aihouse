// Run with Bun. Disposable in-memory SQLite + fake inference/clock.
// Jade 2026-12-21: 气泡先出现又消失、已读未读、真人延迟节奏。
// 连续多轮对话逐时扫描：已出现的气泡不消失、打字气泡只在
// 真打字窗出现且消失必伴随气泡落地、已读只增不回退。
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { sendDailyChat, flushDailyChat, listDailyChat } from "../server/src/daily-chat-store.ts";
import { readDelayMs, urgentMessage } from "../server/src/daily-chat-core.mjs";
import * as schema from "../server/src/schema.ts";

const sql = new Database(":memory:");
sql.exec("PRAGMA foreign_keys=ON");
for (const file of readdirSync(new URL("../drizzle/", import.meta.url))
  .filter(f => /^\d{4}.*\.sql$/.test(f)).sort())
  sql.exec(readFileSync(new URL("../drizzle/" + file, import.meta.url), "utf8"));
const db = drizzle(sql, { schema });
const ctx = { db: () => db };
const req = (channel, message) => ({ channel, message, generation: 0, requestId: crypto.randomUUID() });
let now = Date.now();
Date.now = () => now;
const clock = () => now;
let seed = 42;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const list = async channel => (await listDailyChat(ctx, { channel })).turns;
const lookup = async (channel, seq) => (await list(channel)).find(t => t.seq === seq);

// 已读延迟分布：平淡可慢、催促必快、深夜更慢。
assert.ok(urgentMessage("快点回我！！") && urgentMessage("在吗") && !urgentMessage("今天天气不错"));
for (let i = 0; i < 200; i++)
  assert.ok(readDelayMs(random, { urgent: true }) <= 15000, "urgent read is fast");
assert.ok(readDelayMs(() => .99) > 60000, "sometimes reads much later");
assert.ok(readDelayMs(() => .5, { night: true }) > readDelayMs(() => .5), "night reads slower");

async function sweep(channel, seq, until, label) {
  let prev = null;
  const seenContents = [];
  while (now <= until) {
    const turn = await lookup(channel, seq);
    assert.ok(turn, label + ": turn stays listed");
    const contents = turn.replies.map(r => r.content);
    assert.ok(contents.length >= seenContents.length, label + ": bubbles never disappear");
    assert.deepEqual(contents.slice(0, seenContents.length), seenContents,
      label + ": shown bubbles never change or reorder");
    seenContents.splice(0, seenContents.length, ...contents);
    if (prev?.typing && !turn.typing)
      assert.ok(contents.length > prev.count,
        label + ": typing bubble only leaves when its message lands");
    if (prev?.typing && turn.typing && prev.typing.memberId !== turn.typing.memberId)
      assert.ok(contents.length > prev.count,
        label + ": typing hands over only after a bubble lands");
    for (const input of turn.inputs) {
      const before = prev?.reads.get(input.requestId) ?? [];
      assert.ok(before.every(m => input.readBy.includes(m)),
        label + ": read state never rolls back");
    }
    prev = { count: contents.length, typing: turn.typing,
      reads: new Map(turn.inputs.map(i => [i.requestId, i.readBy])) };
    now += 400;
  }
  return lookup(channel, seq);
}

// 单聊连续三轮：排队/生成期不亮打字气泡，落地无缝衔接。
for (let round = 0; round < 3; round++) {
  const sent = await sendDailyChat(ctx, req("gpt", "第" + round + "轮，慢慢聊"));
  assert.equal(sent.status, "queued");
  assert.equal(sent.typing, null, "no typing bubble while queued");
  assert.deepEqual(sent.inputs[0].readBy, [], "starts unread");
  const plan = JSON.parse(sql.query(
    "SELECT read_plan_json FROM daily_chat_turns WHERE seq=?").get(sent.seq).read_plan_json);
  assert.ok(plan.gpt > sent.createdAt, "read plan persisted at send time");
  now += 7000;
  let typingDuringGeneration = "unset";
  await flushDailyChat(ctx, "gpt", async () => {
    typingDuringGeneration = (await lookup("gpt", sent.seq)).typing;
    return [{ memberId: "gpt", content: "嗯，我在听。" },
            { memberId: "gpt", content: "这一轮慢慢说，不急。" }];
  }, clock, random);
  assert.equal(typingDuringGeneration, null, "no typing bubble while generating");
  const done = await sweep("gpt", sent.seq, now + 180000, "direct round " + round);
  assert.equal(done.replies.length, 2);
  assert.equal(done.typing, null);
  assert.deepEqual(done.inputs[0].readBy, ["gpt"], "speaker has read by reply time");
  // 刷新重进：同一时刻重读，已读与气泡原样。
  const again = await lookup("gpt", sent.seq);
  assert.deepEqual(again.inputs[0].readBy, ["gpt"]);
  assert.equal(again.replies.length, 2);
}

// 群聊：四人各自随机已读，人数只增；说话人打字前必已读；
// 最终四人全读。点开名单的数据就是 inputs[].readBy。
{
  const sent = await sendDailyChat(ctx, req("group", "大家都在吗，聊聊今晚吃什么"));
  assert.deepEqual(sent.inputs[0].readBy, []);
  now += 7000;
  const pool = [
    { memberId: "chii", content: "主人~，今晚想吃点热乎的。" },
    { memberId: "grok", content: "又吃火锅？上次辣得谁直喝水。" },
    { memberId: "gemini", content: "寿喜锅！甜甜的，配无菌蛋。" },
    { memberId: "gpt", content: "我投寿喜锅一票，顺便煮点乌冬。" },
  ];
  let speakers = 0;
  await flushDailyChat(ctx, "group", async ({ selection }) => {
    speakers = selection.count;
    return pool.slice(0, speakers);
  }, clock, random);
  const done = await sweep("group", sent.seq, now + 600000, "group round");
  assert.equal(done.replies.length, speakers);
  assert.deepEqual([...done.inputs[0].readBy].sort(), ["chii", "gemini", "gpt", "grok"],
    "everyone eventually reads, including the silent member");
}

// 催促消息：已读计划明显提前，且只往前拉不回退。
{
  const sent = await sendDailyChat(ctx, req("chii", "快点回我！！"));
  const plan = JSON.parse(sql.query(
    "SELECT read_plan_json FROM daily_chat_turns WHERE seq=?").get(sent.seq).read_plan_json);
  assert.ok(plan.chii - sent.createdAt <= 16000, "urgent message is read fast");
  now += 7000;
  await flushDailyChat(ctx, "chii", async () =>
    [{ memberId: "chii", content: "主人~，我来了，怎么啦？" }], clock, random);
  const done = await sweep("chii", sent.seq, now + 60000, "urgent round");
  assert.deepEqual(done.inputs[0].readBy, ["chii"]);
  assert.equal(done.replies.length, 1);
}

console.log("PASS: bubbles never vanish, typing only in its real window and lands seamlessly, read receipts persist and only grow, urgent reads fast");
