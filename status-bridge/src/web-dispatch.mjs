import { spawn } from "node:child_process";
const BASE=process.env.BRIDGE_URL||"http://127.0.0.1:18790";
const token=process.env.ROUND_TABLE_MEMBER_TOKEN;
async function event(type,fields){
  if(!token)throw Error("host credential required");
  const res=await fetch(BASE+"/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type,source:"web-dispatch",dispatch_token:token,...fields}),signal:AbortSignal.timeout(5000)});
  const out=await res.json();
  if(!res.ok||!out.ok)throw Error(out.error||"bridge refused web lease");
  return out;
}
const [op,memberOrLease,title,...rest]=process.argv.slice(2);
async function main(){
  if(op==="start"){const out=await event("lease.start",{member:memberOrLease,title});console.log(out.lease_id);return;}
  if(op==="heartbeat"||op==="end"){await event("lease."+op,{lease_id:memberOrLease,reason:"ended"});return;}
  if(op!=="run"||rest[0]!=="--"||!rest[1])throw Error("usage: web-dispatch.mjs start <gpt-chat|gemini> <safe title> | heartbeat/end <id> | run <member> <safe title> -- <blocking adapter> [args]");
  // Use only an adapter that returns on actual reply/failure, not one that merely opens a browser.
  const {lease_id}=await event("lease.start",{member:memberOrLease,title});
  const env={...process.env};delete env.ROUND_TABLE_MEMBER_TOKEN;
  for(const k of Object.keys(env))if(/^ROUND_TABLE_TOKEN_|^ROUND_TABLE_SEAL_KEY$|^ROUND_TABLE_WEB_PRIVATE_KEY$|^ROOM_GITHUB_TOKEN$/.test(k))delete env[k];
  let child, timer, cap, lost=false;
  const stop=()=>{lost=true;clearInterval(timer);child?.kill("SIGTERM");setTimeout(()=>child?.kill("SIGKILL"),5000).unref();};
  try{
    child=spawn(rest[1],rest.slice(2),{stdio:"inherit",env});
    timer=setInterval(()=>event("lease.heartbeat",{lease_id}).catch(()=>{stop();}),60000);
    cap=setTimeout(stop,3*3600000);
    process.once("SIGINT",stop);process.once("SIGTERM",stop);
    const code=await new Promise((resolve,reject)=>{child.once("error",reject);child.once("exit",resolve);});
    process.exitCode=lost?1:(code??1);
  }finally{
    clearInterval(timer);clearTimeout(cap);
    process.removeListener("SIGINT",stop);process.removeListener("SIGTERM",stop);
    try{await event("lease.end",{lease_id,reason:"ended"});}catch{console.error("web lease will expire automatically");}
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
