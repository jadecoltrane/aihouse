// 真定时闲聊专项：scheduledDailyChat 走的 catchUpDailyChat(source="scheduled")
// 与回屋补聊共用 chatWindow/claim/未读逻辑，只落 scheduled_* kind。
// Run with Bun: bun scripts/check-scheduled-chat.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { membersFor } from "../server/src/daily-chat-core.mjs";
import { catchUpDailyChat, dailyChatUnread, listDailyChat, markDailyChatRead } from "../server/src/daily-chat-store.ts";
import * as schema from "../server/src/schema.ts";

const dbFile = new Database(":memory:");
dbFile.exec("PRAGMA foreign_keys=ON");
for (const file of readdirSync(new URL("../drizzle/", import.meta.url)).filter(f => /^\d{4}.*\.sql$/.test(f)).sort()) {
  dbFile.exec(readFileSync(new URL("../drizzle/" + file, import.meta.url), "utf8"));
}
const db = drizzle(dbFile, { schema });
const ctx = { db: () => db };
const local = (day, hm) => Date.parse(day + "T" + hm + ":00+08:00");
const day = "2030-02-03", next = "2030-02-04";
let now = local(day, "06:59");
const realNow = Date.now;
Date.now = () => now;
const clock = () => now;
const turns = async channel => (await listDailyChat(ctx, { channel })).turns;
const count = async channel => (await dailyChatUnread(ctx)).counts.find(c => c.channel === channel).count;
const response = channel => membersFor(channel).map(memberId => ({ memberId, content: memberId === "chii" ? "主人~，你好。" : "今天的茶很香。" }));
let calls = [];
const generate = async ({ channel, autonomous }) => { assert.equal(autonomous, true); calls.push(channel); return response(channel); };
const scheduled = async () => catchUpDailyChat(ctx, generate, clock, "scheduled", () => .99);
const arrive = async () => catchUpDailyChat(ctx, generate, clock, "catchup", () => .99);

try {
  // 免打扰：07:00 前定时不发。
  await scheduled(); assert.equal(calls.length, 0);
  // 白天时段 1：群聊 scheduled 一轮 + 小叽 scheduled 私聊，时间是真实生成时刻。
  now = local(day, "09:00"); await scheduled();
  const group1 = (await turns("group")).filter(t => t.kind === "scheduled_group");
  assert.equal(group1.length, 1);
  assert.equal(group1[0].completedAt, now);
  assert.equal((await turns("chii")).filter(t => t.kind === "scheduled_direct").length, 1);
  assert.equal(await count("group"), 0); assert.equal(await count("chii"), 0);
  now += 400000; assert.equal(await count("group"), 4); assert.equal(await count("chii"), 1);
  assert.equal(calls.length, 2);
  // 同一时段重复定时 + 回屋补聊都不再重复（共用 claim）。
  await scheduled(); await arrive();
  assert.equal((await turns("group")).filter(t => t.kind.startsWith("scheduled") || t.kind.startsWith("catchup")).length, 1);
  assert.equal((await turns("group")).filter(t => t.kind === "catchup_group").length, 0);
  assert.equal(calls.length, 2);
  // 时段 2：群聊第二轮仍是 scheduled；私聊轮到 Gemini。
  now = local(day, "12:30"); await scheduled();
  assert.equal((await turns("group")).filter(t => t.kind === "scheduled_group").length, 2);
  assert.equal((await turns("gemini")).filter(t => t.kind === "scheduled_direct").length, 1);
  // 时段 3：群聊第三轮封顶；私聊轮到 Grok，再晚也不超三轮。
  now = local(day, "15:00"); await scheduled();
  now = local(day, "18:00"); await scheduled();
  now = local(day, "21:00"); await scheduled();
  assert.equal((await turns("group")).filter(t => t.kind === "scheduled_group").length, 3);
  for (const ch of ["chii", "gemini", "grok", "gpt"]) {
    assert.equal((await turns(ch)).filter(t => t.kind === "scheduled_direct").length, 1, ch + "每天最多一次");
  }
  // 免打扰：23:00 定时不发。
  now = local(day, "23:00"); const beforeQuiet = calls.length; await scheduled(); assert.equal(calls.length, beforeQuiet);
  // 次日：小叽上次 scheduled 私聊未读，定时和回屋都不再发；群聊可照常。
  now = local(next, "09:00"); await scheduled(); await arrive();
  assert.equal((await turns("chii")).filter(t => t.kind.endsWith("_direct")).length, 1, "未读不重发（跨来源）");
  assert.equal((await turns("group")).filter(t => t.kind === "scheduled_group").length, 4);
  // 读掉小叽的未读后，再下一天才能再收到她的 scheduled 私聊。
  const chiiTurns = await turns("chii");
  const gen = (await listDailyChat(ctx, { channel: "chii" })).generation;
  await markDailyChatRead(ctx, { channel: "chii", generation: gen, seqs: chiiTurns.map(t => t.seq) });
  assert.equal(await count("chii"), 0);
  now = local("2030-02-05", "09:00"); await scheduled();
  assert.equal((await turns("chii")).filter(t => t.kind === "scheduled_direct").length, 2);
  assert.equal(dbFile.query("PRAGMA foreign_key_check").all().length, 0);
  console.log("PASS: scheduled quiet hours, 3 daytime group slots, one direct per member per day, shared claims with catch-up, cross-source unread guard, real generation timestamps, scheduled kinds never labelled catch-up");
} finally { Date.now = realNow; dbFile.close(); }
