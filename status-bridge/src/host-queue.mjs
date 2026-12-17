// OPEN archives are the queue; claims are local coordination, not state transitions.
import {randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile,unlink,readdir} from "node:fs/promises";
import {join} from "node:path";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
const fail=(message,status)=>Object.assign(Error(message),{status});
const kindOf=id=>/^[PS]-[0-9a-f]{12}$/.test(id??"")?"project":/^[DV]-[0-9a-f]{12}$/.test(id??"")?"debate":null;
const privacyOf=id=>/^[SV]-/.test(id)?"private":"public";
export function createHostQueue({project,debate,dispatch,dir,env=process.env}){
  if(!dir)throw Error("host queue directory required");
  let tail=Promise.resolve();
  const serialize=fn=>{const task=tail.then(fn);tail=task.catch(()=>{});return task;};
  const bridge=(kind,op,args,token)=>(kind==="project"?project:debate)(op,{author:"chii",...args},token);
  return async function call(op,args,token){
    authenticateProjectActor("chii",token,env);
    if(args.author!=="chii")throw fail("host only",403);
    return serialize(async()=>{
      await mkdir(dir,{recursive:true,mode:0o700});
      if(op==="poll"){
        const claims=new Set(await readdir(dir));
        const sources=["project","debate"].flatMap(kind=>["public","private"].map(privacy=>({kind,privacy})));
        const results=await Promise.allSettled(sources.map(async ({kind,privacy})=>{
          const rows=await bridge(kind,"list",{privacy},token);
          return rows.filter(x=>(kind==="debate"?x.state!=="DONE":x.state==="OPEN")&&kindOf(x.id)===kind&&privacyOf(x.id)===privacy&&(kind==="debate"||!claims.has(x.id+".json")))
            .map(({id,createdAt})=>({id,createdAt,kind,privacy}));
        }));
        let dispatchTasks=[],dispatchUnavailable=false;
        if(dispatch)try{dispatchTasks=(await dispatch("list")).tasks.filter(t=>["queued","web_wait","stopping"].includes(t.state));}catch{dispatchUnavailable=true;}
        return {dispatchTasks,dispatchUnavailable,items:results.flatMap(x=>x.status==="fulfilled"?x.value:[]).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))||a.id.localeCompare(b.id)),unavailable:sources.filter((_,i)=>results[i].status==="rejected")};
      }
      const id=args.id,kind=kindOf(id);
      if(!kind)throw fail("invalid queue id",400);
      const path=join(dir,id+".json");
      if(op==="claim"){
        const privacy=privacyOf(id),rows=await bridge(kind,"list",{privacy},token);
        if(!rows.some(x=>x.id===id&&x.state==="OPEN"&&x.privacy===privacy))throw fail("archive is not OPEN",409);
        const claim={id,kind,privacy,claimId:randomUUID()};
        try{await writeFile(path,JSON.stringify(claim),{flag:"wx",mode:0o600});}catch(e){if(e.code==="EEXIST")throw fail("already claimed",409);throw e;}
        return claim;
      }
      if(op==="release"){
        let claim;try{claim=JSON.parse(await readFile(path,"utf8"));}catch(e){if(e.code==="ENOENT")throw fail("claim not found",404);throw e;}
        if(typeof args.claimId!=="string"||claim.claimId!==args.claimId)throw fail("claim mismatch",403);
        await unlink(path);return {released:true};
      }
      throw fail("unknown queue operation",404);
    });
  };
}
