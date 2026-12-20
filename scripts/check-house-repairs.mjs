import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { bufferFor, updateBuffer, mergePage } from "../client/src/chatWindow.ts";
import { sheetLayout } from "../client/src/sheetLayout.ts";
import { panelFrameInterval } from "../client/src/sceneBudget.ts";
import { validateSteps, decisionLabel } from "../client/src/workbenchPolicy.ts";

const phone = {full:758, layout:758, height:758, offset:0, safe:22,
  focused:false, wasKeyboard:false};
test("case 1: safe-area already carries the Dock, bottom follows safe only", () => {
  assert.equal(sheetLayout(phone).bottom,22);
  assert.equal(sheetLayout(phone).available,736);
  const cropped = sheetLayout({...phone,full:675,layout:675,height:675,safe:0});
  assert.equal(cropped.bottom,0);
  assert.equal(cropped.available,675);
  // 主人实测两入口：无 Dock safe 34、有 Dock safe 83，底距只跟 safe，
  // 不再有第二个宿主占位信号参与计算。
  assert.equal(sheetLayout({...phone,safe:34}).bottom,34);
  assert.equal(sheetLayout({...phone,safe:34}).available,724);
  assert.equal(sheetLayout({...phone,safe:83}).bottom,83);
  assert.equal(sheetLayout({...phone,safe:83}).available,675);
  const offset = sheetLayout({...phone,height:690,offset:20});
  assert.equal(offset.hidden,48);
  assert.equal(offset.bottom,48);
  assert.equal(offset.available,690);
  assert.equal(sheetLayout({...phone,height:685}).bottom,73);
});
test("keyboard excludes only covered space and expands vertically until dismissed", () => {
  const focus = {...phone,focused:true,height:396};
  const up = sheetLayout({...focus,offset:42});
  assert.deepEqual(up,{bottom:320,available:396,keyboard:true,hidden:320,safeBottom:22});
  // 宿主已把视口收缩到键盘顶边时 hidden=0，键盘底距不再叠 safe，
  // 输入框只留 10px gap 贴键盘（主人 2026-12-20 截图缝隙根因）。
  assert.equal(sheetLayout({...focus,layout:396}).bottom,0);
  assert.equal(sheetLayout({...focus,layout:396,safe:83}).bottom,0);
  assert.equal(sheetLayout({...focus,layout:396,safe:83}).available,396);
  assert.equal(sheetLayout({...focus,height:710}).keyboard,false);
  assert.equal(sheetLayout({...phone,wasKeyboard:true}).bottom,22);
  assert.equal(panelFrameInterval(0),0);
  assert.ok(panelFrameInterval(78)>panelFrameInterval(52));
});
test("sparse room sequences page back to the start and forward while new turns arrive", () => {
  const rows=Array.from({length:187},(_,i)=>({seq:3*i+1}));
  let visible=rows.slice(-30);
  const seen=new Set(visible);
  for (;;) {
    const page=rows.filter(r=>r.seq<visible[0].seq).slice(-30);
    if(!page.length)break;
    visible=mergePage(visible,page,true).turns;
    assert.ok(visible.length<=90);
    visible.forEach(r=>seen.add(r));
  }
  assert.equal(seen.size,187);
  rows.push({seq:700});
  while(visible.at(-1).seq<700) {
    const page=rows.filter(r=>r.seq>visible.at(-1).seq).slice(0,30);
    visible=mergePage(visible,page,false).turns;
    assert.ok(visible.length<=90);
    assert.deepEqual(visible,rows.slice(rows.indexOf(visible[0]),rows.indexOf(visible.at(-1))+1));
  }
  assert.deepEqual(mergePage(visible,visible,false).turns,rows.slice(-90));
});
test("drafts and failed requests remain local to a room; old callbacks cannot undo clear", () => {
  updateBuffer("grok",2,b=>({...b,draft:"私聊",pending:[{requestId:"a",message:"留着",createdAt:1,state:"failed"}]}));
  assert.equal(bufferFor("group",2).draft,"");
  assert.equal(bufferFor("grok",2).pending[0].requestId,"a");
  assert.deepEqual(bufferFor("grok",3),{generation:3,draft:"",pending:[]});
  updateBuffer("grok",2,b=>({...b,draft:"迟到"}));
  assert.equal(bufferFor("grok",3).draft,"");
});
test("steps flag bad lines and history distinguishes consent from execution", () => {
  assert.deepEqual(validateSteps("1. 第一步\n- [x] 第二步").steps,[{title:"第一步"},{title:"第二步"}]);
  assert.match(validateSteps("\n"+"字".repeat(121)).error,/第 2 行/);
  assert.match(validateSteps("多一步\n".repeat(31)).error,/30/);
  assert.equal(decisionLabel("redirected","拍板申请退回：旧版"),"已申请退回");
  assert.equal(decisionLabel("redirected","逐条确认：同意放行 1 项，暂缓 2 项。"),"部分放行");
  assert.equal(decisionLabel("continued",null),"已同意继续");
});
test("migration indexes unread rows and recent inputs, no scheduler success is fabricated", () => {
  const dir=new URL("../drizzle/",import.meta.url);
  const db=new DatabaseSync(":memory:");
  for(const name of readdirSync(dir).filter(n=>/^\d+.*\.sql$/.test(n)).sort()) db.exec(readFileSync(new URL(name,dir),"utf8"));
  assert.equal(db.prepare("select * from daily_chat_schedule_status").all().length,0);
  const plan=sql=>db.prepare("explain query plan "+sql).all().map(r=>r.detail).join(" ");
  assert.match(plan("select conversation_id,sum(unread_count) from daily_chat_turns where unread_count>0 group by conversation_id"),/daily_chat_arrived_idx/);
  assert.match(plan("select message from daily_chat_inputs where conversation_id='group' and generation=0 order by created_at desc limit 12"),/daily_chat_inputs_recent_idx/);
  db.close();
});

test("real SQLite triggers isolate clears, reject delayed sends and count only arrived replies", () => {
  const dir=new URL("../drizzle/",import.meta.url);
  const db=new DatabaseSync(":memory:");
  for(const name of readdirSync(dir).filter(n=>/^\d+.*\.sql$/.test(n)).sort()) db.exec(readFileSync(new URL(name,dir),"utf8"));
  const send=db.prepare("insert into daily_chat_inputs(request_id,conversation_id,generation,message,created_at) values(?,?,0,'在吗',1) on conflict do nothing");
  send.run("a","grok");
  send.run("a","grok");
  send.run("b","group");
  db.exec(`update daily_chat_turns set status='complete',unread_count=2,completed_at=2,
    replies_json='[{"memberId":"grok","content":"在呀"},{"memberId":"grok","content":"怎么啦"}]',
    reply_times_json='[10,20]' where conversation_id='grok'`);
  const source=readFileSync(new URL("../server/src/daily-chat-store.ts",import.meta.url),"utf8");
  const sum=source.match(/count: sql<number>`([\s\S]*?)`/)[1]
    .replaceAll("${table.kind}","kind").replaceAll("${table.replyTimesJson}","reply_times_json")
    .replaceAll("${table.unreadCount}","unread_count").replaceAll("${table.repliesJson}","replies_json")
    .replaceAll("${now}","?");
  const unread=db.prepare("select "+sum+" as n from daily_chat_turns where conversation_id='grok'");
  assert.deepEqual([5,15,25].map(at=>unread.get(at).n),[0,1,2]);
  db.exec("update daily_chat_turns set unread_count=1 where conversation_id='grok'");
  assert.deepEqual([15,25].map(at=>unread.get(at).n),[0,1]);
  assert.equal(db.prepare("select count(*) as n from daily_chat_inputs").get().n,2);
  db.exec("update daily_chat_conversations set generation=1 where id='grok'");
  for(const table of ["daily_chat_turns","daily_chat_inputs"]){
    assert.deepEqual(db.prepare("select conversation_id from "+table).all().map(r=>r.conversation_id),["group"]);
  }
  assert.throws(()=>send.run("late","grok"),/cleared/);
  db.close();
});
