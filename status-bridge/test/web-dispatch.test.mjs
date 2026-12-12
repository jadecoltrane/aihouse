import test from "node:test";
import assert from "node:assert/strict";
import { Aggregator } from "../src/aggregator.js";
import { normalizeRoutingConfig,route } from "../src/router.js";
import { isRoomTool } from "../src/room-ignore.js";
const cfg=normalizeRoutingConfig({members:["chii","gemini","grok","codex"],defaults:{ttl_seconds:180,turn_ttl_seconds:60,debounce_seconds:30},domain_routing:{"chatgpt.com":"codex"},role_keywords:[{match:["代码"],member:"codex"}]});
test("old routing migrates to distinct web and CLI members",()=>{
  assert.equal(route({url:"https://chatgpt.com/c/1",title:"代码"},cfg).member,"gpt-chat");
  assert.equal(route({command:"codex exec"},cfg).member,"gpt-astra");
  assert.equal(route({role:"普通代码"},cfg).member,"gpt-chat");
  assert.equal(route({role:"特别难的代码攻坚"},cfg).member,"gpt-astra");
  assert.equal(route({member:"codex",url:"https://chatgpt.com/c/1"},cfg).member,"gpt-chat");
  assert.equal(cfg.members.length,5);
});
test("web leases renew without PID, expire and do not affect Astra",()=>{
  let clock=1000;
  const agg=new Aggregator(cfg,{now:()=>clock});
  const web=agg.startLease({member:"gpt-chat",source:"web-dispatch",title:"[P-04] 盲投意见",ttl:99999});
  const cli=agg.startLease({member:"gpt-astra",source:"cli",title:"攻坚"});
  assert.equal(web.pid,null);assert.equal(web.ttlMs,180000);
  assert.equal(agg.memberState("gpt-chat").activity,"self");
  assert.equal(agg.memberState("gpt-astra").activity,"self");
  clock+=120000;assert.ok(agg.heartbeat(web.id));assert.equal(web.expiresAt,clock+180000);
  clock+=180001;assert.equal(agg.heartbeat(web.id),null);
  assert.equal(agg.memberState("gpt-chat").status,"idle");
  assert.equal(agg.memberState("gpt-astra").status,"working");
  agg.endLease(cli.id,"pid-gone");
});
test("hard cap, explicit end, restart and journal exemptions",()=>{
  let clock=0;const agg=new Aggregator(cfg,{now:()=>clock});
  const web=agg.startLease({member:"gemini",source:"web-dispatch",title:"分析"});
  for(let i=0;i<179;i++){clock+=60000;assert.ok(agg.heartbeat(web.id));}
  clock+=60000;assert.equal(agg.heartbeat(web.id),null);
  assert.equal(agg.memberState("gemini").status,"idle");
  const w=agg.startLease({member:"gpt-chat",source:"web-dispatch",title:"工作"});
  const restored=new Aggregator(cfg,{now:()=>clock});restored.restore(agg.serialize());
  assert.equal(restored.memberState("gpt-chat").status,"idle");
  agg.endLease(w.id,"ended");assert.equal(agg.memberState("gpt-chat").status,"idle");
  assert.equal(isRoomTool("room_post"),true);assert.equal(isRoomTool("project_submit"),false);
});
