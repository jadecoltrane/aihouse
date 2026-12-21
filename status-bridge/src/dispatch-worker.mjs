// Chii's host queue. Private RPC; never put task content in argv or lease titles.
import {spawn} from "node:child_process";
import {configuredArgv,memberEnv} from "./member-adapter.mjs";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
// 这些成员建单即进本地队列（dispatch-local-queue.mjs）执行；这里再跑会重复执行同一单。
// 与 server/src/dispatch-tasks.ts 的 CLI_DIRECT 保持一致。
export const LOCAL_QUEUE_MEMBERS=["gemini","grok","gpt-chat","gpt-astra"];
export function createDispatchRelay(env=process.env,fetcher=fetch){
 const token=env.ROUND_TABLE_TOKEN_CHII;authenticateProjectActor("chii",token,env);
 const target=new URL(env.ROUND_TABLE_SPACE_RELAY_URL);
 if(target.username||target.password||target.hash||!(target.protocol==="https:"||(target.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(target.hostname))))throw Error("dispatch relay unavailable");
 return async (op,fields={})=>{
  const response=await fetcher(target,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"dispatchTaskHost",args:{token,op,...fields}}),redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("dispatch relay rejected");
  return response.json();
 };
}
export const dispatchDeadlineMs=30*60*1000;
export function runProcess({argv,input,env,onSpawn,shouldStop,deadline=Date.now()+dispatchDeadlineMs}){
 return new Promise(resolve=>{
  const child=spawn(argv[0],argv.slice(1),{env,detached:true,stdio:["pipe","pipe","ignore"]});
  let output="",reason="",closed=false,polling=false;
  const stop=why=>{if(closed||reason)return;reason=why;try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}};
  const timer=setTimeout(()=>stop("timeout"),Math.max(1,deadline-Date.now()));
  const poll=setInterval(async()=>{if(polling||closed||reason)return;polling=true;try{if(await shouldStop())stop("stopped");}catch{stop("failed");}finally{polling=false;}},2000);
  child.stdout.on("data",c=>{if(output.length<10000)output=(output+c.toString()).slice(0,10000);});
  child.stdin.on("error",()=>{});
  let started=Promise.resolve();
  child.once("spawn",()=>{started=Promise.resolve().then(()=>onSpawn(child.pid)).then(()=>{if(!reason&&!closed)child.stdin.end(input);}).catch(()=>{if(closed)reason=reason||"failed";else stop("failed");});});
  child.once("error",()=>{reason=reason||"failed";});
  child.once("close",async code=>{closed=true;clearTimeout(timer);clearInterval(poll);await started;resolve({reason:reason||(code===0&&output.trim()?"done":"failed"),output:output.trim()});});
 });
}
export function createDispatchWorker({relay,bridge,env=process.env,log=console,runner=runProcess}){
 const running=new Map();let polling=false,shutdown=false;
 const change=(row,op,extra={})=>relay(op,{id:row.id,revision:row.revision,...extra});
 async function current(id){return (await relay("read",{id})).task;}
 async function finish(id,out){
  const row=await current(id);
  if(row.state==="stopping")return change(row,"stopped");
  if(!["starting","running"].includes(row.state))return;
  const op=out.reason==="done"&&row.state==="running"?"finish":out.reason==="timeout"?"timeout":"fail";
  return change(row,op,op==="finish"?{result:out.output}:op==="fail"?{result:"这次执行没成功，可能是工具没启动或连接中断。可以重试。"}:{});
 }
 async function execute(row){
  let lease,heartbeat,lost=false,claimed=false;
  try{
   row=(await change(row,"claim")).task;claimed=true;
   const key="ROUND_TABLE_CLI_"+row.memberId.toUpperCase().replaceAll("-","_");
   const argv=configuredArgv(key,env);
   const childEnv={...memberEnv(env),AI_TEAM_MEMBER:row.memberId};
   if((await current(row.id)).state==="stopping"){await finish(row.id,{reason:"stopped"});return;}
   const out=await runner({argv,env:childEnv,input:"你收到一项小叽已预检的独立任务。仅做明确范围内的工作，不再唤醒其他成员；需要额外风险操作就先报告，不自行执行。完成时直接输出交差结果。\n"+row.brief,shouldStop:async()=>shutdown||lost||(await current(row.id)).state==="stopping",onSpawn:async pid=>{
    const latest=await current(row.id);if(latest.state!=="starting")throw Error("task stopped before launch");
    const started=bridge.handleEvent({type:"lease.start",source:"cli",member:row.memberId,pid,title:"别墅派活 "+row.id});
    if(!started.ok||!started.lease_id)throw Error("lease refused");lease=started.lease_id;
    heartbeat=setInterval(()=>{if(!bridge.handleEvent({type:"lease.heartbeat",lease_id:lease}).ok)lost=true;},60000);heartbeat.unref();
    await change(latest,"started");
   }});
   await finish(row.id,out);
  }catch{if(claimed)try{await finish(row.id,{reason:"failed"});}catch{log.warn("dispatch receipt unavailable",row.id);}}
  finally{clearInterval(heartbeat);if(lease)bridge.handleEvent({type:"lease.end",lease_id:lease,reason:"pid-gone"});}
 }
 async function tick(){
  if(polling||shutdown)return;polling=true;
  try{
   const {tasks}=await relay("list");
   // Host must supply preflight first; only approved ready jobs can run.
   for(const row of [...tasks].reverse()){
    if(row.state!=="ready"||LOCAL_QUEUE_MEMBERS.includes(row.memberId)||running.has(row.memberId))continue;
    if(bridge.snapshot()[row.memberId]?.status==="working")continue;
    const p=execute(row).finally(()=>running.delete(row.memberId));running.set(row.memberId,p);
   }
  }catch{log.warn("dispatch queue temporarily unavailable");}finally{polling=false;}
 }
 return {tick,stop(){shutdown=true;return Promise.allSettled([...running.values()]);}};
}
