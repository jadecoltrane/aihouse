// Round table: shared state machine. No room.json, wakeup or lease dependency.
import { randomUUID, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { Buffer } from "node:buffer";
export const STATES = ["OPEN","OPINIONS","DECISION","EXECUTING","REVIEWING","SIGN_OFF","ARCHIVED","PAUSED","CANCELLED"];
export const ROLES = {chii:"主持人",gemini:"策划官 / 默认验收官",grok:"外部情报官","gpt-chat":"日常代码执行官 · 网页 GPT","gpt-astra":"攻坚执行官 · CLI Astra",claude:"预留"};
const MEMBERS = ["gemini","grok","gpt-chat","gpt-astra"];
const HOST = "chii";
const isGPT = a => a==="gpt-chat"||a==="gpt-astra";
const chooseExecutor = difficulty => difficulty==="hard"?"gpt-astra":"gpt-chat";
export function inferCodeDifficulty(question){
  if(/特别难|攻坚|高难|复杂代码|Astra|疑难|hard code/i.test(question))return "hard";
  if(/代码|编程|修复.?bug|开发|重构|typescript|python|javascript|code|coding|bugfix/i.test(question))return "normal";
  return "none";
}
const fail = (message,status=400) => {throw Object.assign(new Error(message),{status});};
const text = (x,max,label) => {
  if(typeof x!=="string"||!x.trim()||Array.from(x.trim()).length>max) fail("invalid "+label+" (max "+max+")");
  return x.trim();
};
const participants = x => {
  if(!Array.isArray(x)||x.length<2||x.length>3||new Set(x).size!==x.length||x.some(a=>!MEMBERS.includes(a))) fail("choose 2–3 active participants");
  return [...x];
};
const stamp = () => new Date().toISOString();
const event = (p,kind,fields={}) => p.meta.timeline.push({at:stamp(),kind,...fields});
const host = a => {if(a!==HOST)fail("host only",403);};
const owner = a => {if(a!=="jade")fail("owner only",403);};
const ticketFor = (p,a,round) => p.meta.budget.tickets.find(t=>t.member===a&&t.round===round);
const ready = p => p.meta.participants.length>=2&&p.meta.participants.every(a=>p.opinions[a]?.first);
const waiting = p => p.meta.budget.tickets.some(t=>t.round===2&&!p.opinions[t.member]?.challenge);
const blind = p => !ready(p);
const clone = x => structuredClone(x);
export const validId = id => typeof id==="string"&&/^[PS]-[0-9a-f]{12}$/.test(id);
export function createProject(args) {
  const privacy=args.privacy;
  if(!["public","private"].includes(privacy))fail("choose archive visibility");
  if(!["listen","execute"].includes(args.type))fail("invalid project type");
  const requested=args.participants==null||(Array.isArray(args.participants)&&args.participants.length===0)?[]:participants(args.participants);
  const id=(privacy==="public"?"P-":"S-")+randomUUID().replaceAll("-","").slice(0,12);
  const p={meta:{id,privacy,question:text(args.question,300,"question"),type:args.type,state:"OPEN",requested,participants:[],roles:ROLES,createdAt:stamp(),revision:0,budget:{limit:4,tickets:[]},timeline:[],card:null,frozen_spec:null,gptBrief:null,codeDifficulty:"none",executor:"gpt-chat"},opinions:{},review:{reviewer:"gemini",evidence:[],status:"reserved"}};
  event(p,"opened");return p;
}
export function projectIndex(p) {
  const m=p.meta;
  return {id:m.id,question:m.question,type:m.type,privacy:m.privacy,state:m.state,createdAt:m.createdAt,participants:m.participants,waitingForJade:m.state==="DECISION"&&!m.frozen_spec};
}
export function projectView(p,actor) {
  const m=p.meta;
  if(actor!=="jade"&&actor!==HOST&&!m.participants.includes(actor))fail("not a participant",403);
  if(isGPT(actor)&&m.privacy==="private"&&!m.gptBrief)fail("private GPT brief not approved",403);
  const locked=blind(p)&&m.state!=="OPEN";
  if(isGPT(actor)&&m.privacy==="private"){
    // GPT gets the explicit sanitized brief only, never raw question, peers, card or review.
    return {meta:{id:m.id,state:m.state,privacy:m.privacy,type:m.type,question:m.gptBrief,roles:ROLES,participants:[actor],budget:{limit:4,tickets:m.budget.tickets.filter(t=>t.member===actor).map(({member,round})=>({member,round}))},timeline:[],card:null,frozen_spec:null,revision:m.revision},opinions:p.opinions[actor]?{[actor]:clone(p.opinions[actor])}:{},review:{reviewer:"gemini",evidence:[],status:"reserved"},blind:locked};
  }
  const result=clone(p);
  // Nobody (including host/owner) sees peers' first-round text before all votes arrive.
  if(locked)result.opinions=result.opinions[actor]?{[actor]:result.opinions[actor]}:{};
  // No ticket secrets in views; dispatch returns only the chosen ticket.
  result.meta.budget.tickets=result.meta.budget.tickets.map(({member,round,at,prompt})=>({member,round,at,prompt}));
  if(actor!==HOST&&actor!=="jade")delete result.meta.gptBrief;
  return {...result,blind:locked};
}
function active(p,state){if(p.meta.state!==state)fail("invalid state: "+p.meta.state,409);}
function opinion(args,max){
  const o={stance:text(args.stance,max,"核心立场"),evidence:text(args.evidence,max,"本视角独有论据"),risk:text(args.risk,max,"最担心的风险")};
  if(args.channel!==undefined){if(!["web","cli"].includes(args.channel))fail("channel must be web or cli");o.channel=args.channel;}
  if(Array.from(o.stance+o.evidence+o.risk).length>max)fail("opinion total exceeds "+max);
  return o;
}
export function applyProject(p,actor,args){
  const m=p.meta;
  switch(args.op){
    case "plan":{
      host(actor);active(p,"OPEN");
      const difficulty=args.codeDifficulty??inferCodeDifficulty(m.question);
      if(!["none","normal","hard"].includes(difficulty))fail("invalid code difficulty");
      m.codeDifficulty=difficulty;
      m.executor=chooseExecutor(difficulty);
      const defaults=difficulty==="none"?["gemini","grok"]:["gemini","grok",m.executor];
      m.participants=participants(args.participants??(m.requested.length?m.requested:defaults));
      if(m.requested.length===0&&difficulty!=="none"&&!m.participants.includes(m.executor))fail("code question requires the selected GPT");
      if(m.requested.length&&m.requested.some(a=>!m.participants.includes(a)))fail("respect Jade's named participants");
      const namedGpts=m.requested.filter(isGPT);if(namedGpts.length===1)m.executor=namedGpts[0];
      if(m.privacy==="private"&&m.participants.some(isGPT))m.gptBrief=text(args.gptBrief,300,"sanitized GPT brief");
      m.state="OPINIONS";event(p,"planned",{participants:m.participants});break;
    }
    case "dispatch":{
      host(actor);active(p,"OPINIONS");
      const member=args.member,round=args.round??1;
      if(!m.participants.includes(member)||![1,2].includes(round))fail("invalid dispatch");
      if(m.budget.tickets.length>=4||ticketFor(p,member,round))fail("wake budget or duplicate dispatch",409);
      if(round===2&&(!ready(p)||m.budget.tickets.some(t=>t.round===2)))fail("challenge requires all blind votes and is limited to one",409);
      if(round===2&&isGPT(member)&&m.privacy==="private")fail("private GPT challenge not supported in phase 1");
      const ticket={id:randomUUID(),member,round,at:stamp(),prompt:round===2?text(args.prompt,150,"challenge"):null};
      m.budget.tickets.push(ticket);event(p,"dispatch_authorized",{member,round});
      return {ticket:ticket.id,member,round,task:"["+m.id+"] "+(round===1?"盲投意见":"定向交锋")};
    }
    case "opinion":{
      active(p,"OPINIONS");
      if(!m.participants.includes(actor))fail("not a participant",403);
      const round=args.round??1;
      if(![1,2].includes(round))fail("invalid round");
      const ticket=ticketFor(p,actor,round);
      // Ticket is not public, and member authentication is independent of ticket.
      if(!ticket||ticket.id!==args.ticket)fail("missing host dispatch ticket",403);
      const key=round===1?"first":"challenge";
      const own=p.opinions[actor]??{};
      if(own[key])fail("opinion already submitted",409);
      if(round===2&&!ready(p))fail("blind round still locked",409);
      own[key]={...opinion(args,round===1?250:150),at:stamp()};
      p.opinions[actor]=own;event(p,"opinion_submitted",{member:actor,round});
      if(round===1&&ready(p))event(p,"blind_released");
      break;
    }
    case "card":{
      host(actor);active(p,"OPINIONS");
      if(!ready(p)||waiting(p))fail("wait for votes",409);
      if(!Array.isArray(args.questions)||args.questions.length<1||args.questions.length>3)fail("decision card requires 1–3 questions");
      m.card={summary:text(args.summary,300,"differences"),questions:args.questions.map((q,i)=>{
        if(!Array.isArray(q.options)||q.options.length<2||q.options.length>4)fail("2–4 options per question");
        return {id:"q"+(i+1),label:text(q.label,100,"decision question"),options:q.options.map((o,j)=>({id:"o"+(j+1),label:text(o.label,100,"option"),spec:text(o.spec,300,"contract clause")}))};
      }),acceptance:text(args.acceptance,300,"acceptance criteria")};
      m.state="DECISION";event(p,"decision_ready");break;
    }
    case "choose":{
      owner(actor);active(p,"DECISION");
      if(m.frozen_spec||!m.card)fail("decision already frozen",409);
      if(args.revision!==m.revision)fail("stale decision, reload",409);
      if(!args.choices||Object.keys(args.choices).length!==m.card.questions.length)fail("choose every question");
      const clauses=m.card.questions.map(q=>{
        const o=q.options.find(o=>o.id===args.choices[q.id]);if(!o)fail("invalid decision choice");
        return {question:q.label,choice:o.label,spec:o.spec};
      });
      m.frozen_spec={question:m.question,type:m.type,clauses,acceptance:m.card.acceptance,executor:m.executor??"gpt-chat",reviewer:"gemini",frozenAt:stamp()};
      event(p,"decision_frozen");break;
    }
    case "pause":case "cancel":{
      if(actor!==HOST&&actor!=="jade")fail("host or owner only",403);
      if(!["OPEN","OPINIONS","DECISION"].includes(m.state)||m.frozen_spec)fail("project already terminal",409);
      m.state=args.op==="pause"?"PAUSED":"CANCELLED";event(p,args.op);break;
    }
    default:fail("unsupported operation");
  }
  return {ok:true};
}
// Public Git files are visible even during blind voting. Encrypt each vote and
// dispatch ticket until safe to reveal; AES-GCM key is server-only, never in Git.
function keyOf(secret){
  if(typeof secret!=="string"||! /^[0-9a-f]{64}$/i.test(secret))fail("ROUND_TABLE_SEAL_KEY (64 hex) required",503);
  return Buffer.from(secret,"hex");
}
export function seal(value,secret){
  const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",keyOf(secret),nonce);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  return {sealed:true,nonce:nonce.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:encrypted.toString("base64")};
}
export function unseal(value,secret){
  if(!value?.sealed)return value;
  const decipher=createDecipheriv("aes-256-gcm",keyOf(secret),Buffer.from(value.nonce,"base64"));
  decipher.setAuthTag(Buffer.from(value.tag,"base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.ciphertext,"base64")),decipher.final()]).toString("utf8"));
}
export function publicFiles(p,secret){
  if(p.meta.privacy!=="public"||!p.meta.id.startsWith("P-"))fail("private project cannot enter Git",403);
  const m=clone(p.meta);delete m.gptBrief;
  m.budget.tickets=m.budget.tickets.map(({id,...t})=>({...t,secret:seal(id,secret)}));
  const files={"meta.json":m,"review.json":p.review};
  for(const [a,o] of Object.entries(p.opinions)){
    files["opinions/"+a+".json"]=blind(p)?seal(o,secret):o;
  }
  return files;
}
export function decodePublic(meta,review,opinions,secret){
  if(meta.privacy!=="public"||!meta.id.startsWith("P-"))fail("invalid public archive",503);
  meta.budget.tickets=meta.budget.tickets.map(({secret:s,...t})=>({...t,id:unseal(s,secret)}));
  return {meta,review,opinions:Object.fromEntries(Object.entries(opinions).map(([a,o])=>[a,unseal(o,secret)]))};
}
export function readProjectWithAudit(p,actor,publicReceipt=false){
  const v=projectView(p,actor);
  // Never publish even the web member's own still-blind opinion in a receipt.
  if(publicReceipt&&v.blind)v.opinions={};
  const visible=Object.keys(v.opinions).sort();
  if(!p.meta.timeline.some(e=>e.kind==="view"&&e.member===actor&&e.blind===v.blind&&JSON.stringify(e.visible)===JSON.stringify(visible))){
    event(p,"view",{member:actor,blind:v.blind,visible});p.meta.revision++;
  }
  return v;
}
export function authorizeWebTicket(p,args){
  const round=args.round??1,ticket=ticketFor(p,"gpt-chat",round);
  if(![1,2].includes(round)||!ticket||ticket.id!==args.ticket)fail("missing web GPT dispatch ticket",403);
}
export function createProjectService(store){
  async function change(id,actor,args){
    if(!validId(id))fail("invalid project id");
    return store.mutate(id,p=>{
      const result=applyProject(p,actor,args);p.meta.revision++;
      return result;
    });
  }
  return {
    async create(args){const p=createProject(args);await store.create(p);return projectIndex(p);},
    async list(actor){const all=await store.list();return all.filter(p=>actor==="jade"||actor===HOST||p.participants.includes(actor)).map(p=>p.privacy==="private"&&isGPT(actor)?{...p,question:"私密项目 · 脱敏摘要见详情"}:p);},
    async read(id,actor){
      if(!validId(id))fail("invalid project id");
      if(actor==="jade")return projectView(await store.read(id),actor);
      // Durable audit: one entry for each distinct visible-set per participant.
      return store.mutate(id,p=>readProjectWithAudit(p,actor));
    },
    change
  };
}
