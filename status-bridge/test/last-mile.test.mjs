import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHostQueue} from "../src/host-queue.mjs";
import {privateRoute,relayPrivate} from "../src/private-relay.mjs";
import {configuredArgv,memberEnv,journalVisitInstruction,createCliAdapter} from "../src/member-adapter.mjs";
import {createJournalVisitGate} from "../src/journal-visit.mjs";
const env={ROUND_TABLE_TOKEN_CHII:"h".repeat(32),ROUND_TABLE_TOKEN_GROK:"g".repeat(32),ROUND_TABLE_SPACE_RELAY_URL:"http://127.0.0.1:9000"};
const auth=env.ROUND_TABLE_TOKEN_CHII;
test("private relay authenticates and fails closed",async()=>{
  const id="S-123456789abc";let calls=0;
  const fetcher=async(_url,opts)=>{calls++;assert.equal(JSON.parse(opts.body).args.privacy,"private");assert.equal(opts.redirect,"error");return {ok:false,status:403};};
  await assert.rejects(relayPrivate("project","read",{id,author:"chii"},auth,{env,fetcher}),{status:403});
  await assert.rejects(relayPrivate("project","read",{id,author:"chii"},"bad",{env,fetcher}),{status:403});
  assert.throws(()=>privateRoute("project","read",{id,privacy:"public"}),{status:403});
  await assert.rejects(relayPrivate("project","read",{id:"P-123456789abc",author:"chii"},auth,{env,fetcher}),{status:403});
  await assert.rejects(relayPrivate("debate","read",{id:"V-123456789abc",author:"grok"},env.ROUND_TABLE_TOKEN_GROK,{env,fetcher}),{status:403});
  assert.equal(calls,1);
});
test("queue claims atomically, survive restart, omit private question",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"house-queue-"));
  try{
    const row={id:"S-123456789abc",privacy:"private",state:"OPEN",createdAt:"2026-12-12",question:"secret"};
    const project=async(_op,args)=>args.privacy==="private"?[row]:[];
    const debate=async()=>{throw Error("offline");};
    const create=()=>createHostQueue({project,debate,dir,env});
    const q=create(),args={author:"chii",id:row.id};
    const list=await q("poll",{author:"chii"},auth);
    assert.equal(list.items.length,1);assert.equal(list.unavailable.length,2);assert.equal(list.items[0].question,undefined);
    const results=await Promise.allSettled([q("claim",args,auth),q("claim",args,auth)]);
    const claim=results.find(x=>x.status==="fulfilled").value;
    assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
    assert.equal((await create()("poll",{author:"chii"},auth)).items.length,0);
    await assert.rejects(q("release",{...args,claimId:"bad"},auth),{status:403});
    await q("release",{...args,claimId:claim.claimId},auth);
    assert.equal((await q("poll",{author:"chii"},auth)).items.length,1);
    await assert.rejects(q("claim",{...args,author:"grok"},auth),{status:403});
  }finally{await rm(dir,{recursive:true,force:true});}
});
test("literal argv, credential removal, optional public-only journal visit",()=>{
  assert.deepEqual(configuredArgv("X",{X:'["node","a;b"]'}),["node","a;b"]);
  assert.throws(()=>configuredArgv("X",{X:"bad"}));
  assert.deepEqual(memberEnv({PATH:"x",ROUND_TABLE_TOKEN_CHII:"secret",ROOM_DISPATCH_KEY:"secret",ROOM_GITHUB_TOKEN:"secret"}),{PATH:"x"});
  assert.equal(journalVisitInstruction("S-123456789abc",{ROOM_DISPATCH_JOURNAL_VISIT:"1"}),"");
  assert.match(journalVisitInstruction("P-123456789abc",{ROOM_DISPATCH_JOURNAL_VISIT:"1"}),/room_pass/);
});

test("CLI adapter returns bounded JSON, rejects malformed output and expired task",async()=>{
  const code='let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>console.log(s));';
  const adapter=createCliAdapter({argv:[process.execPath,"-e",code]});
  assert.deepEqual(await adapter.dispatch({packet:{ok:true},deadline:Date.now()+5000}),{ok:true});
  await assert.rejects(adapter.dispatch({packet:{},deadline:Date.now()-1}),/deadline expired/);
  await assert.rejects(createCliAdapter({argv:[process.execPath,"-e",'console.log("bad")']}).dispatch({packet:{},deadline:Date.now()+5000}),/invalid adapter JSON/);
  await assert.rejects(createCliAdapter({argv:[process.execPath,"-e",'setInterval(()=>{},1000)']}).dispatch({packet:{},deadline:Date.now()+100}),/timed out/);
});
test("scoped journal hook unlocks only after opinion, allows one visit, never private",()=>{
  const gate=createJournalVisitGate({ticket:"ticket",projectId:"P-123456789abc",enabled:true});
  assert.throws(()=>gate.begin("room_context"),/not available/);
  gate.opinionCommitted();
  assert.throws(()=>gate.begin("room_read"),/not available/);
  assert.equal(gate.begin("room_context"),true);gate.finish(true);
  assert.throws(()=>gate.begin("room_context"),/not available/);
  gate.begin("room_read");gate.finish(true);gate.begin("room_pass");gate.finish(true);
  assert.throws(()=>gate.begin("room_context"),/not available/);
  const priv=createJournalVisitGate({ticket:"ticket",projectId:"S-123456789abc",enabled:true});
  priv.opinionCommitted();assert.throws(()=>priv.begin("room_context"),/not available/);
  const failed=createJournalVisitGate({ticket:"ticket",projectId:"P-123456789abc",enabled:true});
  failed.opinionCommitted();failed.begin("room_context");failed.finish(false);
  assert.throws(()=>failed.begin("room_context"),/not available/);
  assert.equal(createJournalVisitGate().begin("room_context"),false);
});
