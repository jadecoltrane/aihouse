import test from "node:test";
import assert from "node:assert/strict";
import { createProject,applyProject,projectView,publicFiles,decodePublic,createProjectService,projectIndex } from "../../server/src/projects.mjs";
import { authenticateProjectActor } from "../../server/src/project-auth.mjs";
import { isRoomTool } from "../src/room-ignore.js";
import { createPublicProjectStore } from "../../server/src/project-git.mjs";
const secret="a".repeat(64);
const make=(privacy="public",members=["gemini","grok"])=>{
  const p=createProject({privacy,type:"execute",question:"Test round table",participants:members});
  applyProject(p,"chii",{op:"plan",participants:members,...(privacy==="private"&&members.includes("gpt-chat")?{gptBrief:"sanitized brief"}:{})});
  return p;
};
const dispatch=(p,member,round=1,prompt)=>applyProject(p,"chii",{op:"dispatch",member,round,prompt});
const vote=(p,a,t,round=1,stance="独立立场")=>applyProject(p,a,{op:"opinion",round,ticket:t.ticket,stance,evidence:"独有论据",risk:"风险"});
const card={op:"card",summary:"分歧",questions:[{label:"选哪个？",options:[{label:"甲",spec:"做甲"},{label:"乙",spec:"做乙"}]}],acceptance:"通过测试"};
test("blind vote, encrypted public file, reveal, decision, immutable freeze",()=>{
  const p=make(),a=dispatch(p,"gemini"),b=dispatch(p,"grok");
  vote(p,"gemini",a,1,"GEMINI_BLIND_SENTINEL");
  assert.deepEqual(projectView(p,"grok").opinions,{});
  assert.deepEqual(projectView(p,"chii").opinions,{});
  assert.deepEqual(projectView(p,"jade").opinions,{});
  const f=publicFiles(p,secret);
  assert.equal(f["opinions/gemini.json"].sealed,true);
  assert.ok(!JSON.stringify(f).includes("GEMINI_BLIND_SENTINEL"));
  assert.ok(!JSON.stringify(f).includes(a.ticket));
  const back=decodePublic(f["meta.json"],f["review.json"],{gemini:f["opinions/gemini.json"]},secret);
  assert.equal(back.opinions.gemini.first.stance,"GEMINI_BLIND_SENTINEL");
  assert.throws(()=>applyProject(p,"chii",card),/wait/);
  vote(p,"grok",b);
  assert.equal(Object.keys(projectView(p,"grok").opinions).length,2);
  assert.equal(publicFiles(p,secret)["opinions/gemini.json"].first.stance,"GEMINI_BLIND_SENTINEL");
  applyProject(p,"chii",card);
  assert.equal(projectIndex(p).waitingForJade,true);
  assert.throws(()=>applyProject(p,"grok",{op:"choose",revision:0,choices:{q1:"o1"}}),/owner only/);
  applyProject(p,"jade",{op:"choose",revision:p.meta.revision,choices:{q1:"o1"}});
  assert.equal(p.meta.frozen_spec.clauses[0].spec,"做甲");
  assert.equal(projectIndex(p).waitingForJade,false);
  assert.throws(()=>applyProject(p,"jade",{op:"choose",revision:0,choices:{q1:"o2"}}),/already frozen/);
});
test("roles, template, budget, challenge, cancelled blind lock",()=>{
  const p=make("public",["gemini","grok","gpt-chat"]);
  assert.throws(()=>applyProject(p,"grok",{op:"dispatch",member:"gemini"}),/host only/);
  const a=dispatch(p,"gemini"),b=dispatch(p,"grok"),c=dispatch(p,"gpt-chat");
  assert.throws(()=>dispatch(p,"gemini"),/duplicate/);
  assert.throws(()=>dispatch(p,"gemini",2,"challenge"),/all blind/);
  assert.throws(()=>vote(p,"grok",a),/ticket/);
  assert.throws(()=>vote(p,"gemini",a,1,"字".repeat(250)),/total/);
  vote(p,"gemini",a);assert.throws(()=>vote(p,"gemini",a),/already/);
  vote(p,"grok",b);vote(p,"gpt-chat",c);
  assert.throws(()=>dispatch(p,"gemini",2,"字".repeat(151)),/invalid challenge/);
  const d=dispatch(p,"gemini",2,"挑战论点");
  assert.throws(()=>dispatch(p,"grok",2,"again"),/budget/);
  assert.throws(()=>applyProject(p,"chii",card),/wait/);
  vote(p,"gemini",d,2);
  applyProject(p,"chii",card);
  assert.equal(p.meta.budget.tickets.length,4);
  const cancelled=make(),t=dispatch(cancelled,"gemini");vote(cancelled,"gemini",t);
  applyProject(cancelled,"chii",{op:"cancel"});
  assert.deepEqual(projectView(cancelled,"grok").opinions,{});
});
test("private archive cannot serialize to Git; GPT sees only sanitized summary",()=>{
  const p=make("private",["gemini","gpt-chat"]);
  const t=dispatch(p,"gemini");vote(p,"gemini",t,1,"PRIVATE_SENTINEL");
  const v=projectView(p,"gpt-chat");
  assert.equal(v.meta.question,"sanitized brief");
  assert.ok(!JSON.stringify(v).includes("PRIVATE_SENTINEL"));
  assert.ok(!JSON.stringify(v).includes("Test round table"));
  assert.throws(()=>publicFiles(p,secret),/private/);
});
test("distinct credentials, project tools not journal exemptions",()=>{
  const env={ROUND_TABLE_TOKEN_CHII:"c".repeat(32),ROUND_TABLE_TOKEN_GROK:"g".repeat(32)};
  assert.equal(authenticateProjectActor("chii","c".repeat(32),env),"chii");
  assert.throws(()=>authenticateProjectActor("chii","g".repeat(32),env),/rejected/);
  assert.throws(()=>authenticateProjectActor("chii","c".repeat(32),{...env,ROUND_TABLE_TOKEN_GROK:"c".repeat(32)}),/distinct/);
  assert.equal(isRoomTool("project_submit"),false);
  assert.equal(isRoomTool("mcp__room__project_read"),false);
  assert.equal(isRoomTool("mcp__room__room_pass"),true);
});
test("durable audit records actual visibility and not plaintext",async()=>{
  const p=make(),a=dispatch(p,"gemini"),b=dispatch(p,"grok");
  const store={async read(){return structuredClone(p);},async mutate(_id,fn){return fn(p);}};
  const s=createProjectService(store);
  vote(p,"gemini",a,1,"PRIVATE_BLIND_SENTINEL");
  await s.read(p.meta.id,"grok");await s.read(p.meta.id,"grok");
  const logs=p.meta.timeline.filter(e=>e.kind==="view");
  assert.equal(logs.length,1);assert.deepEqual(logs[0].visible,[]);assert.equal(logs[0].blind,true);
  assert.ok(!JSON.stringify(logs).includes("PRIVATE_BLIND_SENTINEL"));
  vote(p,"grok",b);await s.read(p.meta.id,"grok");
  assert.equal(p.meta.timeline.filter(e=>e.kind==="view").length,2);
});

test("public Git transaction retries safely and never touches journal",async()=>{
  let head="s0",tree="t0",n=0,conflict=true;
  const trees=new Map([[tree,{"room/projects/index.json":{version:1,projects:[]},"room/room.json":{messages:[{id:"keep"}]}}]]);
  const commits=new Map([[head,tree]]),written=[];
  async function fetcher(url,opts){
    const path=url.split("/repos/jadecoltrane/aihouse")[1],body=opts.body?JSON.parse(opts.body):null;
    let status=200,data;
    if(path==="/git/ref/heads/room-journal")data={object:{sha:head}};
    else if(path.startsWith("/git/commits/"))data={tree:{sha:commits.get(path.slice(13))}};
    else if(path.startsWith("/contents/")){
      const [file,sha]=path.slice(10).split("?ref=");
      const v=trees.get(commits.get(sha))[file];
      if(v===undefined){status=404;data={};}else data={content:Buffer.from(JSON.stringify(v),"utf8").toString("base64")};
    }else if(path==="/git/trees"){
      const next=structuredClone(trees.get(body.base_tree));
      for(const e of body.tree){written.push(e.path);next[e.path]=JSON.parse(e.content);}
      const sha="t"+ ++n;trees.set(sha,next);data={sha};
    }else if(path==="/git/commits"){
      const sha="s"+ ++n;commits.set(sha,body.tree);data={sha};
    }else if(path==="/git/refs/heads/room-journal"){
      assert.equal(body.force,false);
      if(conflict){conflict=false;status=422;data={};}
      else{head=body.sha;tree=commits.get(head);data={object:{sha:head}};}
    }else throw Error("unexpected "+path);
    return {ok:status===200,status,json:async()=>data};
  }
  const store=createPublicProjectStore({token:"fake",secret,fetcher});
  const svc=createProjectService(store);
  const idx=await svc.create({privacy:"public",type:"listen",question:"test",participants:["gemini","grok"]});
  assert.equal((await svc.list("chii")).length,1);
  await svc.change(idx.id,"chii",{op:"plan"});
  const a=await svc.change(idx.id,"chii",{op:"dispatch",member:"gemini"});
  const b=await svc.change(idx.id,"chii",{op:"dispatch",member:"grok"});
  await svc.change(idx.id,"gemini",{op:"opinion",ticket:a.ticket,stance:"GEMINI_SENTINEL",evidence:"unique",risk:"risk"});
  const snapshot=()=>trees.get(tree);
  assert.equal(snapshot()["room/projects/"+idx.id+"/opinions/gemini.json"].sealed,true);
  assert.deepEqual((await svc.read(idx.id,"grok")).opinions,{});
  await svc.change(idx.id,"grok",{op:"opinion",ticket:b.ticket,stance:"other",evidence:"unique",risk:"risk"});
  assert.equal(snapshot()["room/projects/"+idx.id+"/opinions/gemini.json"].first.stance,"GEMINI_SENTINEL");
  assert.deepEqual(snapshot()["room/room.json"],{messages:[{id:"keep"}]});
  assert.ok(written.every(p=>p.startsWith("room/projects/")));
  const privateProject=createProject({privacy:"private",type:"listen",question:"PRIVATE"});
  await assert.rejects(store.create(privateProject),/private/);
});

test("split GPT identities and default code routing",()=>{
  const regular=createProject({privacy:"public",type:"execute",question:"普通代码开发"});
  applyProject(regular,"chii",{op:"plan"});
  assert.deepEqual(regular.meta.participants,["gemini","grok","gpt-chat"]);
  const hard=createProject({privacy:"public",type:"execute",question:"特别难的代码攻坚"});
  applyProject(hard,"chii",{op:"plan"});
  assert.deepEqual(hard.meta.participants,["gemini","grok","gpt-astra"]);
  const both=make("public",["gpt-chat","gpt-astra"]);
  const a=dispatch(both,"gpt-chat"),b=dispatch(both,"gpt-astra");
  assert.throws(()=>vote(both,"gpt-astra",a),/ticket/);
  vote(both,"gpt-chat",a);assert.deepEqual(projectView(both,"gpt-astra").opinions,{});
  vote(both,"gpt-astra",b);
  const files=publicFiles(both,secret);
  assert.ok(files["opinions/gpt-chat.json"]&&files["opinions/gpt-astra.json"]);
});
