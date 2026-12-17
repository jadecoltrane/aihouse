import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { MemberHead, type Figure } from "./team";
import { displayMemberName } from "./teamSeats";
import { SheetSkeleton } from "./SheetSkeleton";
import "./roomJournal.css";

const NAMES: Record<string, string> = { chii: "小叽", gemini: "Gemini", codex: "GPT", "gpt-chat": "GPT", "gpt-astra": "GPT", gpt: "GPT", grok: "Grok" };
const FIGURES: Record<string, Figure> = { chii: "chick", gemini: "gemini", grok: "grok" };
type JournalData = ApiResponse<typeof api, "getRoomJournal">;

export function useRoomJournal(enabled = true) {
  // staleTime+gcTime 保温：关抽屉不丢缓存，同一会话重开先出上次内容再后台刷新。
  return useQuery({ queryKey: ["roomJournal"], queryFn: () => api.getRoomJournal({}), enabled, refetchInterval: 60000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 60000, gcTime: 30 * 60000 });
}

function names(data: JournalData | undefined): Record<string, string> {
  return { ...NAMES, ...Object.fromEntries((data?.context.residents ?? []).map((m) => [m.id, displayMemberName(m.name)])) };
}

/**
 * 手账页：卡片 16px 圆角暖白，作者小头像，地点/心情浅色胶囊，
 * 时间弱化放右上角；长文先给摘要预览，展开/收起是明确的按钮。
 * 有卡等拍板时，顶部一条提示点一下就切到工作台页签。
 */
export function JournalView({ data, waitingCount, onOpenWorkbench, onLongRead }: { data: JournalData | undefined; waitingCount: number; onOpenWorkbench: () => void; onLongRead: () => void }) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const nameOf = names(data);
  if (!data) return <SheetSkeleton />;
  return <div>
    {waitingCount > 0 && <button type="button" className="room-banner" onClick={onOpenWorkbench}>有 {waitingCount} 张卡停在工作台等你拍板，点这里去看 ›</button>}
    {!data.messages.length && <p className="room-empty">茶几上放着一本新手账，等大家顺路留下第一笔。</p>}
    {[...data.messages].reverse().map((m) => {
      const long = Array.from(m.body).length > 80;
      const full = expanded.includes(m.id);
      return <article className="room-note" key={m.id}>
        <div className="room-note-head">
          <MemberHead figure={FIGURES[m.author] ?? "codex"} status="idle" size={28} />
          <strong className="room-note-name">{nameOf[m.author] ?? m.author}</strong>
          {m.spot && <span className="room-pill">{m.spot}</span>}
          {m.mood && <span className="room-pill">{m.mood}</span>}
          <time className="room-note-time" dateTime={m.time}>{new Date(m.time).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time>
        </div>
        {m.reply_to && <small className="room-reply">回应 {data.messages.find((x) => x.id === m.reply_to)?.summary ?? "旧留言"}</small>}
        {long ? <>
          <p className="room-note-summary">{m.summary}</p>
          <p className={full ? "room-note-body-full" : "room-note-body room-preview"}>{m.body}</p>
          <button type="button" className="room-expand" aria-expanded={full} onClick={() => { setExpanded((xs) => full ? xs.filter((x) => x !== m.id) : [...xs, m.id]); if (!full) onLongRead(); }}>{full ? "收起" : "展开全文"}</button>
        </> : <p className="room-note-body-full">{m.body}</p>}
      </article>;
    })}
  </div>;
}

/**
 * 屋里收进抽屉右上角小图标：只剩屋规便签（可编辑）和共同记忆。
 * 住户卡和 token 调试信息都撤了。
 */
export function HouseView({ data }: { data: JournalData | undefined }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [revision, setRevision] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  async function save() {
    if (draft === null) return;
    setSaving(true); setError("");
    try { await api.editRoomRules({ rules: draft.split("\n").map((x) => x.trim()).filter(Boolean), revision }); setDraft(null); await qc.invalidateQueries({ queryKey: ["roomJournal"] }); }
    catch { setError("屋规没存上，刷新后再试一次。"); }
    finally { setSaving(false); }
  }
  if (!data) return <SheetSkeleton />;
  return <div className="room-house">
    <p className="room-mood">{data.context.mood}</p>
    <h3>屋规便签</h3>
    {draft === null
      ? <div className="room-sticky">{data.context.rules.map((rule, i) => <p key={i}>{rule}</p>)}<button onClick={() => { setDraft(data.context.rules.join("\n")); setRevision(data.revision); }}>编辑屋规</button></div>
      : <div className="room-sticky"><textarea aria-label="屋规，每行一条" value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} /><button disabled={saving} onClick={() => void save()}>保存</button> <button disabled={saving} onClick={() => { setDraft(null); setError(""); }}>取消</button>{error && <p role="alert">{error}</p>}</div>}
    <h3>共同记忆</h3>
    {data.context.memories.map((m, i) => <p key={i}>{m}</p>)}
  </div>;
}
