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
    const lines = draft.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lines.length) { setError("屋规不能清空，至少留一条。"); return; }
    if (lines.length > 40) { setError("屋规最多 40 条。"); return; }
    if (lines.some(l => new TextEncoder().encode(l).length > 400)) { setError("每条屋规最多 400 字节，请缩短。"); return; }
    if (new TextEncoder().encode(lines.join("\n")).length > 800) { setError("屋规总长超过 800 字节，请精简。"); return; }
    setSaving(true); setError("");
    try { await api.editRoomRules({ rules: lines, revision }); setDraft(null); try { sessionStorage.removeItem("aihouse:rules-draft"); } catch { /* 已保存 */ } await qc.invalidateQueries({ queryKey: ["roomJournal"] }); }
    catch (e) { setError(e instanceof Error && e.message ? "屋规没存上：" + e.message : "屋规没存上，刷新后再试一次。草稿已保留。"); }
    finally { setSaving(false); }
  }
  if (!data) return <SheetSkeleton />;
  return <div className="room-house">
    <p className="room-mood">{data.context.mood}</p>
    <h3>屋规便签</h3>
    {draft === null
      ? <div className="room-sticky">
        {/* 展示以存储为准（审计 P1）：存的是哪套就显示哪套，
            不再永远先展示写死四条。 */}
        {(legacy ? HOUSE_RULES : data.context.rules).map((rule, i) =>
          <div key={i} className="house-rule">
            {sameRules(legacy ? HOUSE_RULES : data.context.rules, HOUSE_RULES) && RULE_TITLES[i] && <strong>{RULE_TITLES[i]}</strong>}
            <p>{rule}</p></div>)}
        {saving && <p role="status">正在保存新版屋规…</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={saving} onClick={() => { setDraft((legacy ? HOUSE_RULES : data.context.rules).join("\n")); setRevision(data.revision); setError(""); }}>编辑便签</button>
      </div>
      : <div className="room-sticky"><textarea aria-label="屋规，每行一条" value={draft} disabled={saving} onChange={(e) => { setDraft(e.target.value); try { sessionStorage.setItem("aihouse:rules-draft", e.target.value); } catch { /* 内存草稿 */ } }} rows={5} /><button disabled={saving} onClick={() => void save()}>保存</button> <button disabled={saving} onClick={() => { setDraft(null); setError(""); }}>取消</button>{error && <p role="alert">{error}</p>}</div>}
    <h3>共同记忆</h3>
    {data.context.memories.length ? data.context.memories.map((m, i) => <p key={i}>{m}</p>) : <p>还没有共同记忆。</p>}
  </div>;
}
