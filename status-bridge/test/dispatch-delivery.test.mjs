import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deliveryQueue, resultQueue, submitDispatchFile, stopDispatchFile,
  readDispatchFile, dispatchReceiptState, publishDispatchFile,
} from "../../server/src/dispatch-files.mjs";
import { createLocalDispatchQueue } from "../src/dispatch-local-queue.mjs";

const task = { id:"T-v2-1111", memberId:"grok", task:"local test only" };
const bridge = { snapshot:()=>({}), handleEvent:()=>({ok:true,lease_id:"test"}) };
const env = { ROUND_TABLE_CLI_GROK: JSON.stringify([process.execPath, "-e", "process.stdin.resume();setInterval(()=>{},1000)"]) };
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-delivery-"));
  const workers = [];
  t.after(async()=>{ await Promise.all(workers.map(w=>w.stop())); rmSync(dir,{recursive:true,force:true}); });
  return {
    dir,
    worker:(extra={})=>{ const w=createLocalDispatchQueue({bridge,env,stateDir:dir,...extra});workers.push(w);return w; },
    received:()=>readDispatchFile(join(dir,resultQueue,task.id+".json")),
  };
}
async function until(check, timeout=4500) {
  const end=Date.now()+timeout;
  while (!check()) {
    if(Date.now()>end)throw Error("timed out waiting for local receipt");
    await new Promise(r=>setTimeout(r,15));
  }
}

test("delivery failure retries the same durable execution ID; new lane is not visible to old worker", async t=>{
  const {dir,worker,received}=setup(t);
  writeFileSync(join(dir,deliveryQueue),"block first enqueue");
  assert.throws(()=>submitDispatchFile(dir,task));
  rmSync(join(dir,deliveryQueue));
  submitDispatchFile(dir,task);
  submitDispatchFile(dir,task);
  assert.deepEqual(readdirSync(join(dir,deliveryQueue)),[task.id+".json"]);
  assert.throws(()=>readdirSync(join(dir,"dispatch-queue")),{code:"ENOENT"});
  let launches=0;
  const runner=async()=>{launches++;return {reason:"done",output:"offline result"};};
  const first=worker({runner}), second=worker({runner});
  await Promise.all([first.tick(),second.tick()]);
  await until(()=>received()?.state==="done");
  submitDispatchFile(dir,task);
  await second.tick();
  assert.equal(launches,1);
});

test("cancel before delivery or before a busy member claims it prevents start", async t=>{
  for (const enqueueFirst of [true,false]) {
    const {dir,worker,received}=setup(t);
    if(enqueueFirst)submitDispatchFile(dir,task);
    stopDispatchFile(dir,task.id);
    stopDispatchFile(dir,task.id);
    if(!enqueueFirst)submitDispatchFile(dir,task);
    let launches=0;
    const w=worker({bridge:{...bridge,snapshot:()=>({grok:{status:"working"}})},runner:async()=>{launches++;}});
    await w.tick();
    assert.equal(received()?.state,"cancelled");
    submitDispatchFile(dir,task);await w.tick();
    assert.equal(launches,0);
  }
});

test("stop after claim but before task text is sent prevents stdin", async t=>{
  const {dir,worker,received}=setup(t);
  submitDispatchFile(dir,task);
  let inputStarted=false;
  const w=worker({runner:async({onSpawn})=>{
    stopDispatchFile(dir,task.id);
    try { await onSpawn(1);inputStarted=true;return {reason:"done",output:"unexpected"}; }
    catch { return {reason:"failed"}; }
  }});
  await w.tick();await until(()=>received()?.state==="cancelled");
  assert.equal(inputStarted,false);
});

test("running worker acknowledges cancel only after a real local child closes", async t=>{
  const {dir,worker,received}=setup(t);
  let pid;
  const w=worker({bridge:{...bridge,handleEvent:e=>{if(e.type==="lease.start")pid=e.pid;return {ok:true,lease_id:"test"};}}});
  submitDispatchFile(dir,task);
  await w.tick();await until(()=>pid);
  stopDispatchFile(dir,task.id);
  assert.equal(received()?.state,"running");
  await until(()=>received()?.state==="cancelled");
  assert.throws(()=>process.kill(pid,0),{code:"ESRCH"});
});

test("interrupted claim is not re-executed or falsely acknowledged", async t=>{
  const {dir,worker,received}=setup(t);
  submitDispatchFile(dir,task);
  publishDispatchFile(join(dir,resultQueue,task.id+".json"),{id:task.id,state:"running",result:""},true);
  stopDispatchFile(dir,task.id);
  let launches=0;const w=worker({runner:async()=>{launches++;}});
  await w.tick();assert.equal(launches,0);assert.equal(received()?.state,"running");
});

test("old running snapshots do not undo stopping, completion wins only if actually received",()=>{
  assert.equal(dispatchReceiptState("stopping","running"),null);
  assert.equal(dispatchReceiptState("stopping","cancelled"),"cancelled");
  assert.equal(dispatchReceiptState("stopping","done"),"done");
  assert.equal(dispatchReceiptState("cancelled","done"),null);
  assert.equal(dispatchReceiptState("ready","cancelled"),"cancelled");
});
