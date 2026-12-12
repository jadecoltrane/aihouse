import test from "node:test";
import assert from "node:assert/strict";
import {createDebate,applyDebate,debateView,bytes,similarity,createDebateService} from "../../server/src/debates.mjs";
import {createPublicDebateStore} from "../../server/src/debate-git.mjs";
import {Aggregator} from "../src/aggregator.js";
import {normalizeRoutingConfig} from "../src/router.js";
import {Bridge} from "../src/bridge.js";
const start=(participants=["gemini","grok","gpt-chat"],budget=10000)=>createDebate({question:"Should we ship this?",privacy:"public",type:"decision",participants,budget},1000);
const op=(d,a,n=1000)=>applyDebate(d,"chii",a,n);
const next=d=>op(d,{op:"next"});
function land(d,g,side="support",challenge=null,body){
  const target=d.turns.find(t=>t.member!==g.member&&t.status==="OK")?.member;
  return op(d,{op:"land",turn_id:g.turn_id,member:g.member,body:body??(d.round===1?"Evidence and clear stance.":"【接招 @"+target+"】 strongest premise fails. 【出招】 new cost. 【表态】坚持"),side,tldr:"one clear stance",position:"坚持",target,challenge,usage:{input:100,output:100}});
}
test("3 members, capped 8 turns, single writer, blind R1 and bounded input",()=>{
  const d=start();let n=0;
  while(d.state!=="SUMMARIZING"){
    const g=next(d);if(!g.turn_id)break;
    assert.ok(g.inputCap<=1200);assert.ok(bytes(g.packet.topic)<=150);assert.ok(bytes(g.packet.board)<=250);assert.ok(bytes(g.packet.rules)+bytes(g.packet.role)<=200);
    if(d.round===1){assert.deepEqual(g.packet.delta,[]);assert.deepEqual(g.packet.board,{});assert.ok(debateView(d).turns.every(t=>t.body===undefined));}
    assert.throws(()=>next(d),/occupied/);
    assert.throws(()=>applyDebate(d,"grok",{op:"next"}),/host only/);
    assert.throws(()=>op(d,{op:"land",turn_id:"wrong",member:g.member}),/stale/);
    land(d,g,n++%2?"oppose":"support");
  }
  assert.ok(d.turns.length<=8);assert.ok(d.round<=3);assert.ok(d.spent<=8500);
  assert.equal(new Set(d.turns.map(t=>t.round+":"+t.member)).size,d.turns.length);
  for(let i=1;i<d.turns.length;i++)assert.notEqual(d.turns[i].member,d.turns[i-1].member);
  op(d,{op:"summary"});assert.equal(d.state,"DONE");assert.ok(d.summary);
});
test("3000 budget reserves 15%, closes and summarizes without another wake",()=>{
  const d=start(["gemini","grok","gpt-chat"],3000);
  while(d.state!=="SUMMARIZING"){const g=next(d);if(!g.turn_id)break;land(d,g);}
  assert.equal(d.reason,"budget");assert.ok(d.spent<=2550);assert.equal(d.active_speaker,null);
  const claim=op(d,{op:"summary_claim"});assert.ok(!claim.fallback);assert.ok(claim.maxOutputTokens>=100);op(d,{op:"summary",claim:claim.claim,summary:{consensus:"方向一致，证据仍需核实。",differences:[],hardest:"先验证假设。",questions:["是否先验证？"]},usage:{input:100,output:80}});assert.equal(d.summary.kind,"host");
  assert.equal(d.state,"DONE");assert.ok(d.spent<=3000);
});
test("unanimous opening forces Grok red team, even when not named, without extra turn",()=>{
  const d=start(["gemini","gpt-chat","gpt-astra"]);
  for(let i=0;i<3;i++)land(d,next(d));
  assert.equal(d.redTeam,true);assert.equal(d.redGuestReplaces,"gpt-astra");
  const g=next(d);assert.equal(g.member,"grok");assert.equal(g.packet.redTeam,true);
  land(d,g,"support");assert.equal(d.turns.at(-1).status,"INVALID");
  const h=start(["gemini","gpt-chat","gpt-astra"]);for(let i=0;i<3;i++)land(h,next(h));const red=next(h);land(h,red,"oppose");assert.equal(h.turns.at(-1).status,"OK");
});
test("timeouts, duplicate, stale, PASS, truncation, bad output and 3-gram",()=>{
  const d=start(["gemini","grok"]);
  const g=next(d);assert.throws(()=>op(d,{op:"timeout",member:g.member,turn_id:g.turn_id}),/not timed/);
  op(d,{op:"timeout",member:g.member,turn_id:g.turn_id},301000);assert.equal(d.turns[0].status,"TIMEOUT");
  assert.throws(()=>land(d,g),/stale/);
  const h=next(d);op(d,{op:"land",member:h.member,turn_id:h.turn_id,pass:true,body:"同意",usage:{input:20,output:20}});assert.equal(d.turns[1].status,"PASS");
  const x=start();const q=next(x);land(x,q,"support",null,"字".repeat(250));assert.ok(x.turns[0].truncated);assert.ok(Array.from(x.turns[0].body+x.turns[0].tldr).length<=180);
  assert.equal(similarity("abcdef","abcdef"),1);
  const w=next(x);op(x,{op:"land",member:w.member,turn_id:w.turn_id,body:"x",usage:{input:9999,output:1}});assert.equal(x.reason,"adapter_budget_violation");assert.equal(x.active_speaker,null);
});
test("private web requires sanitized topic; no raw topic in model prompt",()=>{
  assert.throws(()=>createDebate({question:"PRIVATE",privacy:"private",type:"listen",participants:["gpt-chat","gemini"]}),/sanitized/);
  const d=createDebate({question:"PRIVATE",safeTopic:"safe",privacy:"private",type:"listen",participants:["gpt-chat","gemini"],geminiChannel:"web"});
  const g=next(d);assert.equal(g.channel,"web");assert.ok(!JSON.stringify(g.packet).includes("PRIVATE"));
});
test("public Git archive only changes debate paths and seals blind data",async()=>{
  let head="s0",tree="t0",n=0,conflict=true;
  const journal={"room/room.json":{messages:[1]},"room/cursors.json":{readers:{}}, "room/house_context.json":{rules:["keep"]}};
  const trees=new Map([[tree,{...journal,"room/debates/index.json":{version:1,debates:[]}}]]),commits=new Map([[head,tree]]),written=[];
  const fetcher=async(url,opts)=>{
    const path=url.split("/repos/jadecoltrane/aihouse")[1],body=opts.body?JSON.parse(opts.body):null;let status=200,data;
    if(path==="/git/ref/heads/room-journal")data={object:{sha:head}};
    else if(path.startsWith("/git/commits/"))data={tree:{sha:commits.get(path.slice(13))}};
    else if(path.startsWith("/contents/")){const [file,sha]=path.slice(10).split("?ref=");data={content:Buffer.from(JSON.stringify(trees.get(commits.get(sha))[file]),"utf8").toString("base64")};}
    else if(path==="/git/trees"){const t=structuredClone(trees.get(body.base_tree));for(const e of body.tree){written.push(e.path);t[e.path]=JSON.parse(e.content);}const sha="t"+ ++n;trees.set(sha,t);data={sha};}
    else if(path==="/git/commits"){const sha="s"+ ++n;commits.set(sha,body.tree);data={sha};}
    else if(path==="/git/refs/heads/room-journal"){assert.equal(body.force,false);if(conflict){conflict=false;status=422;data={};}else{head=body.sha;tree=commits.get(head);data={object:{sha:head}};}}
    else throw Error(path);
    return {ok:status===200,status,json:async()=>data};
  };
  const store=createPublicDebateStore({token:"fake",secret:"a".repeat(64),fetcher});
  const svc=createDebateService(store,{now:()=>1000});
  const d=await svc.create({question:"test",privacy:"public",type:"listen",participants:["gemini","grok"]});
  const g=await svc.change(d.id,"chii",{op:"next"});
  await svc.change(d.id,"chii",{op:"land",member:g.member,turn_id:g.turn_id,side:"support",body:"BLIND_SENTINEL",tldr:"secret stance",usage:{input:10,output:10}});
  const snapshot=trees.get(tree);
  assert.ok(snapshot["room/debates/"+d.id+"/record.json"].sealed);
  assert.ok(!JSON.stringify(snapshot).includes("BLIND_SENTINEL"));
  for(const [p,v] of Object.entries(journal))assert.deepEqual(snapshot[p],v);
  assert.ok(written.every(p=>p.startsWith("room/debates/")));
  await assert.rejects(store.create(createDebate({question:"private",privacy:"private",type:"listen",participants:["gemini","grok"]})),/private/);
});
test("bridge refuses parallel mic and unauthorized lease; alternating lamps",()=>{
  const token="c".repeat(32),old=process.env.ROUND_TABLE_TOKEN_CHII;process.env.ROUND_TABLE_TOKEN_CHII=token;
  try{
    const cfg=normalizeRoutingConfig({defaults:{ttl_seconds:180,turn_ttl_seconds:60,debounce_seconds:30}});
    const agg=new Aggregator(cfg,{now:()=>1000});
    const bridge=Object.create(Bridge.prototype);Object.assign(bridge,{aggregator:agg,config:cfg,ignorePatterns:[]});
    const id="D-123456789abc";
    const send=(source,member,turn_id)=>bridge.handleEvent({type:"lease.start",source,member,turn_id,debate_id:id,dispatch_token:token});
    assert.equal(bridge.handleEvent({type:"lease.start",source:"debate-host",member:"chii",debate_id:id}).ok,false);
    const h=send("debate-host","chii");assert.ok(h.ok);
    const a=send("debate-speaker","gemini","turn1");assert.ok(a.ok);
    assert.equal(send("debate-speaker","grok","turn2").ok,false);
    assert.equal(agg.memberState("gemini").activity,"self");assert.equal(agg.memberState("grok").status,"idle");
    const end=lease_id=>bridge.handleEvent({type:"lease.end",lease_id,dispatch_token:token});
    assert.ok(end(a.lease_id).ok);assert.equal(agg.memberState("gemini").status,"idle");
    const b=send("debate-speaker","grok","turn2");assert.ok(b.ok);assert.equal(agg.memberState("grok").activity,"self");
    end(b.lease_id);end(h.lease_id);assert.equal(agg.memberState("chii").status,"idle");
  }finally{if(old===undefined)delete process.env.ROUND_TABLE_TOKEN_CHII;else process.env.ROUND_TABLE_TOKEN_CHII=old;}
});

test("four-person two-round cap and Gemini one seat channel",()=>{
  const d=createDebate({question:"Decision",privacy:"public",type:"listen",participants:["chii","gemini","grok","gpt-chat"],geminiChannel:"web"});
  assert.equal(d.maxRounds,2);assert.equal(d.maxTurns,12);assert.equal(d.budget,16000);
  for(let i=0;i<4;i++){const g=next(d);if(g.member==="gemini")assert.equal(g.channel,"web");land(d,g,i%2?"oppose":"support");}
  while(d.state!=="SUMMARIZING"){const g=next(d);if(!g.turn_id)break;land(d,g,"oppose");}
  assert.equal(d.round,2);assert.ok(d.turns.length<=8);assert.ok(d.spent<=13600);
});
