import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync} from "node:crypto";
import {createGitSlot,createWebHost,createWebWorker} from "../src/web-slot.mjs";
const pair=()=>generateKeyPairSync("rsa",{modulusLength:2048,publicKeyEncoding:{type:"spki",format:"pem"},privateKeyEncoding:{type:"pkcs8",format:"pem"}});
const host=pair(),web=pair();
function fixture(){
  let sequence=0;const slots={};
  const store={async read(k){return structuredClone(slots[k]??{sha:null,value:null});},async write(k,value,sha){assert.equal(slots[k]?.sha??null,sha);slots[k]={sha:String(++sequence),value:structuredClone(value)};}};
  const worker=createWebWorker({store,privateKey:web.privateKey,hostPublic:host.publicKey});
  return {store,worker,slots,host:options=>createWebHost({store,privateKey:host.privateKey,recipientPublic:web.publicKey,...options})};
}
test("encrypted public mailbox claim and matched result; no clear packet or reply",async()=>{
  const f=fixture();let taken,accepted=0;
  const h=f.host({delay:async()=>{if(!taken){taken=await f.worker.take();assert.equal(await f.worker.take(),null);assert.equal((await f.worker.status(taken.id,taken.claim)).active,true);assert.equal((await f.worker.status(taken.id,"0".repeat(64))).active,false);}else {await f.worker.reply(taken.id,taken.claim,{stance:"answer-secret"});await assert.rejects(h.preflight(),/busy/);}}});
  const out=await h.dispatch({id:"P-123456789abc",privacy:"public",packet:{question:"question-secret"},deadline:Date.now()+60000},{onAccepted:async()=>{accepted++;}});
  assert.equal(out.stance,"answer-secret");assert.equal(accepted,1);assert.equal(taken.packet.question,"question-secret");
  assert.doesNotMatch(JSON.stringify(f.slots),/question-secret|answer-secret/);
  assert.equal((await f.worker.status(taken.id,taken.claim)).active,false);
  await h.preflight();
});
test("private archive never reaches Git; busy slot and cancellation fail closed",async()=>{
  const f=fixture(),h=f.host();
  await assert.rejects(h.dispatch({id:"V-123456789abc",privacy:"private",packet:{secret:1},deadline:Date.now()+60000}),/private archive/);
  assert.deepEqual(f.slots,{});
  let claimed;
  const stopped=f.host({delay:async()=>{claimed=await f.worker.take();await assert.rejects(h.preflight(),/busy/);}});
  await assert.rejects(stopped.dispatch({id:"D-123456789abc",privacy:"public",packet:{task:1},deadline:Date.now()+60000},{shouldStop:()=>!!claimed}),/cancelled/);
  assert.equal((await f.worker.status(claimed.id,claimed.claim)).active,false);
  await assert.rejects(f.worker.reply(claimed.id,claimed.claim,{body:"late"}),/no longer active/);
  await h.preflight();
});
test("tampered host request is rejected by worker",async()=>{
  const f=fixture(),h=f.host({delay:async()=>{f.slots.request.value.deadline++;await assert.rejects(f.worker.take(),/signature rejected/);throw Error("stop");}});
  await assert.rejects(h.dispatch({id:"P-123456789abc",privacy:"public",packet:{task:1},deadline:Date.now()+60000}),/stop/);
});
test("Git web slot refuses writes to public room-journal branch",async()=>{
  const slot=createGitSlot({token:"fake",fetcher:()=>{throw Error("network must not be called");}});
  await assert.rejects(slot.write("request",{id:"x"},null),/journal-only/);
});
