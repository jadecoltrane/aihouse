import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {configuredArgv,memberEnv,journalVisitInstruction,createCliAdapter} from "../src/member-adapter.mjs";
import {createJournalVisitGate} from "../src/journal-visit.mjs";
const env={ROUND_TABLE_TOKEN_CHII:"h".repeat(32),ROUND_TABLE_TOKEN_GROK:"g".repeat(32),ROUND_TABLE_SPACE_RELAY_URL:"http://127.0.0.1:9000"};
const auth=env.ROUND_TABLE_TOKEN_CHII;
test("literal argv, credential removal, relaxed public journal hint (never private)",()=>{
  assert.deepEqual(configuredArgv("X",{X:'["node","a;b"]'}),["node","a;b"]);
  assert.throws(()=>configuredArgv("X",{X:"bad"}));
  assert.deepEqual(memberEnv({PATH:"x",ROUND_TABLE_TOKEN_CHII:"secret",ROOM_DISPATCH_KEY:"secret",ROOM_GITHUB_TOKEN:"secret"}),{PATH:"x"});
  assert.equal(journalVisitInstruction("S-123456789abc",{ROOM_DISPATCH_JOURNAL_VISIT:"1"}),"");
  assert.match(journalVisitInstruction("P-123456789abc",{}),/room_post/);
  assert.equal(journalVisitInstruction("P-123456789abc",{ROOM_DISPATCH_JOURNAL_VISIT:"0"}),"");
});

test("CLI adapter returns bounded JSON, rejects malformed output and expired task",async()=>{
  const code='let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>console.log(s));';
  const adapter=createCliAdapter({argv:[process.execPath,"-e",code]});
  assert.deepEqual(await adapter.dispatch({packet:{ok:true},deadline:Date.now()+5000}),{ok:true});
  await assert.rejects(adapter.dispatch({packet:{},deadline:Date.now()-1}),/deadline expired/);
  await assert.rejects(createCliAdapter({argv:[process.execPath,"-e",'console.log("bad")']}).dispatch({packet:{},deadline:Date.now()+5000}),/invalid adapter JSON/);
  await assert.rejects(createCliAdapter({argv:[process.execPath,"-e",'setInterval(()=>{},1000)']}).dispatch({packet:{},deadline:Date.now()+100}),/timed out/);
});
test("journal gate stays open for normal/public sessions in any order, still blocks private S-* dispatches",()=>{
  const pub=createJournalVisitGate({ticket:"ticket",projectId:"P-123456789abc"});
  assert.equal(pub.begin("room_post"),true);pub.finish(true);
  assert.equal(pub.begin("room_read"),true);pub.finish(true);
  assert.equal(pub.begin("room_context"),true);pub.finish(true);
  const ordinary=createJournalVisitGate();
  assert.equal(ordinary.begin("room_post"),true);
  assert.equal(ordinary.begin("project_read"),false);
  const priv=createJournalVisitGate({ticket:"ticket",projectId:"S-123456789abc"});
  priv.opinionCommitted();
  assert.throws(()=>priv.begin("room_context"),/disabled during private/);
  assert.throws(()=>priv.begin("room_post"),/disabled during private/);
});
