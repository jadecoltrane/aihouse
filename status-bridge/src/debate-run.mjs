// Host-only explicit runner, no autonomous wake, no agent-to-agent call.
import {spawn} from "node:child_process";
import {configuredArgv,memberEnv} from "./member-adapter.mjs";
import {hostWebSlot} from "./web-slot.mjs";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
const BASE=process.env.BRIDGE_URL||"http://127.0.0.1:18790";
const token=process.env.ROUND_TABLE_MEMBER_TOKEN;
const [id]=process.argv.slice(2);
async function post(path,payload,auth=false){
  const res=await fetch(BASE+path,{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:"Bearer "+token}:{})},body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
  const out=await res.json();if(!res.ok||out.ok===false)throw Error(out.error||"debate request refused");return out;
}
const change=payload=>post("/room/debates/submit",{author:"chii",id,payload},true);
const read=()=>post("/room/debates/read",{author:"chii",id},true);
const event=(type,fields)=>post("/event",{type,dispatch_token:token,...fields});
async function startLease(source,member,turn){
  const {lease_id}=await event("lease.start",{source,member,debate_id:id,turn_id:turn});
  let lost=false;
  const timer=setInterval(()=>event("lease.heartbeat",{lease_id}).catch(()=>{lost=true;}),60000);
  timer.unref();
  return {lost:()=>lost,async end(){clearInterval(timer);await event("lease.end",{lease_id,reason:"ended"});}};
}
function adapter(member,channel){
  const name=member.toUpperCase().replaceAll("-","_"),key="DEBATE_ADAPTER_"+name+(member==="gemini"?"_"+channel.toUpperCase():"");
  return configuredArgv(key);
}
function invoke(argv,grant,lease,host){
  return new Promise((resolve,reject)=>{
    const env=memberEnv();
    const child=spawn(argv[0],argv.slice(1),{stdio:["pipe","pipe","ignore"],env,detached:true});
    let output="",failed=false,done=false;
    const kill=()=>{if(done)return;failed=true;try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}};
    const timer=setTimeout(kill,Math.max(1,grant.deadline-Date.now()));
    const monitor=setInterval(()=>{if(lease.lost()||host.lost())kill();},1000);
    const stop=()=>kill();
    process.once("SIGINT",stop);process.once("SIGTERM",stop);
    function cleanup(){done=true;clearTimeout(timer);clearInterval(monitor);process.removeListener("SIGINT",stop);process.removeListener("SIGTERM",stop);}
    child.stdout.on("data",c=>{output+=c;if(Buffer.byteLength(output)>12000)kill();});
    child.stdin.on("error",()=>{});
    // Transport metadata is not model input; adapters feed exactly modelPrompt.
    child.stdin.end(JSON.stringify({modelPrompt:JSON.stringify(grant.packet),inputCap:grant.inputCap,maxOutputTokens:grant.maxOutputTokens,deadline:grant.deadline,mode:grant.claim?"summary":"turn"}));
    child.once("error",e=>{cleanup();reject(e);});
    child.once("close",code=>{cleanup();if(failed||code!==0)return reject(Error("adapter failed or timed out"));try{resolve(JSON.parse(output));}catch{reject(Error("invalid adapter JSON"));}});
  });
}
async function main(){
  authenticateProjectActor("chii",token);
  if(!/^[DV]-[0-9a-f]{12}$/.test(id??""))throw Error("usage: debate-run.mjs <debate id>");
  const d=await read();if(d.state==="DONE")return;
  const slot=d.privacy==="public"&&d.participants.includes("gpt-chat")&&process.env.ROOM_DISPATCH_WEB_SLOT==="1"?hostWebSlot():null;
  if(d.state!=="SUMMARIZING"){
    if(slot)await slot.preflight();
    // Fail before consuming any budget if a required adapter is absent.
    for(const member of new Set([...d.participants,"grok"]))if(!(slot&&member==="gpt-chat"))adapter(member,member==="gemini"?d.geminiChannel:member==="gpt-chat"?"web":"cli");
  }
  const host=await startLease("debate-host","chii");
  try{
    if(d.active_speaker){await change({op:"recover"});}
    while(!host.lost()){
      const grant=await change({op:"next"});
      if(grant.state==="SUMMARIZING")break;
      let speaker;
      try{
        const useSlot=slot&&grant.member==="gpt-chat";
        const argv=useSlot?null:adapter(grant.member,grant.channel);
        speaker=await startLease("debate-speaker",grant.member,grant.turn_id);
        let out;
        try{out=useSlot?await slot.dispatch({id,privacy:"public",packet:{kind:"debate",modelPrompt:JSON.stringify(grant.packet),inputCap:grant.inputCap,maxOutputTokens:grant.maxOutputTokens,deadline:grant.deadline,mode:"turn"},deadline:grant.deadline},{shouldStop:()=>speaker.lost()||host.lost()}):await invoke(argv,grant,speaker,host);}
        catch{out=null;}
        if(out&&typeof out==="object"&&!Array.isArray(out))await change({...out,op:"land",member:grant.member,turn_id:grant.turn_id});
        else await change({op:"timeout",member:grant.member,turn_id:grant.turn_id,failed:true});
      }catch(e){
        // Do not issue another turn if persistence or lease release was uncertain.
        if(!speaker){await change({op:"timeout",member:grant.member,turn_id:grant.turn_id,failed:true});}
        throw e;
      }finally{if(speaker){try{await speaker.end();}catch(e){if(Date.now()<grant.deadline||!/unknown.*lease/.test(e.message))throw e;}}}
    }
    if(host.lost())throw Error("host lease lost");
    const claim=await change({op:"summary_claim"});
    if(claim.fallback){await change({op:"summary"});return;}
    try{
      const argv=adapter("chii","cli");
      const out=await invoke(argv,claim,host,host);
      await change({op:"summary",claim:claim.claim,summary:out.summary,usage:out.usage});
    }catch{await change({op:"summary",claim:claim.claim});}
  }finally{await host.end();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
