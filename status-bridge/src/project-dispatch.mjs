// Explicit host-only runner. No polling, auto-reply or agent-to-agent wake.
import { spawn } from "node:child_process";
import { configuredArgv,memberEnv,journalVisitInstruction } from "./member-adapter.mjs";
import {hostWebSlot} from "./web-slot.mjs";
import { fileURLToPath } from "node:url";
import { authenticateProjectActor } from "../../server/src/project-auth.mjs";
const url=process.env.BRIDGE_URL||"http://127.0.0.1:18790";
const [id,target="auto",roundText="1",prompt]=process.argv.slice(2);
const token=process.env.ROUND_TABLE_MEMBER_TOKEN;
async function call(operation,payload,author="chii",credential=token){
  const res=await fetch(url+"/room/projects/"+operation,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+credential},body:JSON.stringify({author,id,payload}),signal:AbortSignal.timeout(60000)});
  const result=await res.json();if(!res.ok)throw Error(result.error||"project operation refused");return result;
}
function localConfig(member){
  const name=member.toUpperCase().replaceAll("-","_"),argv=configuredArgv("ROUND_TABLE_CLI_"+name);
  const memberToken=process.env["ROUND_TABLE_TOKEN_"+name];
  if(!memberToken)throw Error("configure "+member+" CLI and token before dispatch");
  authenticateProjectActor(member,memberToken);
  return {argv,memberToken};
}
async function dispatch(member,round,challenge){
  const {argv,memberToken}=localConfig(member);
  // Reserve before spawning. No retries on failed spawn (quota stays charged).
  const result=await call("submit",{op:"dispatch",member,round,prompt:challenge});
  const env={...memberEnv(),ROOM_MEMBER:member,ROUND_TABLE_MEMBER_TOKEN:memberToken,ROUND_TABLE_DISPATCH_TICKET:result.ticket,ROUND_TABLE_DISPATCH_ID:id,ROUND_TABLE_DISPATCH_ROUND:String(round)};
  const wrapper=fileURLToPath(new URL("../bin/bridge-exec",import.meta.url));
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[wrapper,"--as",member,"--title",result.task,"--",...argv],{stdio:["pipe","inherit","inherit"],env});
    child.stdin.on("error",()=>{});
    child.stdin.end("圆桌任务 "+id+" 第 "+round+" 轮。先调用 project_read 获取本人可见材料；只按自己的角色独立作答。调用 project_submit: op=opinion, id="+id+", round="+round+"，MCP 自动携带本次票据，填写 stance/evidence/risk，合计不超过 "+(round===1?250:150)+" 字。禁止查看 Git 原始盲投、互唤、代写。完成即退出。"+journalVisitInstruction(id));
    child.on("error",reject);child.on("exit",code=>code===0?resolve():reject(Error(member+" CLI failed; budget charged")));
  });
  await verifyOpinion(member,round);
}
async function verifyOpinion(member,round){
  const p=await call("read");
  if(!p.meta.timeline.some(e=>e.kind==="opinion_submitted"&&e.member===member&&e.round===round))throw Error(member+" exited without committed opinion; budget charged");
}
async function dispatchWebSlot(round,challenge){
  const slot=hostWebSlot(),member="gpt-chat",credential=process.env.ROUND_TABLE_TOKEN_GPT_CHAT;
  authenticateProjectActor(member,credential);
  await slot.preflight();
  const {ticket,task}=await call("submit",{op:"dispatch",member,round,prompt:challenge});
  const view=await call("read",undefined,member,credential);
  let lease,timer,lost=false;
  async function event(type,fields){
    const r=await fetch(url+"/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type,source:"web-dispatch",dispatch_token:token,...fields}),signal:AbortSignal.timeout(5000)});
    const out=await r.json();if(!r.ok||!out.ok)throw Error("web dispatch lease refused");return out;
  }
  try{
    const reply=await slot.dispatch({id,privacy:"public",packet:{kind:"project",round,view,instruction:"独立作答，只返回 JSON stance/evidence/risk，合计不超过 "+(round===1?250:150)+" 字；不要互唤、查看原始盲投或执行其他任务。"},deadline:Date.now()+3*3600000-1000},{
      shouldStop:()=>lost,
      async onAccepted(){const out=await event("lease.start",{member,title:task});lease=out.lease_id;timer=setInterval(()=>event("lease.heartbeat",{lease_id:lease}).catch(()=>{lost=true;}),60000);timer.unref();}
    });
    await call("submit",{op:"opinion",round,ticket,stance:reply.stance,evidence:reply.evidence,risk:reply.risk,channel:"web"},member,credential);
    await verifyOpinion(member,round);
  }finally{clearInterval(timer);if(lease){try{await event("lease.end",{lease_id:lease,reason:"ended"});}catch{/* TTL releases the lease */}}}
}
async function dispatchWeb(round,challenge){
  if(id.startsWith("P-")&&process.env.ROOM_DISPATCH_WEB_SLOT==="1")return dispatchWebSlot(round,challenge);
  const argv=configuredArgv("ROUND_TABLE_WEB_GPT_CHAT_ADAPTER");
  const {ticket,task}=await call("submit",{op:"dispatch",member:"gpt-chat",round,prompt:challenge});
  const wrapper=fileURLToPath(new URL("./web-dispatch.mjs",import.meta.url));
  // Actual web adapter receives its ticket via stdin; status lease title contains no private prompt.
  const env={...memberEnv(),ROUND_TABLE_MEMBER_TOKEN:token};
  const child=spawn(process.execPath,[wrapper,"run","gpt-chat",task,"--",...argv],{stdio:["pipe","inherit","inherit"],env});
  child.stdin.on("error",()=>{});
  child.stdin.end(JSON.stringify({projectId:id,round,ticket,privacy:id.startsWith("S-")?"private":"public",member:"gpt-chat"}));
  await new Promise((resolve,reject)=>{child.once("error",reject);child.once("exit",code=>code===0?resolve():reject(Error("web adapter failed; budget charged")));});
  await verifyOpinion("gpt-chat",round);
}
async function main(){
  authenticateProjectActor("chii",token);
  if(!/^[PS]-[0-9a-f]{12}$/.test(id??"")||!["auto","gemini","grok","gpt-astra","gpt-chat"].includes(target)||!["1","2"].includes(roundText))throw Error("usage: node project-dispatch.mjs <id> [auto|gemini|grok|gpt-astra|gpt-chat] [1|2] [non-sensitive challenge]");
  if(target!=="auto"){
    if(id.startsWith("S-")&&roundText==="2"){
      if(prompt!==undefined)throw Error("private challenge must use stdin, not argv");
      let challenge="";for await(const chunk of process.stdin){challenge+=chunk;if(challenge.length>600)throw Error("challenge too long");}
      return target==="gpt-chat"?dispatchWeb(2,challenge.trim()):dispatch(target,2,challenge.trim());
    }
    return target==="gpt-chat"?dispatchWeb(Number(roundText),prompt):dispatch(target,Number(roundText),prompt);
  }
  if(roundText!=="1")throw Error("auto is first round only");
  let p=await call("read");
  if(p.meta.state==="OPEN"){
    const requested=p.meta.requested;
    if(requested.some(a=>a==="gpt-chat"||a==="gpt-astra"))throw Error("host must plan explicitly before dispatch when GPT is named (private brief if needed)");
    await call("submit",{op:"plan",...(requested.length?{participants:requested}:{})});p=await call("read");
  }
  if(p.meta.state!=="OPINIONS")throw Error("project not collecting opinions");
  const pending=p.meta.participants.filter(a=>["gemini","grok"].includes(a)&&!p.meta.budget.tickets.some(t=>t.member===a&&t.round===1));
  pending.forEach(localConfig);
  const results=await Promise.allSettled(pending.map(a=>dispatch(a,1)));
  if(results.some(x=>x.status==="rejected"))throw Error("one or more local dispatches failed; inspect project budget");
  if(p.meta.participants.includes("gpt-chat"))console.log("GPT Chat requires explicit web dispatch; not automatically launched");
  if(p.meta.participants.includes("gpt-astra"))console.log("GPT Astra requires explicit local hard-task dispatch");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
