import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { SheetSkeleton } from "./SheetSkeleton";
import "./roomJournal.css";

// Four concise lines fit the existing journal's 800-byte context ceiling.
// Only replace the known old defaults, never Jade's own edited rules.
const LEGACY_RULES = ["派活才醒；串门不互唤。", "留言可过，不派活。", "屋规由 Jade 编辑。"];
const HOUSE_RULES = ["23–7点免扰，群聊2–3次，私聊各1次，不催。", "聊天不派活，不编成果。", "Jade看完再拍板，不自动继续。", "四人互尊，不代言。"];
const RULE_TITLES = ["作息与免打扰", "聊天与干活", "拍板与节奏", "四人相处"];
const sameRules = (a: string[], b: string[]) => a.length === b.length && a.every((line, i) => line === b[i]);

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
  const attempted = useRef<string | null>(null);
  const legacy = Boolean(data && sameRules(data.context.rules, LEGACY_RULES));
  // First opening after update: persist only the unchanged legacy defaults
  // through the existing revision-checked journal rules path.
  useEffect(() => {
    if (!data || !legacy || attempted.current === data.revision) return;
    attempted.current = data.revision;
    setSaving(true);
    void api.editRoomRules({ rules: HOUSE_RULES, revision: data.revision })
      .then(() => qc.invalidateQueries({ queryKey: ["roomJournal"] }))
      .catch(() => setError("新版屋规暂时没存上，原来的屋规没有被覆盖。"))
      .finally(() => setSaving(false));
  }, [data, legacy, qc]);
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
      ? <div className="room-sticky">
        {RULE_TITLES.map((title, i) => <div key={title} className="house-rule"><strong>{title}</strong><p>{[
          "晚上23点到早上7点不主动聊天。白天群聊2～3次，每人私聊最多1次；没看就攒着，不催你。",
          "屋里只聊天，不派活。真干活走原来的路，真正的成果才记下来。",
          "Jade看完再拍板；不自己跳到下一步，不倒计时催。",
          "小叽、Gemini、Grok、GPT 四人互相尊重，各有自己的想法，不替别人说话。",
        ][i]}</p></div>)}
        {!legacy && !sameRules(data.context.rules, HOUSE_RULES) && <><strong>你另存的屋规</strong>{data.context.rules.map((rule, i) => <p key={i}>{rule}</p>)}</>}
        {saving && <p role="status">正在保存新版屋规…</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={saving} onClick={() => { setDraft((legacy ? HOUSE_RULES : data.context.rules).join("\n")); setRevision(data.revision); setError(""); }}>编辑便签</button><p className="round-muted">作息由系统定时安排，修改便签不会改变定时。</p>
      </div>
      : <div className="room-sticky"><textarea aria-label="屋规，每行一条" value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} /><button disabled={saving} onClick={() => void save()}>保存</button> <button disabled={saving} onClick={() => { setDraft(null); setError(""); }}>取消</button>{error && <p role="alert">{error}</p>}</div>}
    <h3>共同记忆</h3>
    {data.context.memories.map((m, i) => <p key={i}>{m}</p>)}
  </div>;
}
