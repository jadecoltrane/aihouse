import test from "node:test";
import assert from "node:assert/strict";
import {createDispatchWebLeases} from "../src/dispatch-web-leases.mjs";
test("web lease starts only after actual handoff receipt and ends after result",async()=>{
 let tasks=[{id:"T-1",memberId:"gpt-chat",state:"web_wait",updatedAt:100,revision:0}],events=[];
 const relay=async(op)=>{assert.equal(op,"list");return {tasks};};
 const bridge={handleEvent:e=>{events.push(e);return {ok:true,lease_id:"lease"};}};
 const w=createDispatchWebLeases({relay,bridge,token:"test",now:()=>200});
 await w.tick();assert.equal(events.length,0);
 tasks[0].state="web_sent";await w.tick();assert.equal(events[0].type,"lease.start");
 await w.tick();assert.equal(events[1].type,"lease.heartbeat");
 tasks[0].state="done";await w.tick();assert.equal(events[2].type,"lease.end");
 w.stop();
});
test("web timeout requests actual stop rather than falsely declaring stopped",async()=>{
 const task={id:"T-1",memberId:"gpt-chat",state:"web_sent",updatedAt:0,revision:4};
 const calls=[];
 const w=createDispatchWebLeases({relay:async(op,fields)=>{calls.push({op,fields});return {tasks:[task]};},bridge:{handleEvent:()=>{throw Error("must not start expired job");}},token:"test",now:()=>31*60*1000});
 await w.tick();assert.equal(calls[1].op,"request_stop");assert.equal(calls[1].fields.revision,4);
});
