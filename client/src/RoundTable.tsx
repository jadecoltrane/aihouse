import { useEffect,useState } from "react";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { ApiResponse } from "./api";

const MEMBERS=[["gemini","Gemini · 策划"],["grok","Grok · 情报"],["gpt-chat","GPT Chat · 日常"],["gpt-astra","GPT Astra · 攻坚"]] as const;
const NAMES:Record<string,string>={chii:"小叽",gemini:"Gemini",grok:"Grok",codex:"旧 GPT","gpt-chat":"GPT Chat","gpt-astra":"GPT Astra",claude:"Claude"};
const STATES:Record<string,string>={OPEN:"等小叽主持",OPINIONS:"收集意见",DECISION:"决策",EXECUTING:"执行",REVIEWING:"验收",SIGN_OFF:"等你收尾",ARCHIVED:"已归档",PAUSED:"已暂停",CANCELLED:"已取消"};
const PHASES=["提问","意见对比","决策卡","执行","验收"];
const PHASE_BY_STATE:Record<string,number>={OPEN:0,OPINIONS:1,DECISION:2,EXECUTING:3,REVIEWING:4,SIGN_OFF:4,ARCHIVED:4};
const phaseFor=(s:string)=>PHASE_BY_STATE[s]??0;
const useProjects=()=>useQuery({queryKey:["roundTable"],queryFn:()=>api.listRoundTable({}),refetchInterval:20000,refetchOnWindowFocus:false,refetchOnReconnect:false});
type Detail=ApiResponse<typeof api,"readRoundTable">;
export function RoundTableTab({active,onClick}:{active:boolean;onClick:()=>void}){
  const list=useProjects();
  const waiting=list.data?.projects.some(p=>p.waitingForJade||p.state==="SIGN_OFF");
  return <button aria-pressed={active} onClick={onClick} className="round-tab">议事{waiting&&<span className="round-dot" aria-label="等你拍板或收尾"/>}</button>;
}
function ProjectForm({onCreated}:{onCreated:(id:string)=>void}){
  const [question,setQuestion]=useState("");
  const [type,setType]=useState<"listen"|"execute">("listen");
  // Privacy is explicit, never infer consent to public Git from the question.
  const [privacy,setPrivacy]=useState<"private"|"public">("private");
  const [named,setNamed]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const qc=useQueryClient();
  async function create(){
    if(!question.trim()||named.length===1||named.length>3)return;
    setBusy(true);setError("");
    try{
      const p=await api.createRoundTable({question,type,privacy,participants:named});
      await qc.invalidateQueries({queryKey:["roundTable"]});onCreated(p.id);
    }catch{setError("未立项。请检查档案服务或重试。");}
    finally{setBusy(false);}
  }
  return <form className="round-form" onSubmit={e=>{e.preventDefault();void create();}}>
    <h3>茶室 · 新议题</h3>
    <label>一句话问题<textarea rows={2} maxLength={300} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="想听听大家对什么的看法？可用手机键盘语音输入。"/></label>
    <fieldset><legend>这次想要</legend><div className="round-options">{([["listen","先听意见"],["execute","立项执行"]] as const).map(([v,l])=><button type="button" key={v} aria-pressed={type===v} onClick={()=>setType(v)}>{l}</button>)}</div></fieldset>
    <fieldset><legend>参会</legend><div className="round-options"><button type="button" aria-pressed={!named.length} onClick={()=>setNamed([])}>小叽按题挑人</button>{MEMBERS.map(([id,label])=><button type="button" key={id} aria-pressed={named.includes(id)} disabled={!named.includes(id)&&named.length>=3} onClick={()=>setNamed(xs=>xs.includes(id)?xs.filter(x=>x!==id):[...xs,id])}>{label}</button>)}</div>{named.length===1&&<small>点名需选 2–3 人。</small>}</fieldset>
    <fieldset><legend>档案（默认私密）</legend><div className="round-options"><button type="button" aria-pressed={privacy==="private"} onClick={()=>setPrivacy("private")}>私密 · 仅屋内</button><button type="button" aria-pressed={privacy==="public"} onClick={()=>setPrivacy("public")}>公开 · GitHub</button></div>{privacy==="public"&&<p className="round-warning">公开仓库可被任何人读取，问题和解盲后的意见将公开。请勿含个人隐私、密钥或机密。</p>}</fieldset>
    <button type="submit" className="round-primary" disabled={busy||!question.trim()||named.length===1}>{busy?"正在立项…":"请小叽主持"}</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
function OpinionCompare({data}:{data:Detail}){
  const {meta,opinions,blind}=data;
  const submitted=meta.timeline.filter(e=>e.kind==="opinion_submitted"&&e.round===1).length;
  return <div>
    <p>已收到 {submitted} / {meta.participants.length} 份盲投 · 唤醒额度 {meta.budget.tickets.length} / 4</p>
    {blind?<p className="round-muted">第一轮锁定中。任何参会成员都看不到他人原文，全部提交后同时解盲。</p>:<div className="round-opinions">{Object.entries(opinions).map(([id,o])=><article key={id} className="room-note"><strong>{NAMES[id]??id} · {meta.roles[id]}</strong>{([["first","第一轮"],["challenge","定向交锋"]] as const).map(([key,label])=>{const v=o[key];return v&&<div key={key}><h4>{label}</h4><p><b>核心立场</b> {v.stance}</p><p><b>独有论据</b> {v.evidence}</p><p><b>最担心的风险</b> {v.risk}</p></div>;})}</article>)}</div>}
    <details className="room-count"><summary>盲投访问记录</summary>{meta.timeline.filter(e=>e.kind==="view").map((e,i)=><p key={i}>{NAMES[e.member??""]??e.member} · {e.blind?"盲投中":"已解盲"} · 可见作者：{e.visible?.map(x=>NAMES[x]??x).join("、")||"无"}</p>)}</details>
  </div>;
}
function Decision({data,onRefresh}:{data:Detail;onRefresh:()=>Promise<unknown>}){
  const {meta}=data;
  const [choices,setChoices]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{setChoices({});setError("");},[meta.id,meta.card]);
  if(meta.frozen_spec)return <article className="room-sticky"><strong>执行契约已冻结</strong>{meta.frozen_spec.clauses.map((c,i)=><p key={i}>{c.question}：{c.choice} — {c.spec}</p>)}<p>验收：{meta.frozen_spec.acceptance}</p><p>执行 {NAMES[meta.frozen_spec.executor]??meta.frozen_spec.executor} · 验收 Gemini</p><small>一期结束于冻结，不会自动派执行。</small></article>;
  const card=meta.card;
  if(!card)return <p className="round-muted">小叽将在意见齐备后提纯分歧，送来决策卡。</p>;
  async function save(){
    setBusy(true);setError("");
    try{await api.chooseRoundTable({id:meta.id,revision:meta.revision,choices});await onRefresh();}
    catch{setError("决策未保存。可能版本变化，请刷新后再确认。");}
    finally{setBusy(false);}
  }
  return <div><p>{card.summary}</p>{card.questions.map(q=><fieldset className="round-question" key={q.id}><legend>{q.label}</legend>{q.options.map(o=><label key={o.id} className="round-choice"><input type="radio" name={meta.id+q.id} checked={choices[q.id]===o.id} onChange={()=>setChoices(xs=>({...xs,[q.id]:o.id}))}/><span><strong>{o.label}</strong><small>{o.spec}</small></span></label>)}</fieldset>)}<p>验收标准：{card.acceptance}</p><button className="round-primary" disabled={busy||card.questions.some(q=>!choices[q.id])} onClick={()=>void save()}>拍板并冻结契约</button>{error&&<p role="alert">{error}</p>}</div>;
}
function ProjectDetail({id,onBack}:{id:string;onBack:()=>void}){
  const qc=useQueryClient();
  const detail=useQuery({queryKey:["roundProject",id],queryFn:()=>api.readRoundTable({id}),refetchInterval:15000,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const data=detail.data;
  const current=data?phaseFor(data.meta.state):0;
  const [expanded,setExpanded]=useState<number[]>([]);
  const [stopError,setStopError]=useState("");
  useEffect(()=>{setExpanded([current]);},[id,current]);
  const refresh=async()=>{await detail.refetch();await qc.invalidateQueries({queryKey:["roundTable"]});};
  async function stop(op:"pause"|"cancel"){
    if(!window.confirm(op==="pause"?"暂停该项目？":"取消该项目？"))return;
    try{await api.stopRoundTable({id,op});await refresh();}catch{setStopError("未能更新项目状态。");}
  }
  return <><button className="round-back" onClick={onBack}>‹ 返回圆桌</button>{detail.isError&&<p role="alert">暂时无法读取项目。<button onClick={()=>void refresh()}>重试</button></p>}{!data&&!detail.isError&&<p>翻阅档案中…</p>}{data&&<>
    <h3>{data.meta.question}</h3><p className="round-muted">{id} · {data.meta.privacy==="private"?"私密":"公开"} · {data.meta.frozen_spec?"契约已冻结":STATES[data.meta.state]}</p>
    {PHASES.map((label,i)=><section key={label} className="round-stage"><button aria-expanded={expanded.includes(i)} onClick={()=>setExpanded(xs=>xs.includes(i)?xs.filter(x=>x!==i):[...xs,i])}><span>{i+1}. {label}</span><span>{expanded.includes(i)?"−":"+"}</span></button>{expanded.includes(i)&&<div className="round-stage-content">{i===0?<><p>{data.meta.question}</p><p>{data.meta.type==="listen"?"先听意见":"立项执行"} · 主持：小叽</p><p>参会：{(data.meta.participants.length?data.meta.participants:data.meta.requested).map(x=>NAMES[x]??x).join("、")||"小叽按题挑人"}</p></>:i===1?<OpinionCompare data={data}/>:i===2?<Decision data={data} onRefresh={refresh}/>:<p className="round-muted">二期预留，暂未启动。</p>}</div>}</section>)}
    {!data.meta.frozen_spec&&["OPEN","OPINIONS","DECISION"].includes(data.meta.state)&&<div className="round-options"><button onClick={()=>void stop("pause")}>暂停</button><button onClick={()=>void stop("cancel")}>取消</button></div>}{stopError&&<p role="alert">{stopError}</p>}
  </>}</>;
}
export function RoundTable(){
  const list=useProjects();
  const [selected,setSelected]=useState<string|null>(null);
  const [creating,setCreating]=useState(false);
  const [section,setSection]=useState<"projects"|"debates">("projects");
  if(selected)return <ProjectDetail key={selected} id={selected} onBack={()=>{setSelected(null);void list.refetch();}}/>;
  return <div className="round-table">
    <nav className="round-options" aria-label="议事分段"><button aria-pressed={section==="projects"} onClick={()=>setSection("projects")}>大项目</button><button aria-pressed={section==="debates"} onClick={()=>setSection("debates")}>自由辩论 · 1.5期</button></nav>
    {section==="debates"?<p className="room-empty">自由辩论 · 下一期开放。当前仅预留，不发起议题、不唤醒成员。</p>:creating?<><button className="round-back" onClick={()=>setCreating(false)}>‹ 返回圆桌</button><ProjectForm onCreated={id=>{setCreating(false);setSelected(id);}}/></>:<>
      <div className="round-heading"><div><h3>茶室圆桌</h3><p className="round-muted">各抒所见，由 Jade 拍板。</p></div><button className="round-primary" onClick={()=>setCreating(true)}>＋ 新议题</button></div>
      {list.isError&&<p role="alert">档案暂不可用。<button onClick={()=>void list.refetch()}>重试</button></p>}
      {list.data?.publicUnavailable&&<p className="round-muted">公开档案暂不可用；私密档案独立保存。</p>}
      {list.data?.projects.length===0&&<p className="room-empty">茶室还没有议题。</p>}
      {list.data?.projects.map(p=><button key={p.id} className="round-project" onClick={()=>setSelected(p.id)}><span><strong>{p.question}</strong><small>{p.id} · {p.privacy==="private"?"私密":"公开"} · {p.waitingForJade?"等你拍板":p.state==="DECISION"?"已冻结":STATES[p.state]}</small></span>{(p.waitingForJade||p.state==="SIGN_OFF")&&<span className="round-dot" aria-label="待拍板或收尾"/>}<span>›</span></button>)}
    </>}
  </div>;
}
