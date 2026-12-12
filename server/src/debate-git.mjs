// Public debate archive, isolated root. Entire active record sealed to prevent blind-vote bypass.
import {Buffer} from "node:buffer";
import {seal,unseal} from "./projects.mjs";
import {debateIndex} from "./debates.mjs";
const BASE="https://api.github.com/repos/jadecoltrane/aihouse",ROOT="room/debates/",branch="room-journal";
const fail=(m,status=503)=>{throw Object.assign(new Error(m),{status});};
export function createPublicDebateStore({token=process.env.ROOM_GITHUB_TOKEN,secret=process.env.ROUND_TABLE_SEAL_KEY,fetcher=fetch}={}){
  async function call(path,method="GET",body){
    const headers={accept:"application/vnd.github+json","x-github-api-version":"2022-11-28"};
    if(token)headers.authorization="Bearer "+token;
    if(body!==undefined)headers["content-type"]="application/json";
    const r=await fetcher(BASE+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    if(!r.ok)fail("debate archive HTTP "+r.status,[409,422].includes(r.status)?409:r.status===404?404:503);
    return r.json();
  }
  async function head(){const sha=(await call("/git/ref/heads/"+branch)).object.sha;return {sha,tree:(await call("/git/commits/"+sha)).tree.sha};}
  async function file(path,h){const f=await call("/contents/"+ROOT+path+"?ref="+h.sha);return JSON.parse(Buffer.from(f.content,"base64").toString("utf8"));}
  async function load(id,h){
    if(!/^D-[0-9a-f]{12}$/.test(id))fail("public debate id required",404);
    const d=unseal(await file(id+"/record.json",h),secret);
    if(d.privacy!=="public"||d.id!==id)fail("invalid public debate");
    return d;
  }
  function record(d){if(d.privacy!=="public"||!d.id.startsWith("D-"))fail("private debate prohibited",403);return d.state==="DONE"?d:seal(d,secret);}
  async function write(h,files){
    if(!token)fail("ROOM_GITHUB_TOKEN required");
    const tree=await call("/git/trees","POST",{base_tree:h.tree,tree:Object.entries(files).map(([path,value])=>({path:ROOT+path,mode:"100644",type:"blob",content:JSON.stringify(value,null,2)+"\n"}))});
    const c=await call("/git/commits","POST",{message:"debate: update public archive",tree:tree.sha,parents:[h.sha]});
    await call("/git/refs/heads/"+branch,"PATCH",{sha:c.sha,force:false});
  }
  async function transact(fn){for(let i=0;i<4;i++){const h=await head();try{return await fn(h);}catch(e){if(e.status!==409||i===3)throw e;}}}
  return {
    async list(){return (await file("index.json",await head())).debates;},
    async read(id){return load(id,await head());},
    async create(d){return transact(async h=>{
      const index=await file("index.json",h);if(index.debates.some(x=>x.id===d.id))fail("duplicate debate",400);
      index.debates.push(debateIndex(d));await write(h,{"index.json":index,[d.id+"/record.json"]:record(d)});
    });},
    async mutate(id,fn){return transact(async h=>{
      const d=await load(id,h),before=JSON.stringify(d),old=debateIndex(d),result=fn(d);
      if(before===JSON.stringify(d))return result;
      const files={[id+"/record.json"]:record(d)},next=debateIndex(d);
      if(JSON.stringify(old)!==JSON.stringify(next)){const index=await file("index.json",h);index.debates=index.debates.map(x=>x.id===id?next:x);files["index.json"]=index;}
      await write(h,files);return result;
    });}
  };
}
