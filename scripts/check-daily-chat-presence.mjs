// Real SQLite + Drizzle. Inference is a deterministic test callback; no platform deployment.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { chatWindow, membersFor, conversationPrompt, validateReplies } from "../server/src/daily-chat-core.mjs";
import { catchUpDailyChat, clearDailyChat, dailyChatUnread, listDailyChat, markDailyChatRead, sendDailyChat, flushDailyChat } from "../server/src/daily-chat-store.ts";
import * as schema from "../server/src/schema.ts";

const dbFile = new Database(":memory:");
dbFile.exec("PRAGMA foreign_keys=ON");
for (const file of readdirSync(new URL("../drizzle/", import.meta.url)).filter(f => /^\d{4}.*\.sql$/.test(f)).sort()) {
  dbFile.exec(readFileSync(new URL("../drizzle/" + file, import.meta.url), "utf8"));
}
const db = drizzle(dbFile, { schema });
const ctx = { db: () => db };
const local = (day, hm) => Date.parse(day + "T" + hm + ":00+08:00");
const day = "2030-01-02", next = "2030-01-03";
let now = local(day, "06:59");
const realNow = Date.now;
Date.now = () => now;
const clock = () => now;
const turns = async channel => (await listDailyChat(ctx, { channel })).turns;
const count = async channel => (await dailyChatUnread(ctx)).counts.find(c => c.channel === channel).count;
const response = channel => membersFor(channel).map(memberId => ({ memberId, content: memberId === "chii" ? "主人~，你好。" : "今天的茶很香。" }));
let calls = [];
const generate = async ({channel, history, autonomous}) => {
  assert.equal(autonomous, true);
  assert.ok(history.every(t => t.messages.every(m => !m.includes("真实回执"))));
  calls.push(channel);
  return response(channel);
};
const arrive = async () => catchUpDailyChat(ctx, generate, clock,"catchup",()=>.99);

try {
  assert.equal(chatWindow(local(day,"06:59")),null);
  assert.equal(chatWindow(local(day,"23:00")),null);
  assert.equal(chatWindow(local(day,"07:00")).groupSlot,0);
  assert.equal(chatWindow(local(day,"22:59")).groupSlot,2);
  assert.equal(chatWindow(local(next,"07:00")).day,next);
  assert.match(conversationPrompt("group",true),/Jade 此刻没有发言/);
  assert.doesNotThrow(()=>validateReplies(response("group").map(r => ({...r,content:"住户闲聊。"})),"group",{autonomous:true}));
  assert.throws(()=>validateReplies([{memberId:"gpt",content:"x".repeat(121)}],"gpt",{autonomous:true}));
  await arrive(); assert.equal(calls.length,0);
  now = local(day,"09:00");
  // Two real receipts; a failed receipt, empty receipt and idle status are not proof.
  const task = (id, state, result) => ({
    id, memberId: "gpt-astra", task: id, state, result, risk:"", brief:"",
    createdAt:now-5000, updatedAt:now-1000, revision:1,
  });
  await db.insert(schema.dispatchTasks).values([
    task("actual-done","done","真实文件结果"), task("failed","failed","失败"), task("empty","done",""),
  ]);
  await db.insert(schema.workbenchCards).values({
    id:"real-card",actor:"chii",title:"真实提交",summary:"已报卡",commitSha:"abc1234",createdAt:new Date(now-1000),
  });
  await Promise.all([arrive(), arrive(), arrive()]);
  const group = await turns("group");
  assert.equal(group.filter(t=>t.kind==="catchup_group").length,1);
  assert.equal(group.filter(t=>t.kind==="work_record").length,2);
  assert.ok(group.some(t=>t.message.includes("GPT 完成了「actual-done」")));
  assert.ok(group.some(t=>t.message.includes("提交了「真实提交」")));
  assert.equal((await turns("chii")).filter(t=>t.kind==="catchup_direct").length,1);
  assert.equal(await count("group"),2); assert.equal(await count("chii"),0);
  now += 400000; assert.equal(await count("group"),6); assert.equal(await count("chii"),1);
  assert.equal(calls.length,2);
  assert.ok(group.every(t=>t.kind==="work_record" || t.message===""));
  const groupGeneration=(await listDailyChat(ctx,{channel:"group"})).generation;
  await markDailyChatRead(ctx,{channel:"group",generation:groupGeneration,seqs:group.map(t=>t.seq)});
  assert.equal(await count("group"),0); assert.equal(await count("chii"),1);
  now=local(day,"11:01"); await arrive(); // direct slot 2; group still slot 1.
  now=local(day,"12:01"); await arrive(); // group slot 2, not a repeat direct.
  now=local(day,"15:00"); await arrive();
  now=local(day,"17:01"); await arrive();
  now=local(day,"19:10"); await arrive();
  now=local(day,"22:00"); await arrive();
  assert.equal((await turns("group")).filter(t=>t.kind==="catchup_group").length,3);
  for(const channel of ["chii","gemini","grok","gpt"]) assert.equal((await turns(channel)).filter(t=>t.kind==="catchup_direct").length,1);
  const claims=dbFile.query("SELECT * FROM daily_chat_frequency").all();
  assert.equal(claims.length,7);
  now=local(day,"23:00"); const beforeQuiet=calls.length; await arrive(); assert.equal(calls.length,beforeQuiet);
  now=local(next,"09:00"); await arrive();
  const groupNext=(await turns("group")).filter(t=>t.kind==="catchup_group");
  assert.equal(groupNext.length,4);
  assert.equal((await turns("chii")).filter(t=>t.kind==="catchup_direct").length,1,"unread prevents next-day nagging");
  // Jade may still initiate and receive a reply during quiet hours.
  now=local(next,"23:30");
  const solo=await sendDailyChat(ctx,{channel:"chii",generation:0,requestId:crypto.randomUUID(),message:"Jade 主动聊"});
  assert.equal(solo.status,"queued"); now+=7000;
  await flushDailyChat(ctx,"chii",async()=>response("chii"),clock,()=>.99); now+=30000;
  const cleared=await clearDailyChat(ctx,{channel:"group",generation:0});
  assert.equal(cleared.generation,1); assert.equal((await turns("group")).length,0); assert.equal(await count("group"),0);
  assert.equal(await count("chii"),2);
  assert.equal(dbFile.query("SELECT count(*) AS n FROM daily_chat_turns WHERE conversation_id='group'").get().n,0);
  assert.equal(dbFile.query("SELECT count(*) AS n FROM daily_chat_frequency").get().n,claims.length+1);
  await assert.rejects(sendDailyChat(ctx,{channel:"group",generation:0,requestId:crypto.randomUUID(),message:"陈旧发送"},async()=>response("group")),/已清空/);
  // In-flight manual reply cannot reappear after a true reset.
  let release, started;
  const blocked=new Promise(r=>{release=r}), begin=new Promise(r=>{started=r});
  await sendDailyChat(ctx,{channel:"gpt",generation:0,requestId:crypto.randomUUID(),message:"清空前"}); now+=7000;
  const stale=flushDailyChat(ctx,"gpt",async()=>{started();await blocked;return response("gpt");},clock,()=>.99);
  await begin; await clearDailyChat(ctx,{channel:"gpt",generation:0}); release();
  await stale;
  assert.equal((await turns("gpt")).length,0); assert.equal(await count("gpt"),0);
  // Old work notes never replay after clear; a genuinely new receipt can.
  now=local("2030-01-04","09:00");
  await db.insert(schema.dispatchTasks).values(task("new-done","done","新结果"));
  await arrive();
  assert.deepEqual((await turns("group")).filter(t=>t.kind==="work_record").map(t=>t.message),["GPT 完成了「new-done」，已有真实回执。"]);
  // Automatic inference that crosses quiet hours is discarded, not sent late.
  now=local("2030-01-05","22:59");
  await catchUpDailyChat(ctx, async ({channel}) => { now=local("2030-01-05","23:00"); return response(channel); },clock,"catchup",()=>.99);
  assert.equal((await turns("group")).filter(t=>t.kind==="catchup_group").length,1);
  assert.equal(dbFile.query("SELECT count(*) AS n FROM daily_chat_turns WHERE status='generating'").get().n,0);
  // A simulated round already running when Jade clears must never be restored.
  now=local("2030-01-06","09:00");
  let releaseAuto, startedAuto;
  const waitAuto=new Promise(r=>{releaseAuto=r}), beginAuto=new Promise(r=>{startedAuto=r});
  const flight=catchUpDailyChat(ctx,async ({channel})=>{
    if(channel==="group"){startedAuto();await waitAuto;}
    return response(channel);
  },clock,"catchup",()=>.99);
  await beginAuto;
  await clearDailyChat(ctx,{channel:"group",generation:1}); releaseAuto(); await flight;
  assert.equal((await turns("group")).length,0);
  assert.equal(await count("group"),0);
  // A manual chat takes precedence over an unfinished automatic chat.
  now=local("2030-01-06","14:00");
  let releaseJoin, startedJoin;
  const waitJoin=new Promise(r=>{releaseJoin=r}), beginJoin=new Promise(r=>{startedJoin=r});
  const joining=catchUpDailyChat(ctx,async ({channel})=>{
    if(channel==="group"){startedJoin();await waitJoin;}
    return response(channel);
  },clock,"catchup",()=>.99);
  await beginJoin;
  const jade=await sendDailyChat(ctx,{channel:"group",generation:2,requestId:crypto.randomUUID(),message:"我也来聊"});
  releaseJoin(); await joining; now+=7000;
  await flushDailyChat(ctx,"group",async()=>response("group"),clock,()=>.99);
  assert.equal(jade.status,"queued");
  assert.deepEqual((await turns("group")).map(t=>t.kind),["jade"]);
  // The two-hour spacing guard also prevents a burst at a window boundary.
  now=local("2030-01-06","17:00"); await arrive();
  const claimCount=dbFile.query("SELECT count(*) AS n FROM daily_chat_frequency WHERE channel='group'").get().n;
  now=local("2030-01-06","17:01"); await arrive();
  assert.equal(dbFile.query("SELECT count(*) AS n FROM daily_chat_frequency WHERE channel='group'").get().n,claimCount);
  assert.equal(dbFile.query("PRAGMA foreign_key_check").all().length,0);
  console.log("PASS: Shanghai boundaries, real receipt-only group notes, concurrent arrival caps, unread persistence/read isolation, no repeat proactive contact, true deletion, stale request rejection, late manual/automatic response exclusion, Jade joins during catch-up, no replay after clear, quiet-hour crossing");
} finally { Date.now = realNow; dbFile.close(); }
