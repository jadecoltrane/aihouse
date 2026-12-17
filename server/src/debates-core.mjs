// Free debate: shared state machine (portable core). No Git archive, seal
// key or member-token dependency, and no host-only APIs: the public-archive
// store and sealing live on the host side (debate-git.mjs via privileged.ts),
// and debates.mjs re-exports everything here for the bridge.
const randomUUID=()=>crypto.randomUUID();
const encoder=new TextEncoder();
export const MEMBERS=["chii","gemini","grok","gpt-chat","gpt-astra"];
export const LIMITS={input:1200,topic:150,board:250,rules:200,timeout:300000};
const fail=(m,status=400)=>{throw Object.assign(new Error(m),{status});};
export const bytes=x=>encoder.encode(typeof x==="string"?x:JSON.stringify(x)).length;
const chars=s=>Array.from(s);
const nowIso=n=>new Date(n).toISOString();
const valid=(s,n)=>typeof s==="string"&&s.trim()&&chars(s.trim()).length<=n;
function clip(s,max){return chars(String(s)).slice(0,max).join("");}
function byteClip(s,max){let out="";for(const c of chars(s)){if(bytes(out+c)>max)break;out+=c;}return out;}
function sentence(s,max){const a=clip(s,max);if(chars(s).length<=max)return a;const i=Math.max(a.lastIndexOf("。"),a.lastIndexOf("！"),a.lastIndexOf("？"),a.lastIndexOf("."));return i>=Math.floor(a.length/2)?a.slice(0,i+1):a;}
const side=x=>["support","oppose","mixed"].includes(x);
const status=x=>["坚持","让步","倒戈"].includes(x);
const bans=["各有优劣","取决于具体情况","具体情况具体分析","因人而异"];
const role={chii:"主持与落地",gemini:"策划与验收",grok:"外部证据与反例","gpt-chat":"日常代码执行","gpt-astra":"复杂工程攻坚"};
export const validDebateId=id=>typeof id==="string"&&/^[DV]-[0-9a-f]{12}$/.test(id);
export function createDebate(a,now=Date.now()){
  if(!["public","private"].includes(a.privacy)||!valid(a.question,300)||!["listen","decision"].includes(a.type))fail("invalid debate");
  if(!Array.isArray(a.participants)||a.participants.length<2||a.participants.length>4||new Set(a.participants).size!==a.participants.length||a.participants.some(x=>!MEMBERS.includes(x)))fail("select 2–4 unique members");
  const channel=a.geminiChannel??"cli";if(!["web","cli"].includes(channel))fail("invalid Gemini channel");
  // gpt-chat 自 2026-12-17 起走 CLI（命令行 6.2 Sol），不再算网页通道；
  // web 只剩 Gemini 显式选 web 时成立（私密辩论的脱敏话题要求只管它）。
  const web=a.participants.includes("gemini")&&channel==="web";
  if(a.privacy==="private"&&web&&!valid(a.safeTopic,150))fail("private web debate requires Jade-approved sanitized topic");
  const ceiling=a.participants.length===4?16000:10000;
  const budget=a.budget??ceiling;
  if(!Number.isInteger(budget)||budget<3000||budget>ceiling)fail("invalid budget");
  return {id:(a.privacy==="public"?"D-":"V-")+randomUUID().replaceAll("-","").slice(0,12),privacy:a.privacy,question:a.question.trim(),topic:byteClip(a.safeTopic?.trim()||a.question.trim(),150),type:a.type,participants:[...a.participants],geminiChannel:channel,createdAt:nowIso(now),state:"OPEN",revision:0,round:1,maxRounds:a.participants.length===4?2:3,maxTurns:a.participants.length===4?12:8,budget,spent:0,reserve:Math.ceil(budget*.15),active_speaker:null,turn_id:null,active:null,turns:[],board:{},focus:[],redTeam:false,redGuestReplaces:null,summary:null,reason:null,summaryClaim:null};
}
export function debateIndex(d){return {id:d.id,question:d.question,privacy:d.privacy,state:d.state,createdAt:d.createdAt,participants:d.participants};}
export function debateView(d){
  const blind=d.round===1&&d.state!=="DONE";
  return {...debateIndex(d),geminiChannel:d.geminiChannel,round:d.round,maxRounds:d.maxRounds,maxTurns:d.maxTurns,budget:d.budget,spent:d.spent,reserve:d.reserve,active_speaker:d.active_speaker,blind,focus:blind?[]:d.focus,redTeam:d.redTeam,redGuestReplaces:d.redGuestReplaces,turns:blind?d.turns.map(t=>({id:t.id,member:t.member,round:t.round,channel:t.channel,status:t.status==="TIMEOUT"?"TIMEOUT":"RECEIVED"})):d.turns,board:blind?{}:d.board,summary:d.summary,reason:d.reason};
}
const roundTurns=d=>d.turns.filter(t=>t.round===d.round);
const last=d=>d.turns.at(-1);
function roster(d){return d.round===2&&d.redGuestReplaces?[...d.participants.filter(a=>a!==d.redGuestReplaces),"grok"]:d.participants;}
function eligible(d){return roster(d).filter(a=>!roundTurns(d).some(t=>t.member===a));}
function priority(d){
  const e=eligible(d);if(d.round===1)return e[0];
  const prev=last(d);
  const candidates=e.length>1?e.filter(a=>a!==prev?.member):e;
  if(d.round===2&&d.redTeam&&candidates.includes("grok"))return "grok";
  if(d.round>1&&prev?.round===d.round&&candidates.includes(prev?.challenge))return prev.challenge;
  if(d.round===2&&roundTurns(d).length===0){
    const opposition=candidates.find(a=>candidates.some(b=>d.board[a]?.side&&d.board[b]?.side&&d.board[a].side!==d.board[b].side));
    if(opposition)return opposition;
  }
  return candidates.sort((a,b)=>Number(d.board[b]?.side!==d.board[prev?.member]?.side)-Number(d.board[a]?.side!==d.board[prev?.member]?.side)||d.turns.filter(t=>t.member===a).length-d.turns.filter(t=>t.member===b).length)[0];
}
function makeFocus(d){
  const first=d.turns.filter(t=>t.round===1&&t.status==="OK");
  const pair=first.flatMap((a,i)=>first.slice(i+1).filter(b=>a.side!==b.side).map(b=>[a,b]))[0];
  d.redTeam=first.length===d.participants.length&&first.length>=2&&first.every(t=>t.side===first[0].side);
  if(d.redTeam&&!d.participants.includes("grok"))d.redGuestReplaces=d.participants.at(-1);
  d.focus=pair?[byteClip(pair[0].tldr+" / "+pair[1].tldr,180)]:[byteClip(d.redTeam?"红队：找共识失效前提与反例":"核实关键假设及代价",180)];
}
function close(d,reason){d.state="SUMMARIZING";d.reason=reason;d.active=null;d.active_speaker=null;d.turn_id=null;}
function advance(d){
  if(d.turns.length>=d.maxTurns){close(d,"turn_cap");return;}
  if(d.spent>=d.budget-d.reserve){close(d,"budget");return;}
  if(eligible(d).length)return;
  if(d.round===1)makeFocus(d);
  if(d.round>=d.maxRounds){close(d,"round_cap");return;}
  d.round++;
}
function boundedBoard(d){
  const board={},rows=Object.entries(d.board);
  const cap=Math.max(8,Math.floor((LIMITS.board-30)/Math.max(1,rows.length))-24);
  for(const [a,v] of rows)board[a]=byteClip(v.tldr,cap);
  while(bytes(board)>250){const k=Object.keys(board).sort((a,b)=>bytes(board[b])-bytes(board[a]))[0];if(!k||!board[k])break;board[k]=byteClip(board[k],bytes(board[k])-1);}
  return board;
}
function promptFor(d,member){
  const board=d.round>1?boundedBoard(d):{};
  const rule=d.round===1?"盲投独立立论。180字。":"钢人【接招 @id】最强论点及失效前提；【出招】新证据/代价；【表态】坚持/让步/倒戈。"+(d.round===3?"150字，禁新战线。":"220字。");
  const packet={topic:d.topic,round:d.round,member,role:role[member],rules:byteClip(rule,200-bytes(role[member])),board,focus:d.round===2?d.focus:[],delta:[],redTeam:d.round===2&&d.redTeam&&member==="grok",allowedTargets:d.round===1?[]:d.turns.filter(t=>t.member!==member&&t.status==="OK").map(t=>t.member).filter((v,i,a)=>a.indexOf(v)===i)};
  if(d.round>1){
    const relevant=d.turns.filter(t=>t.member!==member&&t.status==="OK"&&(t.challenge===member||t.target===member)).reverse();
    const fallback=d.turns.filter(t=>t.member!==member&&t.status==="OK"&&t.side!==d.board[member]?.side).reverse();
    const selected=[...new Map((d.round===3?relevant:[...relevant,...fallback]).map(t=>[t.id,t])).values()].slice(0,2);
    for(const t of selected){const row={member:t.member,text:""};packet.delta.push(row);row.text=byteClip(t.body,Math.min(260,Math.max(0,1120-bytes(packet))));}
  }
  // Reserve fixed transport envelope and JSON overhead. Trim only deltas/focus.
  while(bytes(packet)>1120&&packet.delta.length)packet.delta.pop();
  while(bytes(packet)>1120&&packet.focus.length)packet.focus.pop();
  if(bytes(packet)>1120)fail("prompt cannot fit input budget",503);
  return packet;
}
function grams(s){const a=chars(s.replace(/\s/g,""));return new Set(a.slice(0,-2).map((_,i)=>a.slice(i,i+3).join("")));}
export function similarity(a,b){const x=grams(a),y=grams(b);return x.size?[...x].filter(g=>y.has(g)).length/x.size:0;}
function clear(d){d.active=null;d.active_speaker=null;d.turn_id=null;}
function append(d,t){d.turns.push(t);if(t.status==="OK")d.board[t.member]={side:t.side,tldr:t.tldr,position:t.position,round:t.round};clear(d);advance(d);}
function timeout(d,now){const a=d.active;append(d,{id:a.id,member:a.member,round:a.round,channel:a.channel,status:"TIMEOUT",body:"[TIMEOUT]",tldr:"超时过麦",at:nowIso(now),charged:a.charge,inputCap:a.input,outputCap:a.output,visible:a.visible});}
function structure(a,d){
  const max=[0,180,220,150][d.round];
  const red=d.round===2&&d.redTeam&&d.active.member==="grok";
  if(red&&(a.pass===true||a.side===d.turns.find(t=>t.round===1&&t.status==="OK")?.side))fail("red team must challenge opening consensus");
  if(a.pass===true){if(!valid(a.body,30)||bans.some(b=>a.body.includes(b)))fail("PASS max 30 or banned phrase");return {status:"PASS",body:"[PASS] "+a.body.trim(),tldr:a.body.trim(),side:d.board[d.active.member]?.side??"mixed",position:"坚持",challenge:null,target:null,weight:1};}
  if(!side(a.side)||!valid(a.tldr,60)||typeof a.body!=="string"||!a.body.trim()||bytes(a.body)>10000)fail("invalid stance");
  const raw=a.body.trim();
  const tldr=clip(a.tldr.trim(),Math.min(60,Math.floor(max/3)));
  let body=sentence(raw,max-chars(tldr).length);
  if(bans.some(b=>raw.includes(b)||tldr.includes(b)))fail("banned evasive phrase");
  let target=null,challenge=null;
  if(d.round>1){
    target=a.target;
    if(!MEMBERS.includes(target)||target===d.active.member||!d.turns.some(t=>t.member===target&&t.status==="OK")||!status(a.position)||!raw.includes("【接招")||!raw.includes("【出招】")||!raw.includes("【表态】"))fail("steelman template required");
    const i=raw.indexOf("【出招】"),j=raw.indexOf("【表态】");
    if(!raw.startsWith("【接招 @"+target+"】")||i<1||j<=i||!raw.slice(j).includes(a.position))fail("target and position must appear in ordered body");
    // Preserve the three mandatory headers when cutting an overlong statement.
    if(body!==raw){const parts=[raw.slice(0,i),raw.slice(i,j),raw.slice(j)];const room=max-chars(tldr).length;const share=Math.floor(room/3);body=parts.map((v,k)=>sentence(v,k===2?room-2*share:share)).join("");}
    if(d.round===3&&!d.focus.length)fail("missing focus");
  }
  if(a.challenge!==null&&a.challenge!==undefined){if(!MEMBERS.includes(a.challenge)||a.challenge===d.active.member||!roster(d).includes(a.challenge))fail("invalid challenge");challenge=a.challenge;}
  const previous=[...d.turns].reverse().find(t=>t.member===d.active.member&&t.status==="OK");
  return {status:"OK",body,tldr,side:a.side,position:d.round===1?"坚持":a.position,challenge,target,weight:previous&&similarity(body,previous.body)>.55?.5:1,truncated:body!==a.body.trim()};
}
export function fallbackSummary(d){
  const rows=Object.entries(d.board);
  const groups=["support","oppose","mixed"].map(side=>rows.filter(([,v])=>v.side===side).map(([a])=>a).join("、")).filter(Boolean);
  const hard=[...d.turns].reverse().find(t=>t.status==="OK"&&t.weight===1);
  return {consensus:groups.length===1?"现有有效立场一致，仍需核实。":"尚无可确认共识。",differences:d.focus.slice(0,2).map(x=>clip(x,55)),hardest:clip(hard?.tldr??"暂无有效发言。",55),questions:d.type==="decision"?["是否采纳现有方向，或补证后再定？"]:[],kind:"mechanical"};
}
function finalize(d,summary,now){
  const s=summary??fallbackSummary(d);
  if(!valid(s.consensus,120)||!valid(s.hardest,120)||!Array.isArray(s.differences)||s.differences.length>2||!Array.isArray(s.questions)||s.questions.length>2||s.differences.some(x=>!valid(x,100))||s.questions.some(x=>!valid(x,100))||chars([s.consensus,s.hardest,...s.differences,...s.questions].join("")).length>300)fail("summary max 300 chars");
  d.summary={consensus:s.consensus,differences:s.differences,hardest:s.hardest,questions:d.type==="decision"?s.questions:[],kind:s.kind==="mechanical"?"mechanical":"host",at:nowIso(now)};
  d.state="DONE";d.summaryClaim=null;
}
export function applyDebate(d,actor,a,now=Date.now()){
  if(actor!=="chii")fail("host only",403);
  if(d.state==="DONE")fail("debate closed",409);
  if(a.op==="next"){
    if(d.active)fail("microphone occupied",409);
    if(d.state==="SUMMARIZING")return {state:d.state};
    if(d.state==="OPEN")d.state="RUNNING";
    advance(d);if(d.state==="SUMMARIZING")return {state:d.state};
    const member=priority(d);if(!member){close(d,"no_candidate");return {state:d.state};}
    if(last(d)?.member===member){close(d,"no_consecutive_speaker");return {state:d.state};}
    const packet=promptFor(d,member),input=bytes(packet)+80;
    const remaining=d.budget-d.reserve-d.spent;
    // Fixed output cap reserves model output and reasoning. Adapter must enforce it.
    const output=Math.min(720,remaining-input);
    if(output<240){close(d,"budget");return {state:d.state};}
    const turn_id=randomUUID(),channel=member==="gemini"?d.geminiChannel:"cli";
    d.active_speaker=member;d.turn_id=turn_id;d.spent+=input+output;
    d.active={id:turn_id,member,round:d.round,channel,deadline:now+300000,charge:input+output,input,output,visible:{board:Object.keys(packet.board),delta:packet.delta.map(t=>t.member)}};
    return {state:d.state,turn_id,member,channel,deadline:d.active.deadline,packet,inputCap:input,maxOutputTokens:output};
  }
  if(a.op==="land"||a.op==="timeout"){
    if(!d.active||a.turn_id!==d.turn_id||a.member!==d.active_speaker)fail("stale or wrong microphone",409);
    if(a.op==="timeout"){if(now<d.active.deadline&&a.failed!==true)fail("not timed out");timeout(d,now);return {state:d.state};}
    if(now>=d.active.deadline){timeout(d,now);return {state:d.state,late:true};}
    const active=d.active;
    if(!Number.isInteger(a.usage?.input)||!Number.isInteger(a.usage?.output)||a.usage.input<0||a.usage.output<0||a.usage.input>active.input||a.usage.output>active.output){
      timeout(d,now);close(d,"adapter_budget_violation");return {state:d.state};
    }
    let t;try{t=structure(a,d);}catch{t={status:"INVALID",body:"[INVALID]",tldr:"格式无效，直接过麦",weight:0};}
    append(d,{id:active.id,member:active.member,round:active.round,channel:active.channel,...t,at:nowIso(now),charged:active.charge,inputCap:active.input,outputCap:active.output,visible:active.visible,usage:a.usage});
    return {state:d.state};
  }
  if(a.op==="focus"){
    if(d.round!==2||d.active||roundTurns(d).length||!Array.isArray(a.points)||a.points.length<1||a.points.length>2||a.points.some(x=>!valid(x,60)))fail("focus only before R2");
    d.focus=a.points.map(x=>byteClip(x,180));return {ok:true};
  }
  if(a.op==="recover"){
    if(!d.active||now<d.active.deadline)fail("active turn not expired",409);
    timeout(d,now);return {state:d.state};
  }
  if(a.op==="summary_claim"){
    if(d.state!=="SUMMARIZING"||d.active)fail("summary not ready",409);
    if(d.summaryClaim){if(now>=d.summaryClaim.deadline)return {fallback:true};fail("summary already claimed",409);}
    const packet={topic:d.topic,board:boundedBoard(d),focus:d.focus.map(x=>byteClip(x,100)),type:d.type,rules:"共识/分歧≤2/最硬一刀/拍板≤2，总≤300字。"};
    const available=d.budget-d.spent;
    // Low-budget close still tries a short host card. Preserve at least 100 output
    // tokens; shorten evidence, never spend the protected reserve on another speaker.
    while(bytes(packet)+80+100>available&&packet.focus.length)packet.focus.pop();
    while(bytes(packet)+80+100>available){const k=Object.keys(packet.board).sort((a,b)=>bytes(packet.board[b])-bytes(packet.board[a]))[0];if(!k||!packet.board[k])break;packet.board[k]=byteClip(packet.board[k],bytes(packet.board[k])-1);}
    const input=bytes(packet)+80,output=Math.min(900,available-input);
    if(input>1200||output<100)return {fallback:true};
    d.spent+=input+output;
    d.summaryClaim={id:randomUUID(),input,output,deadline:now+300000};
    return {claim:d.summaryClaim.id,packet,inputCap:input,maxOutputTokens:output,deadline:d.summaryClaim.deadline};
  }
  if(a.op==="stop"){if(d.active)fail("release active microphone first",409);close(d,"host_stop");return {state:d.state};}
  if(a.op==="summary"){
    if(d.state!=="SUMMARIZING"||d.active)fail("not ready for summary",409);
    const claim=d.summaryClaim;
    if(a.summary&&(!claim||a.claim!==claim.id||now>=claim.deadline||!Number.isInteger(a.usage?.input)||!Number.isInteger(a.usage?.output)||a.usage.input<0||a.usage.output<0||a.usage.input>claim.input||a.usage.output>claim.output))fail("summary claim or usage invalid",409);
    if(!a.summary&&claim&&now<claim.deadline&&a.claim!==claim.id)fail("summary still running",409);
    finalize(d,a.summary,now);return {state:d.state};
  }
  fail("unknown debate operation");
}
export function createDebateService(store,{now=Date.now}={}){
  return {async create(a){const d=createDebate(a,now());await store.create(d);return debateIndex(d);},async list(){return store.list();},async read(id){if(!validDebateId(id))fail("invalid id");return debateView(await store.read(id));},async change(id,actor,a){if(!validDebateId(id))fail("invalid id");return store.mutate(id,d=>{const out=applyDebate(d,actor,a,now());d.revision++;return out;});}};
}
