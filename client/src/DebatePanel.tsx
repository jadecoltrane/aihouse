import {useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {api} from "./api";
import {ChatMessage,ChatThread,WaitLine,useReveal} from "./VillaChat";
import {SheetSkeleton} from "./SheetSkeleton";
import type {ApiResponse} from "./api";
const MEMBERS=[["chii","小叽"],["gemini","Gemini"],["grok","Grok"],["gpt-chat","GPT Chat"],["gpt-astra","GPT Astra"]] as const;
const names:Record<string,string>=Object.fromEntries(MEMBERS);
const label:Record<string,string>={OPEN:"等小叽主持",RUNNING:"辩论中",SUMMARIZING:"正在整理结论",DONE:"已结束"};
const stance:Record<string,string>={support:"支持",oppose:"反对",mixed:"条件支持"};
type Detail=ApiResponse<typeof api,"readDebate">;
const queryKey=["debates"];
function Form({onCreated}:{onCreated:(id:string)=>void}){
  const [question,setQuestion]=useState("");
  const [named,setNamed]=useState<string[]>(["gemini","grok"]);
  const [type,setType]=useState<"listen"|"decision">("listen");
  const [channel,setChannel]=useState<"cli"|"web">("cli");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function create(){
    if(busy||!question.trim()||named.length<2||named.length>4)return;
    setBusy(true);setError("");
    try{const d=await api.createDebate({question,privacy:"public",type,participants:named,geminiChannel:channel});onCreated(d.id);}
    catch{setError("没发起成功，看看题目和人数对不对，再试一次。");}
    finally{setBusy(false);}
  }
  return <form className="round-form" onSubmit={e=>{e.preventDefault();void create();}}>
    <h3>自由辩论 · 新议题</h3>
    <label>一句话议题<textarea rows={2} value={question} maxLength={300} placeholder="想让谁和谁交锋？支持手机键盘语音输入" onChange={e=>setQuestion(e.target.value)}/></label>
    <fieldset><legend>点名 2–4 人</legend><div className="round-options">{MEMBERS.map(([id,n])=><button type="button" key={id} aria-pressed={named.includes(id)} disabled={!named.includes(id)&&named.length>=4} onClick={()=>setNamed(xs=>xs.includes(id)?xs.filter(x=>x!==id):[...xs,id])}>{n}</button>)}</div></fieldset>
    {named.includes("gemini")&&<fieldset><legend>Gemini 用哪种方式参加（同一个人）</legend><div className="round-options"><button type="button" aria-pressed={channel==="cli"} onClick={()=>setChannel("cli")}>命令行 · 能查仓库</button><button type="button" aria-pressed={channel==="web"} onClick={()=>setChannel("web")}>网页版 · 只聊文字</button></div></fieldset>}
    <fieldset><legend>类型</legend><div className="round-options"><button type="button" aria-pressed={type==="listen"} onClick={()=>setType("listen")}>只听讨论</button><button type="button" aria-pressed={type==="decision"} onClick={()=>setType("decision")}>要拍板</button></div></fieldset>
    <p className="round-muted">{named.length===4?"聊 2 轮 · 最多发言 12 次 · 总共最多花 16,000":"聊 3 轮 · 最多发言 8 次 · 总共最多花 10,000"}，其中留一点给最后的总结。要是大家意见完全一致，会请 Grok 来唱反调；没点名 Grok 时，它顶替第二轮最后一个发言的人。</p>
    <button className="round-primary" disabled={busy||!question.trim()||named.length<2||named.length>4}>{busy?"正在发起…":"好，请小叽主持"}</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
function LocalReaction({id,questions}:{id:string;questions:string[]}){
  const key="debate-jade:"+id;
  function load():Record<string,string>{try{return JSON.parse(localStorage.getItem(key)||"{}");}catch{return {};}}
  const [values,setValues]=useState(load);
  function set(k:string,v:string){setValues(old=>{const next={...old,[k]:old[k]===v?"":v};try{localStorage.setItem(key,JSON.stringify(next));}catch{}return next;});}
  return <><div className="round-options"><button aria-pressed={values.adopt==="yes"} onClick={()=>set("adopt","yes")}>采纳</button><button aria-pressed={values.flower==="yes"} onClick={()=>set("flower","yes")}>🌸 小红花</button></div>{questions.map((q,i)=><div key={i}><p>{i+1}. {q}</p><div className="round-options">{["采纳","暂缓"].map(v=><button key={v} aria-pressed={values["q"+i]===v} onClick={()=>set("q"+i,v)}>{v}</button>)}</div></div>)}<small>只记在你这台手机上，不花额度。</small></>;
}
function Summary({d}:{d:Detail}){
  const s=d.summary;if(!s)return null;
  return <article className="room-sticky debate-summary"><h3>总结</h3>{s.kind==="mechanical"&&<small>这是自动拼的简易总结，没让 AI 认真写</small>}<p><b>共识：</b>{s.consensus}</p>{s.differences.map((x,i)=><p key={i}><b>分歧 {i+1}：</b>{x}</p>)}<p><b>最尖锐的一点：</b>{s.hardest}</p><LocalReaction id={d.id} questions={s.questions}/></article>;
}
function Stances({d}:{d:Detail}){
  const rows=Object.entries(d.board);
  const count=(s:string)=>d.turns.filter(t=>t.position===s&&t.round>1&&t.status==="OK").length;
  return <section className="debate-stance"><h4>立场变化</h4><div className="round-options">{["坚持","让步","倒戈"].map(s=><span key={s}>{s} {count(s)}</span>)}</div>{rows.map(([id,v])=>{const first=d.turns.find(t=>t.member===id&&t.status==="OK");return <p key={id}><b>{names[id]??id}</b> · {stance[first?.side??""]??"—"} → {stance[v.side]??v.side} · {v.tldr}</p>;})}</section>;
}
function DebateDetail({id,onBack}:{id:string;onBack:()=>void}){
  const q=useQuery({queryKey:["debate",id],queryFn:()=>api.readDebate({id}),refetchInterval:15000,refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:15000,gcTime:30*60000});
  const d=q.data;
  const reveal=useReveal(d?.blind??false);
  return <><button className="round-back" onClick={onBack}>‹ 返回自由辩论</button>{q.isError&&<p role="alert">记录暂时打不开 <button onClick={()=>void q.refetch()}>重试</button></p>}{!d&&!q.isError&&<SheetSkeleton/>}{d&&<>
    <h3>{d.question}</h3><p className="round-muted">{d.id} · {label[d.state]}</p>
    {!d.blind&&<Stances d={d}/>}
    <p className="round-muted">第 {d.round} 轮（共 {d.maxRounds} 轮）· 发言进度 {d.turns.length}/{d.maxTurns} · 已花约 {d.spent.toLocaleString()} / 共 {d.budget.toLocaleString()}</p>
    {d.active_speaker&&<p>正在发言：{names[d.active_speaker]??d.active_speaker}</p>}
    {d.redTeam&&<p>Grok 临时加入，专门唱反调{d.redGuestReplaces?"，顶替 "+(names[d.redGuestReplaces]??d.redGuestReplaces)+" 第二轮的发言":""}</p>}
    {d.blind&&<p>第一轮：大家先各自写，写完再一起公开，现在还看不到彼此写了什么。</p>}
    {d.focus.length>0&&<p>正在争的点：{d.focus.join("；")}</p>}
    <ChatThread key={id} id={id} count={d.turns.length+(d.summary?1:0)}>
      <ChatMessage member="jade">{d.question}</ChatMessage>
      {d.turns.map((t,i)=><ChatMessage key={t.id} member={t.member} sealed={d.blind&&t.status!=="TIMEOUT"} index={i} reveal={reveal&&t.round===1}>
        {t.status==="TIMEOUT"?<span>这轮没赶上，先让下一位说。</span>:d.blind?<span>🔒 发言已密封，等第一轮结束</span>:<><small>第 {t.round} 轮</small>{t.tldr&&<strong className="villa-chat-tldr">{t.tldr}</strong>}{t.body&&<p className="debate-body">{t.body}</p>}{t.challenge&&<small>回应：{names[t.challenge]??t.challenge}</small>}{t.weight===.5&&<small>和上一轮说的差不多</small>}{t.truncated&&<small>太长了，已截短</small>}</>}
      </ChatMessage>)}
      <WaitLine waiting={d.state!=="DONE"} since={d.createdAt}/>
      {d.summary&&<ChatMessage member="chii"><Summary d={d}/></ChatMessage>}
    </ChatThread>
  </>}</>;
}
export function DebatePanel(_props:{onLongRead:()=>void}){
  const qc=useQueryClient(),[selected,setSelected]=useState<string|null>(null),[creating,setCreating]=useState(false);
  const list=useQuery({queryKey,queryFn:()=>api.listDebates({}),refetchInterval:20000,refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:30000,gcTime:30*60000});
  if(selected)return <DebateDetail id={selected} onBack={()=>{setSelected(null);void list.refetch();}}/>;
  if(creating)return <><button className="round-back" onClick={()=>setCreating(false)}>‹ 返回</button><Form onCreated={id=>{setCreating(false);setSelected(id);void qc.invalidateQueries({queryKey});}}/></>;
  return <><div className="round-heading"><div><h3>自由辩论</h3><p className="round-muted">第一轮各自写，之后轮流发言。</p></div><button className="round-primary" onClick={()=>setCreating(true)}>＋ 发起辩论</button></div>{list.isError&&<p role="alert">记录暂时打不开 <button onClick={()=>void list.refetch()}>重试</button></p>}{list.data?.publicUnavailable&&<p className="round-muted">辩论记录暂时打不开。</p>}{list.isPending&&<SheetSkeleton/>}{list.data?.debates.length===0&&<p className="room-empty">茶室还没有辩论。</p>}{list.data?.debates.map(d=><button className="round-project" key={d.id} onClick={()=>{setSelected(d.id);}}><span><strong>{d.question}</strong><small>{label[d.state]}</small></span><span>›</span></button>)}</>;
}
