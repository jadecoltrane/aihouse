import {authenticateProjectActor} from "../../server/src/project-auth.mjs";

export function createWorkbenchSync({env=process.env,fetcher=fetch,log=console}={}) {
  const token=env.ROUND_TABLE_TOKEN_CHII;
  authenticateProjectActor("chii",token,env);
  const url=new URL(env.ROUND_TABLE_SPACE_RELAY_URL);
  if(url.username||url.password||url.hash||!(url.protocol==="https:"||
    (url.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(url.hostname))))throw Error("workbench relay unavailable");
  let pending,stopped=false,warned=false;
  async function run(){
    try{
      const response=await fetcher(url,{
        method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({action:"syncWorkbenchHost",args:{token}}),
        redirect:"error",signal:AbortSignal.timeout(45_000),
      });
      if(!response.ok)throw Error("relay rejected");
      const payload=await response.json();
      const value=payload?.data??payload;
      if(typeof value?.ran!=="boolean"||typeof value?.syncDelayed!=="boolean")throw Error("invalid sync receipt");
      warned=false;
      return value;
    }catch{
      if(!warned)log.warn("[workbench] background sync relay unavailable; the workbench can retry explicitly");
      warned=true;
      return null;
    }
  }
  return {tick(){
    if(stopped)return;
    if(!pending)pending=run().finally(()=>{pending=undefined;});
    return pending;
  },stop(){stopped=true;return pending;}};
}
