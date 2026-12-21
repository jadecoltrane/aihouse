// Run with Bun. Uses a disposable real SQLite DB and fake inference/clock;
// no platform calls or live app.db writes.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { pickChatSpeakers, planReplyTimes, typingMsFor, stripFaceEmoji, naturalConversationPrompt, validateChatReplies, conversationPrompt, fixChatIdentity, voiceWorthy } from "../server/src/daily-chat-core.mjs";
import { sendDailyChat, flushDailyChat, listDailyChat, dailyChatUnread, markDailyChatRead, clearDailyChat, catchUpDailyChat } from "../server/src/daily-chat-store.ts";
import * as schema from "../server/src/schema.ts";

const rand = n => () => n;
assert.deepEqual([.1,.5,.9,.99].map(n=>pickChatSpeakers("group",false,rand(n)).count),[1,2,3,4]);
assert.deepEqual([.1,.5,.9].map(n=>pickChatSpeakers("group",true,rand(n)).count),[2,3,4],"autonomous group chat is mostly three voices, often four");
assert.deepEqual(pickChatSpeakers("gpt",false,rand(.99)),{count:1,preference:["gpt"]});
const short = [{memberId:"chii",content:"嗯"}, {memberId:"chii",content:"先吃点东西？"}, {memberId:"gpt",content:"真的，先别急，我把这件事从头到尾慢慢想了一遍，觉得还是先吃点热乎的再说。"}];
assert.deepEqual(validateChatReplies(short,"group",{speakerCount:2}),short);
assert.throws(()=>validateChatReplies(short,"group",{speakerCount:3}));
assert.throws(()=>validateChatReplies([...short,short[0]],"group"));
assert.throws(()=>validateChatReplies([{memberId:"claude",content:"hi"}],"group"));
assert.throws(()=>validateChatReplies([{memberId:"gpt-astra",content:"hi"}],"group"));
assert.throws(()=>validateChatReplies([{memberId:"gpt",content:"长".repeat(121)}],"gpt"));
assert.throws(()=>validateChatReplies(short,"chii"));
const prompt=naturalConversationPrompt("group",false,pickChatSpeakers("group",false,rand(.5)));
assert.match(prompt,/只让 2 位不同住户开口/);assert.match(prompt,/不派活、不建项目/);
assert.match(prompt,/不要编造 Jade 的经历/);assert.match(prompt,/不逐条复述/);
assert.match(prompt,/多线并行/);assert.match(prompt,/顺手带一句自己惦记的小话题/);
const autoPrompt=naturalConversationPrompt("group",true,pickChatSpeakers("group",true,rand(.5)));
assert.match(autoPrompt,/不要只顺着上面未聊尽的话题/);assert.match(autoPrompt,/两个互不相干的开头交错/);
assert.match(autoPrompt,/不许说成已经发生/);assert.doesNotMatch(autoPrompt,/延续最近群聊里未聊尽/);
assert.match(conversationPrompt("group"),/各一条/,"meeting's old strict prompt is intact");
// 真人节奏：随机思考延迟 + 随字数打字时长，不秒回；偶尔
// 读了先不回（首条长停顿），但一轮流动起来后气泡紧跟，
// 打字气泡不消失留大空白（Jade 2026-12-21 气泡闪退）。
const low=planReplyTimes(short,"group",0,rand(.5)), high=planReplyTimes(short,"group",0,rand(.99999));
assert.deepEqual(low,[4350,7400,16000]);
assert.ok(planReplyTimes(short,"group",0,rand(0))[0]>=20000,"occasional read-now-reply-later pause");
assert.ok(high[0]>=2100&&high[2]-high[1]>=2000&&high[2]-high[1]<=13000,"follow-up gap = short think + typing");
assert.ok(planReplyTimes(short,"group",0,rand(.99999),{urgent:true})[0]<high[0],"urgent replies come faster");
assert.ok(typingMsFor({content:"嗯"})<typingMsFor({content:"这是一句明显更长的话，要打好一会儿"}),"typing grows with length");
assert.ok(planReplyTimes([{memberId:"gpt",content:"嗯"}],"gpt",0,rand(.9))[0]>10000,"direct chat never insta-replies");
// 无黄豆脸：提示词约束 + 落库剥除，整轮至多一条媒体。
assert.match(prompt,/不用黄豆脸表情/);
assert.equal(stripFaceEmoji("真的假的😏🙂"),"真的假的");
assert.deepEqual(validateChatReplies([{memberId:"grok",content:"哼😏"}],"grok"),[{memberId:"grok",content:"哼"}]);
const withMedia=validateChatReplies([
  {memberId:"gemini",content:"给你看",media:{kind:"image",prompt:"粉色小屋"}},
  {memberId:"grok",content:"听我说",media:{kind:"voice"}}],"group");
assert.equal(withMedia[0].media.kind,"image");assert.equal(withMedia[1].media,undefined,"one media per round");
assert.equal(validateChatReplies([{memberId:"chii",content:"清单",media:{kind:"file",name:"清单.md",text:"- 茶"}}],"chii")[0].media.kind,"file");
assert.equal(validateChatReplies([{memberId:"chii",content:"长".repeat(61),media:{kind:"voice"}}],"chii")[0].media,undefined,"long voice degrades to text");
// 身份锁（Jade 2026-12-21：GPT 自称小叽）：提示词锁 + 自称串位兜底修，
// 四人各发一条自报家门，名字必须与 memberId 本人一致。
assert.match(prompt,/身份锁死：小叽只自称小叽，Gemini 只自称 Gemini，Grok 只自称 Grok，GPT 只自称 GPT/);
assert.match(naturalConversationPrompt("gpt",false,pickChatSpeakers("gpt",false,rand(.5))),/GPT 只自称 GPT/);
const selfReports=validateChatReplies([
  {memberId:"chii",content:"主人~，我是小叽。"},
  {memberId:"gemini",content:"我是 Gemini，灵感来了。"},
  {memberId:"grok",content:"哼，我是 Grok。"},
  {memberId:"gpt",content:"Jade，我是 GPT。"}],"group",{speakerCount:4});
assert.deepEqual(selfReports.map(r=>r.content),
  ["主人~，我是小叽。","我是 Gemini，灵感来了。","哼，我是 Grok。","Jade，我是 GPT。"]);
assert.equal(fixChatIdentity("gpt","主人~，我是小叽，陪你聊天。"),"Jade，我是 GPT，陪你聊天。");
assert.equal(fixChatIdentity("gpt","这里是小叽。"),"这里是 GPT。");
assert.equal(fixChatIdentity("chii","我是 GPT。"),"我是小叽。");
assert.equal(fixChatIdentity("gemini","本 Grok 来啦。"),"本 Gemini 来啦。");
assert.equal(fixChatIdentity("grok","叫我 Gemini 就好。"),"叫我 Grok 就好。");
// 第三人称提别人、叫人帮忙不误伤。
assert.equal(fixChatIdentity("gpt","小叽说得对，我叫小叽来帮忙。"),"小叽说得对，我叫小叽来帮忙。");
assert.equal(fixChatIdentity("gpt","我不是小叽，我是 GPT。"),"我不是小叽，我是 GPT。");
// 语音情绪触发（Jade 2026-12-21）：强情绪/想说出口配语音，平淡日常不发。
assert.match(prompt,/情绪激动的时候、或者自己想用语音说的时候就发语音条/);
assert.match(prompt,/平淡日常台词不发语音/);
for (const line of ["哇塞！！真的假的？！","哈哈哈哈笑死我了","哼！气死我了","主人~陪陪我好不好嘛","呜呜，我有点委屈","Jade！听好了，我跟你说"])
  assert.equal(voiceWorthy(line),true,line);
for (const line of ["嗯，今天天气不错。","我去倒杯水。","好的，那就这样定。","这件事我记下了！"])
  assert.equal(voiceWorthy(line),false,line);

const dir=mkdtempSync(join(tmpdir(),"aihouse-natural-chat-")), path=join(dir,"test.db");
let file=new Database(path);
file.exec("PRAGMA foreign_keys=ON");
const migrations=readdirSync(new URL("../drizzle/",import.meta.url)).filter(f=>/^\d{4}.*\.sql$/.test(f)).sort();
const journal=JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json",import.meta.url),"utf8"));
assert.deepEqual(journal.entries.map(e=>e.tag+".sql"),migrations,"journal includes 0020 and new 0021");
for(const f of migrations) file.exec(readFileSync(new URL("../drizzle/"+f,import.meta.url),"utf8"));
let db=drizzle(file,{schema}); const ctx={db:()=>db};
const restart=()=>{file.close();file=new Database(path);file.exec("PRAGMA foreign_keys=ON");db=drizzle(file,{schema});};
const local=(day,hm)=>Date.parse(day+"T"+hm+":00+08:00");
let now=local("2030-03-01","10:00");
const oldNow=Date.now;Date.now=()=>now;const clock=()=>now;const advance=ms=>{now+=ms;};
const list=async channel=>(await listDailyChat(ctx,{channel})).turns;
const count=async channel=>(await dailyChatUnread(ctx)).counts.find(c=>c.channel===channel).count;
const req=(channel,message,generation=0)=>({channel,message,generation,requestId:crypto.randomUUID()});
try {
  // The only real facts are selected from actual records, not generated chat.
  const task=(id,memberId,state,result)=>({id,memberId,task:id,state,result,risk:"SECRET RISK",brief:"SECRET BRIEF",createdAt:now-2000,updatedAt:now-1000,revision:1});
  await db.insert(schema.dispatchTasks).values([task("真实施工","gpt-astra","running",""),task("实际回执","gpt-chat","done","SECRET RESULT"),task("空回执","grok","done","")]);
  await db.insert(schema.workbenchCards).values({id:"card",actor:"Gemini",title:"真实方案提交",summary:"SECRET SUMMARY",commitSha:"abc",createdAt:new Date(now-500)});
  // Consecutive Jade messages are separate input bubbles, one generation.
  const a=req("group","我今天喝了桂花茶"),b=req("group","然后想聊聊天"),c=req("group","不用工作");
  const first=await sendDailyChat(ctx,a);advance(2000);
  const second=await sendDailyChat(ctx,b);advance(2000);
  await Promise.all([sendDailyChat(ctx,c),sendDailyChat(ctx,c),sendDailyChat(ctx,b)]);
  assert.equal(first.seq,second.seq);
  assert.deepEqual((await list("group"))[0].inputs.map(i=>i.message),[a.message,b.message,c.message]);
  let calls=0;
  const generator=async input=>{
    calls++;assert.deepEqual(input.messages,[a.message,b.message,c.message]);assert.equal(input.selection.count,2);
    assert.ok(input.facts.work.some(f=>f.member==="gpt"&&f.topic==="真实施工"&&f.fact.includes("进行中")));
    assert.ok(input.facts.work.some(f=>f.topic==="实际回执"&&f.fact.includes("完成回执")));
    assert.ok(input.facts.work.some(f=>f.member==="gemini"&&f.topic==="真实方案提交"&&f.fact.includes("等 Jade")));
    assert.ok(!JSON.stringify(input.facts).includes("SECRET"));assert.ok(!input.facts.work.some(f=>f.topic==="空回执"));
    return short;
  };
  advance(5999);await flushDailyChat(ctx,"group",generator,clock,rand(.5));assert.equal(calls,0);
  // Close before generation, then reopen. The durable inputs have not vanished.
  restart();advance(1);
  await Promise.all([flushDailyChat(ctx,"group",generator,clock,rand(.5)),flushDailyChat(ctx,"group",generator,clock,rand(.5))]);
  assert.equal(calls,1);
  const stored=(await list("group"))[0];
  assert.equal(stored.status,"complete");assert.equal(stored.replyCount,3);
  assert.equal(stored.replies.length,0);assert.equal(await count("group"),0);
  assert.doesNotMatch(JSON.stringify(stored),/先吃点东西|真的，先别急/);
  const times=JSON.parse(file.query("SELECT reply_times_json FROM daily_chat_turns WHERE seq=?").get(stored.seq).reply_times_json);
  assert.ok(times[0]>now&&times[1]>times[0]&&times[2]-times[1]>=3550&&times[2]-times[1]<=13000);
  // Close after generation and before delivery. No client timer or new model
  // call is necessary. The first two messages stay distinct from future ones.
  restart();now=times[0];assert.equal((await list("group"))[0].replies.length,1);assert.equal(await count("group"),1);
  now=times[1];await markDailyChatRead(ctx,{channel:"group",generation:0,reads:[{seq:stored.seq,count:1}]});
  assert.equal(await count("group"),1,"read ack for first bubble cannot consume second");
  assert.equal((await list("group"))[0].replies.length,2);
  // Jade is free to join before the last delayed bubble. The new history
  // contains the already-arrived replies but not the future third message.
  const d=req("group","你们接着说");const wait=await sendDailyChat(ctx,d);advance(6000);
  assert.ok(now<times[2]);
  await flushDailyChat(ctx,"group",async input=>{
    assert.equal(input.history[0].replies.length,2);
    assert.ok(input.history[0].messages.includes(a.message));
    assert.equal(input.selection.count,1);return [{memberId:"grok",content:"真的假的"}];
  },clock,rand(.2));
  assert.equal((await list("group")).find(t=>t.seq===wait.seq).status,"complete");
  now=times[2]+10000;restart();
  assert.equal((await list("group")).find(t=>t.seq===stored.seq).replies.length,3);
  assert.equal(await count("group"),3); // second + third + new Grok
  await flushDailyChat(ctx,"group",async()=>{throw Error("duplicate generation");},clock,rand(.5));assert.equal(calls,1);
  // A cleared pending batch/late planned delivery cannot reappear, and all
  // individual input rows are physically deleted.
  const clearMe=req("grok","清空前");await sendDailyChat(ctx,clearMe);advance(7000);
  await flushDailyChat(ctx,"grok",async()=>[{memberId:"grok",content:"😏"}],clock,rand(.5));
  assert.equal((await list("grok"))[0].replies.length,0);
  await clearDailyChat(ctx,{channel:"grok",generation:0});advance(500000);restart();
  assert.equal((await list("grok")).length,0);assert.equal(await count("grok"),0);
  assert.equal(file.query("SELECT count(*) n FROM daily_chat_inputs WHERE conversation_id='grok'").get().n,0);
  await assert.rejects(sendDailyChat(ctx,clearMe),/清空/);
  // Direct chats only see their own messages and Jade's public group words.
  const privateText=req("gemini","我只告诉 Gemini 的秘密");await sendDailyChat(ctx,privateText);advance(7000);
  await flushDailyChat(ctx,"gemini",async input=>{assert.ok(input.facts.jadeInGroup.includes(a.message));return [{memberId:"gemini",content:"懂了"}];},clock,rand(.5));
  // Hourly background action also drains Jade's stored queue after closing,
  // even during quiet hours. No autonomous generation at night.
  now=local("2030-03-01","23:30");
  const night=req("gpt","晚上也能回我吗");await sendDailyChat(ctx,night);advance(7000);restart();
  let nightCalls=0;
  await catchUpDailyChat(ctx,async input=>{nightCalls++;assert.equal(input.autonomous,false);assert.equal(input.channel,"gpt");
    assert.ok(!JSON.stringify(input).includes(privateText.message));return [{memberId:"gpt",content:"当然"}];},clock,"scheduled",rand(.5));
  assert.equal(nightCalls,1);assert.equal((await list("gpt"))[0].replyCount,1);
  advance(30000);assert.equal((await list("gpt"))[0].replies[0].content,"当然");
  // Autonomous group chat gets the recent real conversation plus dated facts,
  // continues it, and uses the existing shared source/slot guards.
  now=local("2030-03-02","09:00");
  let autonomousGroup=0;
  const auto=async input=>{
    assert.equal(input.autonomous,true);
    if(input.channel==="group"){
      autonomousGroup++;assert.ok(input.history.some(h=>h.messages.includes(a.message)));
      assert.ok(input.facts.work.some(f=>f.topic==="真实施工"&&f.day==="2030-03-01"));
      assert.equal(input.selection.count,3);
      return [{memberId:"gemini",content:"桂花茶这个我记得"},{memberId:"grok",content:"说起来我惦记个事"},{memberId:"chii",content:"下次聊茶呀"}];
    }
    return [{memberId:input.channel,content:"早"}];
  };
  await catchUpDailyChat(ctx,auto,clock,"scheduled",rand(.5));
  await catchUpDailyChat(ctx,auto,clock,"catchup",rand(.5));
  assert.equal(autonomousGroup,1);
  assert.ok((await list("group")).some(t=>t.kind==="scheduled_group"&&t.replyCount===3&&t.replies.length===0));
  assert.equal(file.query("PRAGMA foreign_key_check").all().length,0);
  console.log("PASS: random speaker distribution, short multi-bubble replies, real evidence and isolated memory, durable debounce/dedup/claim, server delivery gating, exact prefix read, restart recovery before/after inference, Jade interleaves with delayed replies, clear removes pending, hourly queue recovery and contextual automatic chat");
} finally { Date.now=oldNow;file.close();rmSync(dir,{recursive:true,force:true}); }
