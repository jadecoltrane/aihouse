import test from "node:test";
import assert from "node:assert/strict";
import {runProcess} from "../src/dispatch-worker.mjs";
test("real child produces a receipt and supplies actual pid",async()=>{
 let pid;
 const out=await runProcess({argv:[process.execPath,"-e","process.stdin.on('data',c=>process.stdout.write(c))"],input:"done",env:process.env,onSpawn:p=>{pid=p;},shouldStop:()=>false,deadline:Date.now()+5000});
 assert.ok(pid>0);assert.equal(out.reason,"done");assert.equal(out.output,"done");
});
test("deadline kills child before reporting timeout",async()=>{
 const out=await runProcess({argv:[process.execPath,"-e","setInterval(()=>{},1000)"],input:"",env:process.env,onSpawn:()=>{},shouldStop:()=>false,deadline:Date.now()+100});
 assert.equal(out.reason,"timeout");
});
test("nonzero process exit is not a completion",async()=>{
 const out=await runProcess({argv:[process.execPath,"-e","process.exit(1)"],input:"",env:process.env,onSpawn:()=>{},shouldStop:()=>false,deadline:Date.now()+5000});
 assert.equal(out.reason,"failed");
});
test("host poller leaves local-queue members alone so one task never runs twice",async()=>{
 const {createDispatchWorker,LOCAL_QUEUE_MEMBERS}=await import("../src/dispatch-worker.mjs");
 const rows=[...LOCAL_QUEUE_MEMBERS,"chii"].map((memberId,i)=>({id:"T-"+i,memberId,state:"ready",revision:0,brief:"x"}));
 const claims=[];
 const relay=async(op,f={})=>{
  if(op==="list")return {tasks:rows};
  if(op==="claim")claims.push(rows.find(r=>r.id===f.id).memberId);
  return {task:{...rows.find(r=>r.id===f.id),state:op==="claim"?"starting":"failed"}};
 };
 const bridge={snapshot:()=>({}),handleEvent:()=>({ok:false})};
 const worker=createDispatchWorker({relay,bridge,env:{},log:{warn(){}},runner:async()=>({reason:"failed",output:""})});
 await worker.tick();await worker.stop();
 assert.deepEqual(claims,["chii"]);
});
