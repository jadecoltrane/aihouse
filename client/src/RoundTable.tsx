import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { ChatMessage,ChatThread } from "./VillaChat";
import { SheetSkeleton } from "./SheetSkeleton";
import type { ApiResponse } from "./api";
import { displayMemberName } from "./teamSeats";

const NAMES:Record<string,string>={chii:"小叽",gemini:"Gemini",grok:"Grok"};
const memberName=(id:string|null|undefined)=>id?(NAMES[id]??displayMemberName(id)):"成员";
export const ROUND_STATES:Record<string,string>={OPEN:"等小叽主持",OPINIONS:"收集意见",DECISION:"等你拍板",EXECUTING:"执行中",REVIEWING:"验收中",SIGN_OFF:"等你收尾",ARCHIVED:"已归档",PAUSED:"已暂停",CANCELLED:"已取消"};
type Detail=ApiResponse<typeof api,"readRoundTable">;
function OpinionCompare({data}:{data:Detail}){
 const {meta,opinions,blind}=data;
 const submitted=meta.timeline.filter(e=>e.kind==="opinion_submitted"&&e.round===1);
 return <div>
   <p className="round-muted">收到 {submitted.length} / {meta.participants.length} 份意见</p>
   {blind?<>{submitted.map((e,i)=><ChatMessage key={e.member??i} member={e.member??"chii"} sealed>🔒 意见已密封，等大家到齐再公开</ChatMessage>)}</>:submitted.map(e=>{const id=e.member??"",o=opinions[id];return o?.first&&<ChatMessage key={id} member={id}><p><b>立场：</b>{o.first.stance}</p><p><b>论据：</b>{o.first.evidence}</p><p><b>风险：</b>{o.first.risk}</p></ChatMessage>;})}
   {!blind&&Object.entries(opinions).map(([id,o])=>o.challenge&&<ChatMessage key={id+"-challenge"} member={id}><b>回应</b><p>{o.challenge.stance}</p><p>{o.challenge.evidence}</p><p>{o.challenge.risk}</p></ChatMessage>)}
   <details className="room-count"><summary>谁看过、能看到谁的（记录）</summary>{meta.timeline.filter(e=>e.kind==="view").map((e,i)=><p key={i}>{memberName(e.member)} · {e.blind?"还没公开":"已公开"} · 能看到：{e.visible?.map(memberName).join("、")||"谁的都看不到"}</p>)}</details>
 </div>;
}
function Decision({data}:{data:Detail}){
  const {meta}=data;
  if(meta.frozen_spec)return <article className="room-sticky"><strong>当时定下来的方案</strong>{meta.frozen_spec.clauses.map((c,i)=><p key={i}>{c.question}：{c.choice} — {c.spec}</p>)}<p>验收：{meta.frozen_spec.acceptance}</p><p>执行 {memberName(meta.frozen_spec.executor)} · 验收 Gemini</p></article>;
  const card=meta.card;
  if(!card)return null;
  return <article className="room-sticky"><strong>当时等你拍板的问题</strong><p>{card.summary}</p>{card.questions.map(q=><div key={q.id}><b>{q.label}</b>{q.options.map(o=><p key={o.id}>{o.label}：{o.spec}</p>)}</div>)}<p>验收标准：{card.acceptance}</p></article>;
}
export function ProjectDetail({id,onBack}:{id:string;onBack:()=>void}){
  const detail=useQuery({queryKey:["roundProject",id],queryFn:()=>api.readRoundTable({id}),refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:15000,gcTime:30*60000});
  const data=detail.data;
  return <><button className="round-back" onClick={onBack}>‹ 返回会议记录</button>{detail.isError&&<p role="alert">暂时无法读取项目。<button onClick={()=>void detail.refetch()}>重试</button></p>}{!data&&!detail.isError&&<SheetSkeleton/>}{data&&<>
    <h3>{data.meta.question}</h3><p className="round-muted">旧记录 · {data.meta.frozen_spec?"已定下来":ROUND_STATES[data.meta.state]}</p>
    <ChatThread key={id} id={id} count={data.meta.timeline.filter(e=>e.kind==="opinion_submitted"||e.kind==="decision_ready").length}>
      <ChatMessage member="jade">{data.meta.question}</ChatMessage>
      <OpinionCompare data={data}/>
      {(data.meta.card||data.meta.frozen_spec)&&<ChatMessage member="chii"><Decision data={data}/></ChatMessage>}
    </ChatThread>
  </>}</>;
}

