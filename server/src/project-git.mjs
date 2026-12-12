// Public archive only. Git commits are atomic and non-force, retry on contention
// with the journal branch. Never read or write room.json.
import { Buffer } from "node:buffer";
import { publicFiles,decodePublic,projectIndex,applyProject,readProjectWithAudit,authorizeWebTicket } from "./projects.mjs";
import { publicPem,openWebProject } from "./web-project-envelope.mjs";
const ROOT="room/projects/";
const BASE="https://api.github.com/repos/jadecoltrane/aihouse";
const branch="room-journal";
const fail=(message,status=503)=>{throw Object.assign(new Error(message),{status});};
export function createPublicProjectStore({token=process.env.ROOM_GITHUB_TOKEN,secret=process.env.ROUND_TABLE_SEAL_KEY,fetcher=fetch,webPrivateKey=process.env.ROUND_TABLE_WEB_PRIVATE_KEY}={}){
  let lastWebHead=null,webDrain=null;
  async function call(path,method="GET",body){
    const headers={accept:"application/vnd.github+json","x-github-api-version":"2022-11-28"};
    if(token)headers.authorization="Bearer "+token;
    if(body!==undefined)headers["content-type"]="application/json";
    const r=await fetcher(BASE+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    if(!r.ok)fail("project archive HTTP "+r.status,[409,422].includes(r.status)?409:r.status===404?404:503);
    return r.json();
  }
  async function head(){
    const ref=await call("/git/ref/heads/"+branch);
    const sha=ref.object.sha;
    const c=await call("/git/commits/"+sha);
    return {sha,tree:c.tree.sha};
  }
  async function file(path,sha){
    const f=await call("/contents/"+ROOT+path+"?ref="+sha);
    return JSON.parse(Buffer.from(f.content,"base64").toString("utf8"));
  }
  async function load(id,h){
    if(!/^P-[0-9a-f]{12}$/.test(id))fail("public id required",404);
    const [m,review]=await Promise.all([file(id+"/meta.json",h.sha),file(id+"/review.json",h.sha)]);
    const names=[...new Set(m.timeline.filter(e=>e.kind==="opinion_submitted").map(e=>e.member))];
    const opinions=Object.fromEntries(await Promise.all(names.map(async a=>[a,await file(id+"/opinions/"+a+".json",h.sha)])));
    return decodePublic(m,review,opinions,secret);
  }
  async function write(h,files){
    if(!token)fail("ROOM_GITHUB_TOKEN required");
    const tree=await call("/git/trees","POST",{base_tree:h.tree,tree:Object.entries(files).map(([path,v])=>({path:ROOT+path,mode:"100644",type:"blob",content:JSON.stringify(v,null,2)+"\n"}))});
    const commit=await call("/git/commits","POST",{message:"roundtable: update public project archive",tree:tree.sha,parents:[h.sha]});
    await call("/git/refs/heads/"+branch,"PATCH",{sha:commit.sha,force:false});
  }
  async function transact(fn){
    for(let i=0;i<4;i++){
      const h=await head();
      try{return await fn(h);}catch(e){if(e.status!==409||i===3)throw e;}
    }
  }
  function entries(p,before){
    const next=publicFiles(p,secret),out={};
    for(const [path,v] of Object.entries(next)){
      // Only the submitting member's opinion file changes, except atomic reveal.
      const a=path.startsWith("opinions/")?path.slice(9,-5):null;
      const wasBlind=before&&!before.meta.participants.every(x=>before.opinions[x]?.first);
      const nowBlind=!p.meta.participants.every(x=>p.opinions[x]?.first);
      if(a&&before&&wasBlind===nowBlind&&JSON.stringify(before.opinions[a])===JSON.stringify(p.opinions[a]))continue;
      if(path==="review.json"&&before)continue;
      out[p.meta.id+"/"+path]=v;
    }
    return out;
  }
  async function drainWebChat(){
    if(!token||!webPrivateKey)return;
    if(webDrain)return webDrain;
    webDrain=transact(async h=>{
      if(h.sha===lastWebHead)return;
      const [key,req,receipt]=await Promise.all(["public-key","request","result"].map(n=>file("web-chat/"+n+".json",h.sha)));
      const pem=publicPem(webPrivateKey);
      if(key.pem&&key.pem!==pem)fail("web public key differs; rotate explicitly");
      if(!key.pem){await write(h,{"web-chat/public-key.json":{pem}});return;}
      if(req.id===null||req.id===receipt.id){lastWebHead=h.sha;return;}
      if(typeof req.id!=="string"||!/^[a-f0-9-]{36}$/.test(req.id))return;
      const files={};let result;
      try{
        if(!/^P-[0-9a-f]{12}$/.test(req.projectId??""))fail("only public projects in Git request slot",400);
        let args;try{args=openWebProject(req,webPrivateKey);}catch{fail("invalid sealed project request",400);}
        const p=await load(req.projectId,h),before=structuredClone(p);
        authorizeWebTicket(p,args);
        if(args.op==="read")result={view:readProjectWithAudit(p,"gpt-chat",true)};
        else if(args.op==="opinion"){applyProject(p,"gpt-chat",args);p.meta.revision++;result={submitted:true};}
        else fail("unsupported web project operation",400);
        if(JSON.stringify(p)!==JSON.stringify(before))Object.assign(files,entries(p,before));
      }catch(e){
        if(![400,403,404,409,429].includes(e.status))throw e;
        result={error:e.message,status:e.status};
      }
      files["web-chat/result.json"]={id:req.id,ok:!result.error,...result};
      await write(h,files);
      lastWebHead=h.sha;
    });
    try{await webDrain;}finally{webDrain=null;}
  }
  return {
    drainWebChat,
    async list(){return (await file("index.json",(await head()).sha)).projects;},
    async read(id){return load(id,await head());},
    async create(p){
      if(p.meta.privacy!=="public")fail("private archive prohibited",403);
      // Fail closed before creating anything if future blind writes cannot be sealed.
      if(!/^[0-9a-f]{64}$/i.test(secret??""))fail("ROUND_TABLE_SEAL_KEY required");
      return transact(async h=>{
        const index=await file("index.json",h.sha);
        if(index.projects.some(x=>x.id===p.meta.id))fail("duplicate id",400);
        index.projects.push(projectIndex(p));
        await write(h,{...entries(p),"index.json":index});
      });
    },
    async mutate(id,fn){
      return transact(async h=>{
        const p=await load(id,h),before=structuredClone(p),result=fn(p);
        if(JSON.stringify(before)===JSON.stringify(p))return result;
        const files=entries(p,before),old=projectIndex(before),next=projectIndex(p);
        if(JSON.stringify(old)!==JSON.stringify(next)){
          const index=await file("index.json",h.sha);
          index.projects=index.projects.map(x=>x.id===id?next:x);files["index.json"]=index;
        }
        await write(h,files);return result;
      });
    }
  };
}
