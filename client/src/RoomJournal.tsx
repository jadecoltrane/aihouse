import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { SheetSkeleton } from "./SheetSkeleton";
import "./roomJournal.css";

type JournalData = ApiResponse<typeof api, "getRoomJournal">;

export function useRoomJournal(enabled = true) {
  // staleTime+gcTime 保温：关抽屉不丢缓存，同一会话重开先出上次内容再后台刷新。
  return useQuery({ queryKey: ["roomJournal"], queryFn: () => api.getRoomJournal({}), enabled, refetchInterval: 60000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 60000, gcTime: 30 * 60000 });
}

// 旧手账数据与读取接口原样保留；不再提供独立手账页面。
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
