import {useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {api} from "./api";
import type {ApiResponse} from "./api";
const MEMBERS=[["chii","小叽"],["gemini","Gemini"],["grok","Grok"],["gpt-chat","GPT Chat"],["gpt-astra","GPT Astra"]] as const;
const names:Record<string,string>=Object.fromEntries(MEMBERS);
const label:Record<string,string>={OPEN:"等小叽主持",RUNNING:"辩论中",SUMMARIZING:"整理总结",DONE:"已收尾"};
const stance:Record<string,string>={support:"支持",oppose:"反对",mixed:"条件支持"};
type Detail=ApiResponse<typeof api,"readDebate">;
const queryKey=["debates"];
function Form({onCreated}:{onCreated:(id:string)=>void}){
  const [question,setQuestion]=useState("");
  const [named,setNamed]=useState<string[]>(["gemini","grok"]);
  const [privacy,setPrivacy]=useState<"public"|"private">("private");
  const [type,setType]=useState<"listen"|"decision">("listen");
  const [channel,setChannel]=useState<"cli"|"web">("cli");
  const [safeTopic,setSafeTopic]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const needsSafe=privacy==="private"&&(named.includes("gpt-chat")||(named.includes("gemini")&&channel==="web"));
  async function create(){
    if(busy||!question.trim()||named.length<2||named.length>4||(needsSafe&&!safeTopic.trim()))return;
    setBusy(true);setError("");
    try{const d=await api.createDebate({question,privacy,type,participants:named,geminiChannel:channel,...(needsSafe?{safeTopic}:{})});onCreated(d.id);}
    catch{setError("发起失败，请检查议题、档案服务及参会人数。");}
    finally{setBusy(false);}
  }
  return <form className="round-form" onSubmit={e=>{e.preventDefault();void create();}}>
    <h3>自由辩论 · 新议题</h3>
    <label>一句话议题<textarea rows={2} value={question} maxLength={300} placeholder="想让谁和谁交锋？支持手机键盘语音输入" onChange={e=>setQuestion(e.target.value)}/></label>
    <fieldset><legend>点名 2–4 人</legend><div className="round-options">{MEMBERS.map(([id,n])=><button type="button" key={id} aria-pressed={named.includes(id)} disabled={!named.includes(id)&&named.length>=4} onClick={()=>setNamed(xs=>xs.includes(id)?xs.filter(x=>x!==id):[...xs,id])}>{n}</button>)}</div></fieldset>
    {named.includes("gemini")&&<fieldset><legend>Gemini 通道（同一成员）</legend><div className="round-options"><button type="button" aria-pressed={channel==="cli"} onClick={()=>setChannel("cli")}>CLI · 需读仓</button><button type="button" aria-pressed={channel==="web"} onClick={()=>setChannel("web")}>网页 · 纯文字</button></div></fieldset>}
    <fieldset><legend>类型</legend><div className="round-options"><button type="button" aria-pressed={type==="listen"} onClick={()=>setType("listen")}>听交锋</button><button type="button" aria-pressed={type==="decision"} onClick={()=>setType("decision")}>要拍板</button></div></fieldset>
    <fieldset><legend>档案</legend><div className="round-options"><button type="button" aria-pressed={privacy==="private"} onClick={()=>setPrivacy("private")}>私密</button><button type="button" aria-pressed={privacy==="public"} onClick={()=>setPrivacy("public")}>公开 GitHub</button></div></fieldset>
    {privacy==="public"&&<p className="round-warning">公开议题及解盲后完整记录对任何人可见。</p>}
    {needsSafe&&<label>网页成员可见的脱敏议题<textarea rows={2} maxLength={150} value={safeTopic} onChange={e=>setSafeTopic(e.target.value)} placeholder="不要包含隐私；所有成员只围绕此摘要辩论"/></label>}
    <p className="round-muted">{named.length===4?"2 轮 · 16,000 tokens · ≤12 棒":"3 轮 · 10,000 tokens · ≤8 棒"} · 15% 留给总结。全员一致时 Grok 红队优先；未点名 Grok 时替换 R2 最后一名席位。</p>
    <button className="round-primary" disabled={busy||!question.trim()||named.length<2||named.length>4||(needsSafe&&!safeTopic.trim())}>{busy?"正在发起…":"批准并请小叽主持"}</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
function LocalReaction({id,questions}:{id:string;questions:string[]}){
  const key="debate-jade:"+id;
  function load():Record<string,string>{try{return JSON.parse(localStorage.getItem(key)||"{}");}catch{return {};}}
  const [values,setValues]=useState(load);
  function set(k:string,v:string){setValues(old=>{const next={...old,[k]:old[k]===v?"":v};try{localStorage.setItem(key,JSON.stringify(next));}catch{}return next;});}
  return <><div className="round-options"><button aria-pressed={values.adopt==="yes"} onClick={()=>set("adopt","yes")}>采纳</button><button aria-pressed={values.flower==="yes"} onClick={()=>set("flower","yes")}>🌸 小红花</button></div>{questions.map((q,i)=><div key={i}><p>{i+1}. {q}</p><div className="round-options">{["采纳","暂缓"].map(v=><button key={v} aria-pressed={values["q"+i]===v} onClick={()=>set("q"+i,v)}>{v}</button>)}</div></div>)}<small>本机记录，不调用 AI，不消耗 token。</small></>;
}
function Summary({d}:{d:Detail}){
  const s=d.summary;if(!s)return null;
  return <article className="room-sticky debate-summary"><h3>总结卡</h3>{s.kind==="mechanical"&&<small>机械兜底总结 · 未调用模型</small>}<p><b>共识：</b>{s.consensus}</p>{s.differences.map((x,i)=><p key={i}><b>分歧 {i+1}：</b>{x}</p>)}<p><b>最硬一刀：</b>{s.hardest}</p><LocalReaction id={d.id} questions={s.questions}/></article>;
}
function Stances({d}:{d:Detail}){
  const rows=Object.entries(d.board);
  const count=(s:string)=>d.turns.filter(t=>t.position===s&&t.round>1&&t.status==="OK").length;
  return <section className="debate-stance"><h4>立场变化</h4><div className="round-options">{["坚持","让步","倒戈"].map(s=><span key={s}>{s} {count(s)}</span>)}</div>{rows.map(([id,v])=>{const first=d.turns.find(t=>t.member===id&&t.status==="OK");return <p key={id}><b>{names[id]??id}</b> · {stance[first?.side??""]??"—"} → {stance[v.side]??v.side} · {v.tldr}</p>;})}</section>;
}
function DebateDetail({id,onBack}:{id:string;onBack:()=>void}){
  const q=useQuery({queryKey:["debate",id],queryFn:()=>api.readDebate({id}),refetchInterval:15000,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const d=q.data;
  return <><button className="round-back" onClick={onBack}>‹ 返回自由辩论</button>{q.isError&&<p role="alert">档案暂不可用 <button onClick={()=>void q.refetch()}>重试</button></p>}{d&&<>
    <h3>{d.question}</h3><p className="round-muted">{d.id} · {label[d.state]} · {d.privacy==="private"?"私密":"公开"}</p>
    <Summary d={d}/>
    {!d.blind&&<Stances d={d}/>}
    <p className="round-muted">R{d.round}/{d.maxRounds} · {d.turns.length}/{d.maxTurns} 棒 · 预扣 {d.spent.toLocaleString()}/{d.budget.toLocaleString()}（上界，非实耗）</p>
    {d.active_speaker&&<p>持麦：{names[d.active_speaker]??d.active_speaker}</p>}
    {d.redTeam&&<p>Grok 红队{d.redGuestReplaces?" · 替换 "+(names[d.redGuestReplaces]??d.redGuestReplaces)+" 的 R2 席位":""}</p>}
    {d.blind&&<p>盲投中，原文暂不可见。</p>}
    {d.focus.length>0&&<p>焦点：{d.focus.join("；")}</p>}
    <div className="round-opinions">{d.turns.map(t=><details className="room-note" key={t.id}><summary><strong>R{t.round} · {names[t.member]??t.member}</strong> · {t.tldr??(t.status==="TIMEOUT"?"超时过麦":"已收件")}</summary>{t.body&&<p className="debate-body">{t.body}</p>}{t.weight===.5&&<small>与上轮高度重合，已降权</small>}{t.truncated&&<small>已硬截断</small>}{t.challenge&&<small>接招：@{names[t.challenge]??t.challenge}</small>}</details>)}</div>
  </>}</>;
}
export function DebatePanel({onLongRead}:{onLongRead:()=>void}){
  const qc=useQueryClient(),[selected,setSelected]=useState<string|null>(null),[creating,setCreating]=useState(false);
  const list=useQuery({queryKey,queryFn:()=>api.listDebates({}),refetchInterval:20000,refetchOnWindowFocus:false,refetchOnReconnect:false});
  if(selected)return <DebateDetail id={selected} onBack={()=>{setSelected(null);void list.refetch();}}/>;
  if(creating)return <><button className="round-back" onClick={()=>setCreating(false)}>‹ 返回</button><Form onCreated={id=>{setCreating(false);setSelected(id);onLongRead();void qc.invalidateQueries({queryKey});}}/></>;
  return <><div className="round-heading"><div><h3>自由辩论</h3><p className="round-muted">盲投开局，单麦接棒。</p></div><button className="round-primary" onClick={()=>setCreating(true)}>＋ 发起辩论</button></div>{list.isError&&<p role="alert">档案暂不可用 <button onClick={()=>void list.refetch()}>重试</button></p>}{list.data?.publicUnavailable&&<p className="round-muted">公开档案暂不可用。</p>}{list.data?.debates.length===0&&<p className="room-empty">茶室还没有辩论。</p>}{list.data?.debates.map(d=><button className="round-project" key={d.id} onClick={()=>{setSelected(d.id);onLongRead();}}><span><strong>{d.question}</strong><small>{label[d.state]} · {d.privacy==="private"?"私密":"公开"}</small></span><span>›</span></button>)}</>;
}
