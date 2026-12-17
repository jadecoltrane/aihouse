import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {api} from "./api";
import {ChatMessage,ChatThread} from "./VillaChat";
import {SheetSkeleton} from "./SheetSkeleton";
import type {ApiResponse} from "./api";
import {displayMemberName} from "./teamSeats";
const names:Record<string,string>={chii:"小叽",gemini:"Gemini",grok:"Grok"};
const memberName=(id:string|null|undefined)=>id?(names[id]??displayMemberName(id)):"成员";
export const DEBATE_LABELS:Record<string,string>={OPEN:"等小叽主持",RUNNING:"辩论中",SUMMARIZING:"正在整理结论",DONE:"已结束"};
const label=DEBATE_LABELS;
const stance:Record<string,string>={support:"支持",oppose:"反对",mixed:"条件支持"};
type Detail=ApiResponse<typeof api,"readDebate">;
function LocalReaction({id,questions}:{id:string;questions:string[]}){
  const key="debate-jade:"+id;
  function load():Record<string,string>{try{return JSON.parse(localStorage.getItem(key)||"{}");}catch{return {};}}
  const [values]=useState(load);
  return <>{values.adopt==="yes"&&<p>当时已采纳</p>}{values.flower==="yes"&&<p>当时送了小红花</p>}{questions.map((q,i)=><p key={i}>{i+1}. {q}{values["q"+i] ? " · "+values["q"+i] : ""}</p>)}</>;
}
function Summary({d}:{d:Detail}){
  const s=d.summary;if(!s)return null;
  return <article className="room-sticky debate-summary"><h3>总结</h3>{s.kind==="mechanical"&&<small>这是自动拼的简易总结，没让 AI 认真写</small>}<p><b>共识：</b>{s.consensus}</p>{s.differences.map((x,i)=><p key={i}><b>分歧 {i+1}：</b>{x}</p>)}<p><b>最尖锐的一点：</b>{s.hardest}</p><LocalReaction id={d.id} questions={s.questions}/></article>;
}
function Stances({d}:{d:Detail}){
  const rows=Object.entries(d.board);
  const count=(s:string)=>d.turns.filter(t=>t.position===s&&t.round>1&&t.status==="OK").length;
  return <section className="debate-stance"><h4>立场变化</h4><div className="round-options">{["坚持","让步","倒戈"].map(s=><span key={s}>{s} {count(s)}</span>)}</div>{rows.map(([id,v])=>{const first=d.turns.find(t=>t.member===id&&t.status==="OK");return <p key={id}><b>{memberName(id)}</b> · {stance[first?.side??""]??"—"} → {stance[v.side]??v.side} · {v.tldr}</p>;})}</section>;
}
export function DebateDetail({id,onBack}:{id:string;onBack:()=>void}){
  const q=useQuery({queryKey:["debate",id,"archiveOnly"],queryFn:()=>api.readDebate({id,archiveOnly:true}),refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:15000,gcTime:30*60000});
  const d=q.data;
  return <><button className="round-back" onClick={onBack}>‹ 返回会议记录</button>{q.isError&&<p role="alert">记录暂时打不开 <button onClick={()=>void q.refetch()}>重试</button></p>}{!d&&!q.isError&&<SheetSkeleton/>}{d&&<>
    <h3>{d.question}</h3><p className="round-muted">旧记录 · {label[d.state]}</p>
    {!d.blind&&<Stances d={d}/>}
    <p className="round-muted">第 {d.round} 轮（共 {d.maxRounds} 轮）· 发言进度 {d.turns.length}/{d.maxTurns}</p>
    {d.active_speaker&&<p>记录里的发言者：{memberName(d.active_speaker)}</p>}
    {d.redTeam&&<p>Grok 临时加入，专门唱反调{d.redGuestReplaces?"，顶替 "+memberName(d.redGuestReplaces)+" 第二轮的发言":""}</p>}
    {d.blind&&<p>第一轮：大家先各自写，写完再一起公开，现在还看不到彼此写了什么。</p>}
    {d.focus.length>0&&<p>当时讨论的点：{d.focus.join("；")}</p>}
    <ChatThread key={id} id={id} count={d.turns.length+(d.summary?1:0)}>
      <ChatMessage member="jade">{d.question}</ChatMessage>
      {d.turns.map(t=><ChatMessage key={t.id} member={t.member} sealed={d.blind&&t.status!=="TIMEOUT"}>
        {t.status==="TIMEOUT"?<span>这轮没赶上，先让下一位说。</span>:d.blind?<span>🔒 发言已密封，当时尚未公开</span>:<><small>第 {t.round} 轮</small>{t.tldr&&<strong className="villa-chat-tldr">{t.tldr}</strong>}{t.body&&<p className="debate-body">{t.body}</p>}{t.challenge&&<small>回应：{memberName(t.challenge)}</small>}{t.weight===.5&&<small>和上一轮说的差不多</small>}{t.truncated&&<small>太长了，已截短</small>}</>}
      </ChatMessage>)}
      {d.summary&&<ChatMessage member="chii"><Summary d={d}/></ChatMessage>}
    </ChatThread>
  </>}</>;
}

