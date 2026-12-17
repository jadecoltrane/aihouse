// Run with Bun 1.3.10 (uses the repository's existing Drizzle dependency).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { CHAT_MEMBER_IDS, CHAT_PERSONAS, conversationPrompt, parseDailyChatResponse } from "../server/src/daily-chat-core.mjs";
import { listDailyChat, sendDailyChat } from "../server/src/daily-chat-store.ts";
import { buildProjectDraft } from "../server/src/project-draft.ts";
import * as schema from "../server/src/schema.ts";

assert.deepEqual(CHAT_MEMBER_IDS,["chii","gemini","grok","gpt"]);
const records = CHAT_MEMBER_IDS.map(memberId => ({ memberId, content: memberId === "chii" ? "主人~，今天还好吗？" : `${CHAT_PERSONAS[memberId].name} 的话。` }));
assert.equal(new Set(Object.values(CHAT_PERSONAS).map(p=>p.voice)).size, 4);
for (const id of CHAT_MEMBER_IDS) {
  const prompt = conversationPrompt(id);
  for (const other of CHAT_MEMBER_IDS.filter(x => x !== id)) assert.ok(!prompt.includes(`${other}（`));
}
for (const invalid of [
  records.slice(0,3),
  [...records.slice(0,3), records[0]],
  [...records.slice(0,3), {memberId:"claude",content:"hello"}],
  [...records.slice(0,3), {memberId:"gpt-astra",content:"旧身份"}],
  [...records.slice(0,3), {memberId:"gpt",content:" "}],
  [...records.slice(0,3), {memberId:"gpt",content:"主人~"}],
]) assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:invalid}),"group"));
assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:[records[1]]}),"chii"));
assert.throws(()=>parseDailyChatResponse("not json","group"));
assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:[{memberId:"gpt",content:"x".repeat(601)}]}),"gpt"));
// Built-in model wiring: action must call ctx.inference, never an external
// provider key/URL, and privileged layer must not own chat generation.
const actionSrc = readFileSync(new URL("../server/src/daily-chat.ts", import.meta.url), "utf8");
assert.equal((actionSrc.match(/ctx\.inference\.complete\(/g)??[]).length,1);
assert.ok(!/AIHOUSE_CHAT|executePrivileged|fetch\(/.test(actionSrc));
const coreSrc = readFileSync(new URL("../server/src/daily-chat-core.mjs", import.meta.url), "utf8");
assert.ok(!/AIHOUSE_CHAT|fetch\(|api[_-]?key/i.test(coreSrc));
console.log("PASS: 4 distinct personas, isolated single prompts, built-in inference wiring, strict validation");

const sql = new Database(":memory:");
sql.exec("PRAGMA foreign_keys=ON");
const migrations = readdirSync(new URL("../drizzle/", import.meta.url)).filter(f=>/^\d{4}.*\.sql$/.test(f) && f.slice(0,4) <= "0017").sort();
assert.equal(migrations.at(-2), "0016_daily_chat.sql");
assert.equal(migrations.at(-1), "0017_unify_daily_chat_gpt.sql");
const apply = file => sql.exec(readFileSync(new URL("../drizzle/"+file, import.meta.url),"utf8"));
for (const file of migrations.slice(0,-2)) apply(file);
const oldTables = sql.query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);
const dumpOld = () => oldTables.map(name=>[name,sql.query(`SELECT * FROM "${name}"`).all()]);
const oldBefore = dumpOld();
apply(migrations.at(-2)); apply(migrations.at(-2)); // repeat 0016
apply(migrations.at(-1)); apply(migrations.at(-1)); // repeat 0017 on an empty DB
apply("0018_workbench_meetings.sql"); apply("0019_daily_chat_presence.sql");
const db = drizzle(sql, {schema});
const ctx = {db:()=>db};
const req = (channel,message) => ({channel,message,generation:0,requestId:crypto.randomUUID()});
let generated = 0;
const g = async ({channel,history}) => { generated++; assert.equal(channel,"group"); assert.deepEqual(history,[]); return records; };
const first = req("group","今晚聊聊");
const done = await sendDailyChat(ctx,first,g);
assert.equal(done.status,"complete");
assert.deepEqual(done.replies,records);
assert.equal(generated,1);
assert.deepEqual(await sendDailyChat(ctx,first,g),done);
assert.equal(generated,1); // lost HTTP response / repeated send
const solo = req("gpt","悄悄说");
const soloDone = await sendDailyChat(ctx,solo,async ({channel,history})=>{
  assert.equal(channel,"gpt"); assert.deepEqual(history,[]);
  return records.filter(x=>x.memberId===channel);
});
assert.equal(soloDone.replies.length,1);
assert.equal(soloDone.replies[0].memberId,"gpt");
assert.deepEqual((await listDailyChat(ctx,{channel:"group"})).turns,[done]);
assert.equal((await listDailyChat(ctx,{channel:"chii"})).turns.length,0);
const bad = req("group","再来一轮");
const failed = await sendDailyChat(ctx,bad,async ({history})=>{
  assert.equal(history.length,1); assert.equal(history[0].message,first.message);
  return records.slice(0,3);
});
assert.equal(failed.status,"failed");
assert.deepEqual(failed.replies,[]);
assert.equal(failed.retryable,true);
assert.equal(sql.query("SELECT replies_json FROM daily_chat_turns WHERE request_id=?").get(bad.requestId).replies_json,"[]");
const retried = await sendDailyChat(ctx,bad,async ()=>records);
assert.equal(retried.status,"complete");
assert.equal(retried.seq,failed.seq);
let release, started;
const waiting = new Promise(resolve=>{release=resolve;});
const begin = new Promise(resolve=>{started=resolve;});
const concurrent = req("gemini","等一下");
const generation = sendDailyChat(ctx,concurrent,async()=>{started(); await waiting; return records.filter(r=>r.memberId==="gemini");});
await begin;
let duplicated=0;
const duplicate = await sendDailyChat(ctx,concurrent,async()=>{duplicated++; return [];});
assert.equal(duplicate.status,"generating");
assert.equal(duplicated,0);
await assert.rejects(sendDailyChat(ctx,req("gemini","又发消息"),async()=>{throw Error("should not call");}),/还有一轮/);
release();
assert.equal((await generation).status,"complete");
const interrupted = req("grok","继续聊");
let oldRelease, oldStarted;
const oldWait = new Promise(resolve=>{oldRelease=resolve;});
const oldBegin = new Promise(resolve=>{oldStarted=resolve;});
const grok = records.filter(r=>r.memberId==="grok");
const oldGeneration = sendDailyChat(ctx,interrupted,async()=>{oldStarted();await oldWait;return [{memberId:"grok",content:"过期结果"}];});
await oldBegin;
sql.query("UPDATE daily_chat_turns SET created_at=?,updated_at=? WHERE request_id=?").run(Date.now()-121000,Date.now()-121000,interrupted.requestId);
assert.equal((await listDailyChat(ctx,{channel:"grok"})).turns[0].retryable,true);
const renewed = await sendDailyChat(ctx,interrupted,async()=>grok);
oldRelease();
assert.deepEqual((await oldGeneration).replies,renewed.replies);
assert.deepEqual(renewed.replies,grok);
const unavailable = req("chii","今天怎么样");
assert.equal((await sendDailyChat(ctx,unavailable,async()=>{throw Error("provider failed");})).status,"failed");
assert.equal((await sendDailyChat(ctx,unavailable,async()=>records.filter(r=>r.memberId==="chii"))).status,"complete");
for(let i=0;i<31;i++) await sendDailyChat(ctx,req("gpt",`第${i}条`),async()=>records.filter(r=>r.memberId==="gpt"));
const page = await listDailyChat(ctx,{channel:"gpt"});
assert.equal(page.turns.length,30); assert.equal(page.hasMore,true);
const past = await listDailyChat(ctx,{channel:"gpt",before:page.turns[0].seq});
assert.equal(past.turns.length,2); assert.equal(past.hasMore,false);
assert.deepEqual(dumpOld(),oldBefore);
const members = sql.query("SELECT json_extract(value, '$.memberId') AS member FROM daily_chat_turns, json_each(replies_json) WHERE conversation_id='group' ORDER BY seq, key").all().map(r=>r.member);
assert.deepEqual(members,[...CHAT_MEMBER_IDS,...CHAT_MEMBER_IDS]); // stable order and attribution
assert.throws(()=>sql.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,attempt_id,created_at,updated_at) VALUES ('x','missing','hey','generating','a',1,1)").run());
assert.throws(()=>sql.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at) VALUES ('bad','group','hey','complete','a',?,1,1,1)").run(JSON.stringify(Array(4).fill(records[0]))));
console.log("PASS: all migrations 0001–0019 on fresh SQLite, 0016/0017 repeat, real Drizzle CRUD, group/single separation, retry, concurrency, member query and old tables unchanged");

const upgrade = new Database(":memory:");
upgrade.exec("PRAGMA foreign_keys=ON");
for (const file of migrations.slice(0,-1)) upgrade.exec(readFileSync(new URL("../drizzle/"+file,import.meta.url),"utf8"));
for (const id of ["group","gpt-chat","gpt-astra"]) upgrade.query("INSERT INTO daily_chat_conversations VALUES (?,?)").run(id,1);
const legacyReply = [
  {memberId:"gpt-chat",content:"甲".repeat(600)},
  {memberId:"chii",content:"主人~，你好"},
  {memberId:"gemini",content:"热情"},
  {memberId:"gpt-astra",content:"乙".repeat(600)},
  {memberId:"grok",content:"傲娇"},
];
const insertLegacy = (id, channel, replies, status="complete") =>
  upgrade.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(id,channel,id,status,"legacy",JSON.stringify(replies),1,2,status==="complete"?2:null);
insertLegacy("old-group","group",legacyReply);
insertLegacy("old-chat","gpt-chat",[{memberId:"gpt-chat",content:"网页留下的话"}]);
insertLegacy("old-astra","gpt-astra",[{memberId:"gpt-astra",content:"命令行留下的话"}]);
insertLegacy("old-chat-pending","gpt-chat",[],"generating");
insertLegacy("old-astra-pending","gpt-astra",[],"generating");
const migrate17 = () => upgrade.exec(readFileSync(new URL("../drizzle/"+migrations.at(-1),import.meta.url),"utf8"));
migrate17();
const beforeRepeat=upgrade.query("SELECT * FROM daily_chat_turns ORDER BY seq").all();
migrate17();
assert.deepEqual(upgrade.query("SELECT * FROM daily_chat_turns ORDER BY seq").all(),beforeRepeat);
upgrade.exec(readFileSync(new URL("../drizzle/0019_daily_chat_presence.sql",import.meta.url),"utf8"));
const upgraded=upgrade.query("SELECT seq,request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at FROM daily_chat_turns ORDER BY seq").all();
assert.deepEqual(upgraded,beforeRepeat);
const upgradeCtx={db:()=>drizzle(upgrade,{schema})};
const oldGroup=(await listDailyChat(upgradeCtx,{channel:"group"})).turns[0];
assert.deepEqual(oldGroup.replies.map(r=>r.memberId),["gpt","chii","gemini","grok"]);
assert.equal(oldGroup.replies[0].content,"甲".repeat(600)+"\n\n"+"乙".repeat(600));
const oldGpt=(await listDailyChat(upgradeCtx,{channel:"gpt"})).turns;
assert.deepEqual(oldGpt.map(t=>t.requestId),["old-chat","old-astra","old-chat-pending","old-astra-pending"]);
assert.equal(oldGpt[0].replies[0].memberId,"gpt"); assert.equal(oldGpt[1].replies[0].memberId,"gpt");
assert.ok(oldGpt.slice(2).every(t=>t.retryable&&t.status==="failed"));
assert.equal(upgrade.query("PRAGMA foreign_key_check").all().length,0);
upgrade.close();
console.log("PASS: 0017 preserves both legacy GPT histories, joins historical group replies without losing text, safely retries interrupted GPT rounds; repeat and FK check");

const draft = buildProjectDraft("我想做一个记录灵感的小网页");
assert.ok(draft.name.includes("记录灵感"));
assert.equal(draft.summary,"我想做一个记录灵感的小网页");
assert.equal(draft.steps.length,3);
assert.throws(()=>buildProjectDraft("   "));
const workbench = readFileSync(new URL("../client/src/Workbench.tsx",import.meta.url),"utf8");
const register = workbench.slice(workbench.indexOf("function ProjectRegisterForm"),workbench.indexOf("/** 当前选中项目"));
assert.equal((register.match(/api\.registerWorkbenchProject\(/g)??[]).length,1);
assert.ok(register.includes("if (!draftReady || busy) return;"));
assert.ok(register.includes("api.draftWorkbenchProject"));
const frontend=readFileSync(new URL("../client/src/DailyChat.tsx",import.meta.url),"utf8");
assert.equal((frontend.match(/api\.sendDailyChat\(/g)??[]).length,1);
assert.ok(frontend.includes("t.replies.slice(0, count)"));
assert.ok(frontend.includes("window.setTimeout"));
console.log("PASS: draft construction and confirmation guard; staggered rendering has no additional send call (source checks)");
sql.close();
