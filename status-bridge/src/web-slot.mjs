// Public-only, encrypted host -> GPT Chat mailbox. Never handles S-/V- archives.
import {randomUUID,randomBytes,createHash,createPublicKey,sign,verify} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
import {publicPem,sealWebProject,openWebProject} from "../../server/src/web-project-envelope.mjs";
const ROOT="https://api.github.com/repos/jadecoltrane/aihouse/contents/room/dispatch/gpt-chat/";
const archiveId=id=>typeof id==="string"&&/^[PD]-[0-9a-f]{12}$/.test(id);
const uuid=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
const digest=x=>createHash("sha256").update(x).digest("hex");
const fail=message=>{throw Error(message);};
function rsaPublic(pem){
  const key=createPublicKey(pem);
  if(key.asymmetricKeyType!=="rsa"||(key.asymmetricKeyDetails?.modulusLength??0)<2048)fail("RSA public key >=2048 required");
  return key.export({type:"spki",format:"pem"}).toString();
}
function signed(value,privateKey){return {...value,signature:sign("sha256",Buffer.from(JSON.stringify(value)),privateKey).toString("base64")};}
function verified(req,hostPublic){
  if(!object(req)||!uuid(req.id)||!archiveId(req.projectId)||!Number.isSafeInteger(req.deadline)||typeof req.signature!=="string"||JSON.stringify(req).length>16000)fail("invalid web dispatch request");
  const {signature,...unsigned}=req;
  if(!verify("sha256",Buffer.from(JSON.stringify(unsigned)),hostPublic,Buffer.from(signature,"base64")))fail("web dispatch signature rejected");
  return req;
}
export function createGitSlot({token=process.env.ROOM_GITHUB_TOKEN,fetcher=fetch}={}){
  if(!token)fail("ROOM_GITHUB_TOKEN required for web slot");
  async function api(name,method,body){
    if(!["request","result"].includes(name))fail("invalid slot");
    const r=await fetcher(ROOT+name+".json"+(method==="GET"?"?ref=room-journal":""),{method,headers:{accept:"application/vnd.github+json",authorization:"Bearer "+token,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(15000)});
    if(method==="GET"&&r.status===404)return null;
    if(!r.ok)fail("web slot HTTP "+r.status);
    return r.json();
  }
  return {
    async read(name){const f=await api(name,"GET");return f?{sha:f.sha,value:JSON.parse(Buffer.from(f.content,"base64").toString("utf8"))}:{sha:null,value:null};},
    async write(name,value,sha){await api(name,"PUT",{branch:"room-journal",message:"dispatch: update encrypted web slot",content:Buffer.from(JSON.stringify(value)+"\n").toString("base64"),...(sha?{sha}:{})});}
  };
}
export function createWebHost({store,privateKey,recipientPublic,now=Date.now,delay=sleep}){
  const hostPublic=publicPem(privateKey),recipient=rsaPublic(recipientPublic);
  if(hostPublic===recipient)fail("web host and recipient keys must differ");
  async function preflight(){
    const req=await store.read("request");
    if(req.value){
      const q=verified(req.value,hostPublic);
      if(!q.cancelled&&!q.completed&&q.deadline>now())fail("web dispatch slot busy");
    }
    return req.sha;
  }
  async function acknowledge(request){
    const current=await store.read("request");
    if(current.value?.id!==request.id)fail("web request changed before acknowledgement");
    const {signature,...unsigned}=verified(current.value,hostPublic);
    if(unsigned.cancelled||unsigned.deadline<=now())fail("web request no longer active");
    await store.write("request",signed({...unsigned,completed:true},privateKey),current.sha);
  }
  async function cancel(request){
    const current=await store.read("request");
    if(current.value?.id!==request.id)return;
    const {signature,...unsigned}=verified(current.value,hostPublic);
    if(!unsigned.cancelled&&!unsigned.completed)await store.write("request",signed({...unsigned,cancelled:true},privateKey),current.sha);
  }
  async function dispatch({id,privacy,packet,deadline},{shouldStop=()=>false,onAccepted=async()=>{}}={}){
    if(privacy!=="public"||!archiveId(id))fail("private archive prohibited in Git dispatch");
    if(!object(packet)||!Number.isSafeInteger(deadline)||deadline<=now()||deadline-now()>3*3600000)fail("invalid web task or deadline");
    const sha=await preflight(),requestId=randomUUID(),nonce=randomBytes(32).toString("hex");
    const request=signed({...sealWebProject({id:requestId,projectId:id,payload:{packet,nonce}},recipient),deadline},privateKey);
    if(JSON.stringify(request).length>16000)fail("web dispatch packet too large");
    await store.write("request",request,sha);
    let accepted=false,done=false,stopped=false;
    const stop=()=>{stopped=true;};
    const abort=()=>stopped||shouldStop();
    process.on("SIGINT",stop);process.on("SIGTERM",stop);
    try{
      while(now()<deadline&&!abort()){
        const {value:r}=await store.read("result");
        if(r?.id===requestId){
          if(r.projectId!==id||!["accepted","done"].includes(r.status))fail("invalid web result identity");
          const out=openWebProject(r,privateKey);
          if(out.nonce!==nonce||out.status!==r.status)fail("web result rejected");
          if(now()>=deadline||abort())break;
          if(r.status==="done"){
            if(!object(out.result))fail("invalid web reply");
            await acknowledge(request);
            done=true;return out.result;
          }
          if(!accepted){accepted=true;await onAccepted();}
        }
        await delay(Math.min(2000,Math.max(1,deadline-now())));
      }
      fail("web dispatch expired or cancelled");
    }finally{
      process.removeListener("SIGINT",stop);process.removeListener("SIGTERM",stop);
      if(!done){try{await cancel(request);}catch{/* worker must fail closed on unavailable status; deadline still applies */}}
    }
  }
  return {preflight,dispatch};
}
export function createWebWorker({store,privateKey,hostPublic,now=Date.now}){
  const recipient=publicPem(privateKey),host=rsaPublic(hostPublic);
  if(recipient===host)fail("web host and recipient keys must differ");
  async function active(){
    const [req,res]=await Promise.all([store.read("request"),store.read("result")]);
    if(!req.value)return null;
    const q=verified(req.value,host);
    if(q.cancelled||q.completed||q.deadline<=now())return null;
    return {q,res};
  }
  function unpack(q){
    const v=openWebProject(q,privateKey);
    if(!object(v.packet)||typeof v.nonce!=="string"||!/^[a-f0-9]{64}$/.test(v.nonce))fail("invalid web task payload");
    return v;
  }
  function result(q,nonce,status,claimHash,data){
    return {...sealWebProject({id:q.id,projectId:q.projectId,payload:{nonce,status,...data}},host),status,claimHash};
  }
  async function take(){
    const current=await active();
    if(!current||current.res.value?.id===current.q.id)return null;
    const {q,res}=current,{packet,nonce}=unpack(q),claim=randomBytes(32).toString("hex");
    await store.write("result",result(q,nonce,"accepted",digest(claim),{}),res.sha);
    return {id:q.id,archiveId:q.projectId,deadline:q.deadline,claim,packet};
  }
  async function claimed(id,claim){
    if(!uuid(id)||typeof claim!=="string"||!/^[a-f0-9]{64}$/.test(claim))return null;
    const current=await active();
    if(!current||current.q.id!==id||current.res.value?.id!==id||current.res.value.status!=="accepted"||current.res.value.claimHash!==digest(claim))return null;
    return current;
  }
  async function status(id,claim){return {active:!!await claimed(id,claim)};}
  async function reply(id,claim,output){
    if(!object(output))fail("web reply must be an object");
    const current=await claimed(id,claim);
    if(!current)fail("web dispatch no longer active");
    const {q,res}=current,{nonce}=unpack(q);
    const envelope=result(q,nonce,"done",digest(claim),{result:output});
    if(JSON.stringify(envelope).length>16000)fail("web reply too large");
    await store.write("result",envelope,res.sha);
    return {submitted:true};
  }
  return {take,status,reply};
}
export function hostWebSlot(env=process.env){
  return createWebHost({store:createGitSlot({token:env.ROOM_GITHUB_TOKEN}),privateKey:env.ROOM_DISPATCH_HOST_PRIVATE_KEY,recipientPublic:env.ROOM_DISPATCH_GPT_CHAT_PUBLIC_KEY});
}
export function workerWebSlot(env=process.env){
  return createWebWorker({store:createGitSlot({token:env.ROOM_GITHUB_TOKEN}),privateKey:env.ROOM_DISPATCH_GPT_CHAT_PRIVATE_KEY,hostPublic:env.ROOM_DISPATCH_HOST_PUBLIC_KEY});
}
