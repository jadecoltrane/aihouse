import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { RoundTable } from "./RoundTable";
import { SheetSkeleton } from "./SheetSkeleton";
import "./roomJournal.css";

const NAMES: Record<string,string> = {chii:"小叽",gemini:"Gemini",codex:"旧 GPT","gpt-chat":"GPT Chat","gpt-astra":"GPT Astra",grok:"Grok"};
export function RoomJournal({initialTab,onLongRead,onTabChange}:{initialTab:"journal"|"projects";onLongRead:()=>void;onTabChange:(tab:"journal"|"projects"|"house")=>void}) {
  const [tab,setTab]=useState<"journal"|"projects"|"house">(initialTab);
  function changeTab(next:"journal"|"projects"|"house"){setTab(next);onTabChange(next);}
  const [expanded,setExpanded] = useState<string[]>([]);
  const [draft,setDraft] = useState<string|null>(null);
  const [revision,setRevision] = useState("");
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  // staleTime+gcTime 保温：关抽屉不丢缓存，同一会话重开先出上次内容再后台刷新。
  const query = useQuery({queryKey:["roomJournal"],queryFn:()=>api.getRoomJournal({}),enabled:tab!=="projects",refetchInterval:60000,refetchOnWindowFocus:false,refetchOnReconnect:false,staleTime:60000,gcTime:30*60000});
  const data = query.data;
  const names = {...NAMES,...Object.fromEntries((data?.context.residents??[]).map(m=>[m.id,m.name]))};
  async function save() {
    if (draft===null) return;
    setSaving(true);setError("");
    try { await api.editRoomRules({rules:draft.split("\n").map(x=>x.trim()).filter(Boolean),revision});setDraft(null);await query.refetch(); }
    catch { setError("屋规没存上，刷新后再试一次。"); }
    finally {setSaving(false);}
  }
  return <div className={"villa-journal"+(tab==="journal"?" villa-journal-paper":"")}>
    <nav className="room-tabs" aria-label="手账栏目"><button aria-pressed={tab==="journal"} onClick={()=>changeTab("journal")}>手账</button><button aria-pressed={tab==="projects"} onClick={()=>changeTab("projects")}>议事</button><button aria-pressed={tab==="house"} onClick={()=>changeTab("house")}>屋里</button></nav>
    <div className="room-scroll">
          {tab!=="projects"&&query.isError&&<p role="status">手账暂时没取到，<button onClick={()=>void query.refetch()}>再试一次</button></p>}
          {tab!=="projects"&&!data&&!query.isError&&<SheetSkeleton/>}
          {data&&tab==="journal"&&<>
            {!data.messages.length&&<p className="room-empty">茶几上放着一本新手账，等大家顺路留下第一笔。</p>}
            {[...data.messages].reverse().map(m=>{
              const long=Array.from(m.body).length>80;
              const full=expanded.includes(m.id);
              return <article className="room-note" key={m.id}>
                <div className="room-meta">{names[m.author]??m.author} · {m.spot} · {m.mood}<time dateTime={m.time}>{new Date(m.time).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time></div>
                {m.reply_to&&<small>回应 {data.messages.find(x=>x.id===m.reply_to)?.summary??"旧留言"}</small>}
                {long?<button className="room-note-body" aria-expanded={full} onClick={()=>{setExpanded(xs=>full?xs.filter(x=>x!==m.id):[...xs,m.id]);if(!full)onLongRead();}}><strong>{m.summary}</strong><span className={full?"":"room-preview"}>{m.body}</span></button>:<p>{m.body}</p>}
              </article>;
            })}
          </>}
          {tab==="projects"&&<RoundTable onLongRead={onLongRead}/>}
          {data&&tab==="house"&&<>
            <p>{data.context.mood}</p>
            <div className="room-residents">{data.context.residents.map(m=><article key={m.id} className={m.reserved?"room-resident reserved":"room-resident"}><strong>{m.name}</strong><p>{m.card}</p></article>)}</div>
            <h3>屋规便签</h3>
            {draft===null?<div className="room-sticky">{data.context.rules.map((rule,i)=><p key={i}>{rule}</p>)}<button onClick={()=>{setDraft(data.context.rules.join("\n"));setRevision(data.revision);}}>编辑屋规</button></div>:<div className="room-sticky"><textarea aria-label="屋规，每行一条" value={draft} onChange={e=>setDraft(e.target.value)} rows={5}/><button disabled={saving} onClick={()=>void save()}>保存</button> <button disabled={saving} onClick={()=>{setDraft(null);setError("");}}>取消</button>{error&&<p role="alert">{error}</p>}</div>}
            <h3>共同记忆</h3>{data.context.memories.map((m,i)=><p key={i}>{m}</p>)}
            <details className="room-count"><summary>AI 每次进来先读多少背景</summary><p>背景最多读 {data.tokenUpperBound} / 800（这是上限估算，不是实际用量）。</p>{Object.entries(data.readers).map(([id,c])=><p key={id}>{names[id]??id}：进来读了 {c.contextTokens??"还没读"} · 顺路看手账读了 {c.readTokens??"还没读"} / 1500</p>)}</details>
          </>}
    </div>
  </div>;
}
