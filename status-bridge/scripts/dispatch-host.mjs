#!/usr/bin/env node
// Host only: inspect, preflight, manually hand off web work, return receipt.
import {createDispatchRelay} from "../src/dispatch-worker.mjs";
const relay=createDispatchRelay();
const [op,id]=process.argv.slice(2);
async function input(){let value="";for await(const chunk of process.stdin){value+=chunk;if(value.length>16000)throw Error("input too long");}return JSON.parse(value);}
async function main(){
 if(op==="list")return relay("list");
 if(!id)throw Error("task id required");
 const {task}=await relay("read",{id});
 if(op==="read")return {task};
 const fields={id,revision:task.revision};
 if(op==="preflight"){const {brief,risk}=await input();return relay(op,{...fields,brief,risk});}
 if(op==="handoff"&&task.state==="web_wait"){
  // Only call after actually delivering the approved brief to ChatGPT.
  return relay(op,fields);
 }
 if(op==="finish"||op==="fail"){const {result}=await input();return relay(op,{...fields,result});}
 if(op==="stopped"||op==="timeout")return relay(op,fields);
 throw Error("use list/read/preflight/handoff/finish/fail/stopped/timeout");
}
main().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1;});
