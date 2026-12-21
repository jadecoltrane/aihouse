import test from "node:test";
import assert from "node:assert/strict";
import {runProcess} from "../src/dispatch-local-queue.mjs";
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
