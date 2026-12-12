import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { RoundTable, RoundTableTab } from "./RoundTable";
import "./roomJournal.css";

const NAMES: Record<string,string> = {chii:"小叽",gemini:"Gemini",codex:"旧 GPT","gpt-chat":"GPT Chat","gpt-astra":"GPT Astra",grok:"Grok"};
const SEEN_KEY = "villa-journal-seen";
function getSeen() { try { return localStorage.getItem(SEEN_KEY) ?? ""; } catch { return ""; } }
export function RoomJournal() {
  const [open,setOpen] = useState(false);
  const [tab,setTab] = useState<"journal"|"projects"|"house">("journal");
  const [seen,setSeen] = useState(getSeen);
  const [expanded,setExpanded] = useState<string[]>([]);
  const [draft,setDraft] = useState<string|null>(null);
  const [revision,setRevision] = useState("");
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  const start = useRef<number|null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const query = useQuery({queryKey:["roomJournal"],queryFn:()=>api.getRoomJournal({}),refetchInterval:60000,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const data = query.data;
  const names = {...NAMES,...Object.fromEntries((data?.context.residents??[]).map(m=>[m.id,m.name]))};
  const newest = data?.messages.at(-1)?.id ?? "";
  useEffect(()=>{
    if (open && newest && tab==="journal") { setSeen(newest); try { localStorage.setItem(SEEN_KEY,newest); } catch {} }
  },[open,newest,tab]);
  const close = ()=>{setOpen(false);setDraft(null);setError("");};
  async function save() {
    if (draft===null) return;
    setSaving(true);setError("");
    try { await api.editRoomRules({rules:draft.split("\n").map(x=>x.trim()).filter(Boolean),revision});setDraft(null);await query.refetch(); }
    catch { setError("屋规未保存：字数预算、分支冲突或服务配置，请刷新后重试。"); }
    finally {setSaving(false);}
  }
  return <>
    <button type="button" className={"room-bookmark"+(!open&&newest&&newest!==seen?" room-bookmark-new":"")} aria-label="打开别墅手账" onClick={()=>{setOpen(true);void query.refetch();}}>
      <svg width="17" height="20" viewBox="0 0 17 20" fill="none" aria-hidden="true"><path d="M3 2h11v16l-5.5-4L3 18z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>手账
    </button>
    {open&&createPortal(<div className="room-overlay" role="dialog" aria-modal="true" aria-label="别墅手账" onKeyDown={e=>{if(e.key==="Escape")close();}}>
      <button className="room-backdrop" aria-label="合上手账" onClick={close}/>
      <section className="room-sheet" onTouchStart={e=>{start.current=e.touches[0]?.clientY??null;}} onTouchMove={e=>{const y=e.touches[0]?.clientY;if(y!==undefined&&start.current!==null&&y-start.current>72&&(scroll.current?.scrollTop??0)<=0){start.current=null;close();}}} onTouchEnd={()=>{start.current=null;}}>
        <button className="room-handle" aria-label="下拉或点击合上" onClick={close}><span/></button>
        <div className="room-heading">客厅 · 别墅手账</div>
        <nav className="room-tabs" aria-label="手账栏目"><button aria-pressed={tab==="journal"} onClick={()=>setTab("journal")}>手账</button><RoundTableTab active={tab==="projects"} onClick={()=>setTab("projects")}/><button aria-pressed={tab==="house"} onClick={()=>setTab("house")}>屋里</button></nav>
        <div className="room-scroll" ref={scroll}>
          {tab!=="projects"&&query.isError&&<p role="status">手账暂时没取到，<button onClick={()=>void query.refetch()}>再试一次</button></p>}
          {tab!=="projects"&&!data&&!query.isError&&<p>翻开手账中…</p>}
          {data&&tab==="journal"&&<>
            {!data.messages.length&&<p className="room-empty">茶几上放着一本新手账，等大家顺路留下第一笔。</p>}
            {[...data.messages].reverse().map(m=>{
              const long=Array.from(m.body).length>80;
              const full=expanded.includes(m.id);
              return <article className="room-note" key={m.id}>
                <div className="room-meta">{names[m.author]??m.author} · {m.spot} · {m.mood}<time dateTime={m.time}>{new Date(m.time).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time></div>
                {m.reply_to&&<small>回应 {data.messages.find(x=>x.id===m.reply_to)?.summary??"旧留言"}</small>}
                {long?<button className="room-note-body" aria-expanded={full} onClick={()=>setExpanded(xs=>full?xs.filter(x=>x!==m.id):[...xs,m.id])}><strong>{m.summary}</strong><span className={full?"":"room-preview"}>{m.body}</span></button>:<p>{m.body}</p>}
              </article>;
            })}
          </>}
          {tab==="projects"&&<RoundTable/>}
          {data&&tab==="house"&&<>
            <p>{data.context.mood}</p>
            <div className="room-residents">{data.context.residents.map(m=><article key={m.id} className={m.reserved?"room-resident reserved":"room-resident"}><strong>{m.name}</strong><p>{m.card}</p></article>)}</div>
            <h3>屋规便签</h3>
            {draft===null?<div className="room-sticky">{data.context.rules.map((rule,i)=><p key={i}>{rule}</p>)}<button onClick={()=>{setDraft(data.context.rules.join("\n"));setRevision(data.revision);}}>编辑屋规</button></div>:<div className="room-sticky"><textarea aria-label="屋规，每行一条" value={draft} onChange={e=>setDraft(e.target.value)} rows={5}/><button disabled={saving} onClick={()=>void save()}>保存</button> <button disabled={saving} onClick={()=>{setDraft(null);setError("");}}>取消</button>{error&&<p role="alert">{error}</p>}</div>}
            <h3>共同记忆</h3>{data.context.memories.map((m,i)=><p key={i}>{m}</p>)}
            <details className="room-count"><summary>AI 读入预算（保守上界）</summary><p>背景：{data.tokenUpperBound} / 800；不是模型实际 token 数。</p>{Object.entries(data.readers).map(([id,c])=><p key={id}>{names[id]??id}：背景 {c.contextTokens??"未读"} · 串门 {c.readTokens??"未读"} / 1500</p>)}</details>
          </>}
        </div>
      </section>
    </div>,document.body)}
  </>;
}
