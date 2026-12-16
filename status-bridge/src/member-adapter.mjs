// Transport only. No archive mutations or wake side effects.
import {spawn} from "node:child_process";
export function configuredArgv(key,env=process.env){
  let argv;try{argv=JSON.parse(env[key]??"null");}catch{throw Error("configure "+key);}
  if(!Array.isArray(argv)||!argv.length||argv.some(x=>typeof x!=="string"||!x||x.includes("\0")))throw Error("configure "+key);
  return argv;
}
export function memberEnv(env=process.env){
  return Object.fromEntries(Object.entries(env).filter(([k])=>!(/^(ROUND_TABLE_|DEBATE_ADAPTER_|ROOM_DISPATCH_|ROOM_GITHUB_TOKEN$|ROOM_MEMBER$|AI_PARENT_LEASE_ID$)/.test(k))));
}
export function journalVisitInstruction(id,env=process.env){
  if(/^S-[0-9a-f]{12}$/.test(id??""))return "";
  if(env.ROOM_DISPATCH_JOURNAL_VISIT==="0")return "";
  return /^P-[0-9a-f]{12}$/.test(id)?" 干完有感触可顺手 room_post 留一句 ≤220 字手账（非私密、不强求），不想写直接结束或 room_pass。":"";
}

/** Same dispatch(task, options) transport shape as the web mailbox.
 * JSON mode collects a bounded structured reply; MCP mode waits for the
 * transparent wrapper, then the caller verifies the committed opinion.
 */
export function createCliAdapter({argv,env=memberEnv(),mode="json",cwd}){
  if(!Array.isArray(argv)||!argv.length||argv.some(x=>typeof x!=="string"||!x||x.includes("\0"))||!["json","mcp"].includes(mode))throw Error("invalid CLI adapter");
  return {dispatch({packet,deadline},{shouldStop=()=>false}={}){
    if((mode==="json"||deadline!==undefined)&&(!Number.isFinite(deadline)||deadline<=Date.now()))return Promise.reject(Error("adapter deadline expired"));
    if(shouldStop())return Promise.reject(Error("adapter stopped"));
    const input=mode==="json"?JSON.stringify(packet):packet;
    if(typeof input!=="string")return Promise.reject(Error("invalid adapter packet"));
    return new Promise((resolve,reject)=>{
      const child=spawn(argv[0],argv.slice(1),{stdio:mode==="json"?["pipe","pipe","ignore"]:["pipe","inherit","inherit"],env,cwd,detached:true});
      let chunks=[],size=0,failed=false,done=false;
      const stop=()=>{if(done||failed)return;failed=true;try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}};
      const timer=deadline===undefined?undefined:setTimeout(stop,Math.max(1,deadline-Date.now()));
      const monitor=setInterval(()=>{if(shouldStop())stop();},1000);
      process.once("SIGINT",stop);process.once("SIGTERM",stop);
      function cleanup(){done=true;clearTimeout(timer);clearInterval(monitor);process.removeListener("SIGINT",stop);process.removeListener("SIGTERM",stop);}
      child.stdout?.on("data",c=>{size+=c.length;if(size>12000)stop();else chunks.push(c);});
      child.stdin.on("error",()=>{});child.stdin.end(input);
      child.once("error",()=>{cleanup();reject(Error("adapter failed to start"));});
      child.once("close",code=>{
        cleanup();if(failed||code!==0)return reject(Error("adapter failed or timed out; budget unchanged"));
        if(mode==="mcp")return resolve({exitCode:0});
        try{const value=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!value||typeof value!=="object"||Array.isArray(value))throw Error();resolve(value);}catch{reject(Error("invalid adapter JSON"));}
      });
    });
  }};
}
