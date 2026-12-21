// Run with Bun 1.3.10 (uses the repository's existing Drizzle dependency).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { CHAT_MEMBER_IDS, CHAT_PERSONAS, conversationPrompt, parseDailyChatResponse } from "../server/src/daily-chat-core.mjs";
import { clearDailyChat, markDailyChatRead, readDailyAttachment, listDailyChat, sendDailyChat, flushDailyChat } from "../server/src/daily-chat-store.ts";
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
]) assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:invalid}),"group"));
// 身份锁（Jade 2026-12-21）：非小叽称「主人~」/自称串位修回本人，不整轮作废。
assert.equal(parseDailyChatResponse(JSON.stringify({replies:[...records.slice(0,3),
  {memberId:"gpt",content:"主人~，我是小叽。"}]}),"group")[3].content,"Jade，我是 GPT。");
assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:[records[1]]}),"chii"));
assert.throws(()=>parseDailyChatResponse("not json","group"));
assert.throws(()=>parseDailyChatResponse(JSON.stringify({replies:[{memberId:"gpt",content:"x".repeat(601)}]}),"gpt"));
// Built-in model wiring: action must call ctx.inference, never an external
// provider key/URL, and privileged layer must not own chat generation.
const actionSrc = readFileSync(new URL("../server/src/daily-chat.ts", import.meta.url), "utf8");
assert.equal((actionSrc.match(/ctx\.inference\.complete\(/g)??[]).length,1);
assert.ok(!/AIHOUSE_CHAT|fetch\(/.test(actionSrc));
// 特权层只许合成语音条音频与 Jade 语音转文字，不许拥有聊天生成本身。
assert.deepEqual([...new Set([...actionSrc.matchAll(/executePrivileged\(privileged\.(\w+)/g)].map(m=>m[1]))],["chatVoice","chatTranscribe"]);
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
// 0026 按 Jade 要求删除旧圆桌/辩论记录表，不在「旧表不变」之列。
const dumpOld = () => oldTables.filter(name=>name!=="private_projects"&&name!=="private_debates").map(name=>[name,sql.query(`SELECT * FROM "${name}"`).all()]);
const oldBefore = dumpOld();
apply(migrations.at(-2)); apply(migrations.at(-2)); // repeat 0016
apply(migrations.at(-1)); apply(migrations.at(-1)); // repeat 0017 on an empty DB
apply("0018_workbench_meetings.sql"); apply("0019_daily_chat_presence.sql"); apply("0020_scheduled_daily_chat_kinds.sql"); apply("0021_natural_daily_chat.sql");
const laterMigrations = readdirSync(new URL("../drizzle/",import.meta.url))
  .filter(f=>/^\d{4}.*\.sql$/.test(f) && f.slice(0,4) > "0021").sort();
for (const file of laterMigrations) apply(file);
const db = drizzle(sql, {schema});
const ctx = {db:()=>db};
const req = (channel,message) => ({channel,message,generation:0,requestId:crypto.randomUUID()});
let now = Date.now();
const realNow = Date.now;
Date.now = () => now;
const clock = () => now;
const random = () => .99; // four speakers for this legacy-shape regression
const list = async channel => (await listDailyChat(ctx,{channel})).turns;
const lookup = async (channel,seq) => (await list(channel)).find(t=>t.seq===seq);
const advance = ms => { now += ms; };
const gen = async ({channel,history}) => { assert.equal(channel,"group"); assert.deepEqual(history,[]); return records; };
const first = req("group","今晚聊聊");
const queued = await sendDailyChat(ctx,first);
assert.equal(queued.status,"queued");
assert.equal((await sendDailyChat(ctx,first)).seq,queued.seq);
advance(7000);
let generated = 0;
await Promise.all([flushDailyChat(ctx,"group",async input=>{generated++; return gen(input);},clock,random),
  flushDailyChat(ctx,"group",async input=>{generated++; return gen(input);},clock,random)]);
assert.equal(generated,1);
const arriving = await listDailyChat(ctx,{channel:"group",known:{generation:0,seqs:[queued.seq]}});
assert.equal(arriving.turns.length,1);
assert.ok(arriving.turns[0].replies.length < records.length);
assert.ok(arriving.turns[0].nextReplyAt > now);
advance(400000);
const done = await lookup("group",queued.seq);
assert.deepEqual(done.replies.map(({at,...r})=>r),records);
assert.deepEqual(await sendDailyChat(ctx,first),done);
const solo = {...req("gpt","悄悄说"),attachment:{name:"private.txt",data:btoa("private bytes")}};
const soloQueued=await sendDailyChat(ctx,solo); advance(7000);
assert.deepEqual(await readDailyAttachment(ctx,solo),solo.attachment);
assert.equal(soloQueued.inputs[0].attachmentName,solo.attachment.name);
assert.equal((await sendDailyChat(ctx,solo)).seq,soloQueued.seq);
assert(!JSON.stringify(await list("gpt")).includes(solo.attachment.data));
await assert.rejects(readDailyAttachment(ctx,{...solo,channel:"group"}));
await assert.rejects(readDailyAttachment(ctx,{...solo,generation:1}));
await assert.rejects(sendDailyChat(ctx,{...solo,attachment:{...solo.attachment,data:"AAAA"}}));
await flushDailyChat(ctx,"gpt",async ({channel,history,messages})=>{assert.deepEqual(messages,[solo.message]);assert.equal(channel,"gpt");assert.deepEqual(history,[]);return records.filter(x=>x.memberId===channel);},clock,random);
advance(30000);
const soloDone=await lookup("gpt",soloQueued.seq);
assert.equal(soloDone.replies[0].memberId,"gpt");
assert.equal((await list("chii")).length,0);
const bad=await sendDailyChat(ctx,req("group","再来一轮")); advance(7000);
await flushDailyChat(ctx,"group",async ({history})=>{assert.deepEqual(history[0].messages,[first.message]);return records.slice(0,3);},clock,random);
const failed=await lookup("group",bad.seq);
assert.equal(failed.status,"failed"); assert.equal(failed.retryable,true); assert.deepEqual(failed.replies,[]);
await flushDailyChat(ctx,"group",async()=>records,clock,random,{generation:0,seq:bad.seq}); advance(400000);
assert.equal((await lookup("group",bad.seq)).status,"complete");
const interrupted=await sendDailyChat(ctx,req("grok","继续聊")); advance(7000);
let release, started;
const waiting=new Promise(r=>{release=r}), begin=new Promise(r=>{started=r});
const oldFlight=flushDailyChat(ctx,"grok",async()=>{started();await waiting;return [{memberId:"grok",content:"过期结果"}];},clock,random);
await begin; advance(121000);
assert.equal((await lookup("grok",interrupted.seq)).retryable,true);
await flushDailyChat(ctx,"grok",async()=>records.filter(r=>r.memberId==="grok"),clock,random);
release(); await oldFlight; advance(30000);
assert.equal((await lookup("grok",interrupted.seq)).replies[0].content,records.find(r=>r.memberId==="grok").content);
const unavailable=await sendDailyChat(ctx,req("chii","今天怎么样")); advance(7000);
await flushDailyChat(ctx,"chii",async()=>{throw Error("provider failed");},clock,random);
assert.equal((await lookup("chii",unavailable.seq)).status,"failed");
await flushDailyChat(ctx,"chii",async()=>records.filter(r=>r.memberId==="chii"),clock,random,{generation:0,seq:unavailable.seq});
assert.equal((await lookup("chii",unavailable.seq)).status,"complete");
for(let i=0;i<31;i++){
  await sendDailyChat(ctx,req("gpt",`第${i}条`)); advance(7000);
  await flushDailyChat(ctx,"gpt",async()=>records.filter(r=>r.memberId==="gpt"),clock,random); advance(30000);
}
const page=await listDailyChat(ctx,{channel:"gpt"});
assert.equal(page.turns.length,30); assert.equal(page.hasMore,true);
const past=await listDailyChat(ctx,{channel:"gpt",before:page.turns[0].seq});
assert.equal(past.turns.length,2); assert.equal(past.hasMore,false);
const known = {generation:0,seqs:page.turns.map(t=>t.seq)};
const poll = () => listDailyChat(ctx,{channel:"gpt",known});
assert.equal((await poll()).turns.length,30,"never elide unread replies");
await markDailyChatRead(ctx,{channel:"gpt",generation:0,seqs:known.seqs});
const unchanged = await poll();
assert.deepEqual(unchanged.order,known.seqs);
assert.deepEqual(unchanged.turns,[]);
assert.equal(unchanged.hasMore,true);
assert.equal((await listDailyChat(ctx,{channel:"gpt",known,before:page.turns[0].seq})).turns.length,2);
const added=await sendDailyChat(ctx,req("gpt","新增消息"));
const delta=await poll();
assert.deepEqual(delta.order,[...known.seqs.slice(1),added.seq]);
assert.deepEqual(delta.turns,[added]);
await sendDailyChat(ctx,req("gpt","同一批的第二条"));
assert.equal((await poll()).turns[0].inputs.length,2);
console.log("30 read turns: full",JSON.stringify(page).length,"chars, delta",JSON.stringify(unchanged).length,"chars");
await clearDailyChat(ctx,{channel:"gpt",generation:0});
const reset = await poll();
assert.equal(reset.generation,1);
assert.deepEqual(reset.turns,[]);
assert.equal(reset.order,undefined);
await assert.rejects(readDailyAttachment(ctx,solo));
assert.equal(sql.query("SELECT count(*) AS n FROM daily_chat_inputs WHERE attachment_data IS NOT NULL").get().n,0);
Date.now=realNow;
assert.deepEqual(dumpOld(),oldBefore);
const members = sql.query("SELECT json_extract(value, '$.memberId') AS member FROM daily_chat_turns, json_each(replies_json) WHERE conversation_id='group' ORDER BY seq, key").all().map(r=>r.member);
assert.deepEqual(members,[...CHAT_MEMBER_IDS,...CHAT_MEMBER_IDS]); // stable order and attribution
assert.throws(()=>sql.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,attempt_id,created_at,updated_at) VALUES ('x','missing','hey','generating','a',1,1)").run());
assert.throws(()=>sql.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at) VALUES ('bad','group','hey','complete','a',?,1,1,1)").run(JSON.stringify(Array(4).fill(records[0]))));
console.log("PASS: all migrations 0001–0025 on fresh SQLite, 0016/0017 repeat, real Drizzle CRUD, group/single separation, retry, concurrency, member query and old tables unchanged");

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
upgrade.exec(readFileSync(new URL("../drizzle/0020_scheduled_daily_chat_kinds.sql",import.meta.url),"utf8"));
upgrade.query("INSERT INTO daily_chat_turns(request_id,conversation_id,message,status,kind,attempt_id,replies_json,created_at,updated_at,completed_at,unread_count) VALUES ('scheduled-old','group','','complete','scheduled_group','old',?,3,3,3,4)").run(JSON.stringify(records));
upgrade.exec(readFileSync(new URL("../drizzle/0021_natural_daily_chat.sql",import.meta.url),"utf8"));
for(const file of laterMigrations) upgrade.exec(readFileSync(new URL("../drizzle/"+file,import.meta.url),"utf8"));
const upgradeCtx={db:()=>drizzle(upgrade,{schema})};
assert.equal((await listDailyChat(upgradeCtx,{channel:"group"})).turns[1].kind,"scheduled_group");
assert.equal((await listDailyChat(upgradeCtx,{channel:"group"})).turns[1].replies.length,4);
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
// 2026-12-21 Workbench 拆分后登记表单在 workbench/ProjectForm.tsx。
const workbench = readFileSync(new URL("../client/src/workbench/ProjectForm.tsx",import.meta.url),"utf8");
const register = workbench.slice(workbench.indexOf("function ProjectRegisterForm"));
assert.equal((register.match(/api\.registerWorkbenchProject\(/g)??[]).length,1);
assert.ok(register.includes("if (!draftReady || busy) return;"));
assert.ok(register.includes("api.draftWorkbenchProject"));
const frontend=readFileSync(new URL("../client/src/DailyChat.tsx",import.meta.url),"utf8");
assert.equal((frontend.match(/api\.sendDailyChat\(/g)??[]).length,1);
assert.ok(frontend.includes("t.replies.forEach"));
assert.ok(frontend.includes("api.flushDailyChat"));
assert.ok(frontend.includes("window.setTimeout"));
console.log("PASS: draft construction and confirmation guard; server-due rendering has no additional send call (source checks)");
sql.close();
