import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import { ChatMessage, CHAT_NAMES } from "./VillaChat";
import { SheetSkeleton } from "./SheetSkeleton";

type Turn = ApiResponse<typeof api, "sendDailyChat">;
type Channel = Turn["conversationId"];
type Pending = { requestId: string; message: string };
export const chatLabel = (channel: Channel): string => channel === "group" ? "全屋群聊" : (CHAT_NAMES[channel] ?? channel);

export const unreadKey = ["dailyChatUnread"];
export function useDailyChatUnread() {
  return useQuery({ queryKey: unreadKey, queryFn: () => api.dailyChatUnread({}),
    staleTime: 5000, refetchInterval: 15000, refetchIntervalInBackground: false });
}
export function ChatUnreadBadge({ count }: { count: number }) {
  return count > 0 ? <span aria-label={count + "条未读消息"} className="chat-unread-badge">{count > 99 ? "99+" : count}</span> : null;
}

// Arrival catch-up only: the browser calls this upon arrival or returning
// to the foreground, for windows the hourly background trigger has not
// already filled (both share the same server-side claims and limits).
// The server owns all time/limit checks.
let arrivalInFlight = false;
let lastArrival = 0;
export function DailyChatPresence() {
  const qc = useQueryClient();
  useEffect(() => {
    async function arrive() {
      if (document.visibilityState !== "visible" || arrivalInFlight || Date.now() - lastArrival < 15000) return;
      lastArrival = Date.now();
      arrivalInFlight = true;
      try {
        // Existing read-only receipt reconciliation (never creates or wakes tasks).
        await api.listDispatchTasks({}).catch(() => {});
        if (document.visibilityState === "visible") await api.catchUpDailyChat({});
      } catch { /* no fake messages; the next arrival may try an eligible window */ }
      finally {
        arrivalInFlight = false;
        void qc.invalidateQueries({ queryKey: ["dailyChat"] });
        void qc.invalidateQueries({ queryKey: unreadKey });
      }
    }
    void arrive();
    const onReturn = () => { if (document.visibilityState === "visible") void arrive(); };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [qc]);
  return null;
}

export function DailyChat({ channel }: { channel: Channel }) {
  // Generation changes remount this thread (including pending, pagination and
  // reveal state), even when another tab clears it.
  const query = useQuery({ queryKey: ["dailyChat", channel], queryFn: () => api.listDailyChat({ channel }),
    refetchInterval: 5000, refetchIntervalInBackground: false, staleTime: 0 });
  return <section className="daily-chat" aria-label={chatLabel(channel)}>
    {query.isPending ? <SheetSkeleton /> : query.isError && !query.data ? <p role="alert">聊天暂时打不开。<button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>
      : query.data && <Conversation key={channel + ":" + query.data.generation} channel={channel} generation={query.data.generation} /> }
  </section>;
}

function Conversation({ channel, generation }: { channel: Channel; generation: number }) {
  const qc = useQueryClient();
  const queryKey = ["dailyChat", channel];
  const query = useQuery({
    queryKey, queryFn: () => api.listDailyChat({ channel }),
    refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 0,
    refetchInterval: false,
  });
  const unread = useDailyChatUnread();
  const unreadCount = unread.data?.counts.find(c => c.channel === channel)?.count ?? 0;
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const clearingRef = useRef(false);
  const marked = useRef(new Set<number>());
  const [foreground, setForeground] = useState(document.visibilityState === "visible");
  const [atBottom, setAtBottom] = useState(true);
  useEffect(() => {
    const update = () => setForeground(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const [error, setError] = useState("");
  const [reveal, setReveal] = useState<{requestId: string; count: number; total: number} | null>(null);
  const [older, setOlder] = useState<Turn[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const active = useRef(true);
  const sending = useRef(false);
  const thread = useRef<HTMLDivElement>(null);
  const didOpen = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  // The complete round is already saved on the server. Only its visibility
  // changes here; no requests, mutations or DB writes are performed by timers.
  useEffect(() => {
    if (!reveal || reveal.total === 0) return;
    if (reveal.count >= reveal.total) {
      setReveal(null);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setReveal(current => current ? {
      ...current, count: reduced ? current.total : current.count + 1,
    } : null), reduced ? 0 : (reveal.count === 0 ? 320 : 750));
    return () => window.clearTimeout(timer);
  }, [reveal]);
  useEffect(() => {
    if (thread.current && ((!didOpen.current && query.data) || pending || reveal || pinned.current)) {
      thread.current.scrollTop = thread.current.scrollHeight;
      if (query.data) didOpen.current = true;
    }
  }, [query.data, pending, reveal]);
  // 键盘升降时抽屉连续变高变矮，消息区跟着缩放：原本贴底看最新
  // 消息时保持贴底，避免最新一条被输入框挤出可视区又闪回来；
  // 正在翻旧记录时不抢滚动位置。
  const pinned = useRef(true);
  useEffect(() => {
    const el = thread.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const turns = [...new Map([...older, ...(query.data?.turns ?? [])].map(t => [t.seq, t])).values()].sort((a, b) => a.seq - b.seq);
  const pendingStored = pending && turns.some(t => t.requestId === pending.requestId);
  const generating = turns.some(t => t.kind === "jade" && t.status === "generating");
  const locked = clearing || busy || Boolean(reveal) || generating;
  const latest = query.data?.turns ?? [];

  function saveInCache(turn: Turn) {
    qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, previous => {
      if (!previous || previous.generation !== turn.generation || clearingRef.current || !active.current) return previous;
      const list = [...(previous?.turns ?? []).filter(t => t.requestId !== turn.requestId), turn].sort((a, b) => a.seq - b.seq);
      return { generation: turn.generation, turns: list.slice(-30), hasMore: Boolean(previous?.hasMore || list.length > 30) };
    });
    // A retry can update a turn from an earlier page.
    if (active.current) setOlder(items => items.map(t => t.requestId === turn.requestId ? turn : t));
  }

  async function send(draft: Pending) {
    if (sending.current || reveal || clearingRef.current || confirmClear) return;
    sending.current = true;
    setPending(draft);
    setBusy(true);
    setError("");
    // Hide even a concurrent history fetch of this round until this request
    // returns; if unmounted, re-opening simply shows persisted history.
    setReveal({ requestId: draft.requestId, count: 0, total: 0 });
    try {
      const result = await api.sendDailyChat({ channel, generation, ...draft });
      if (!active.current || clearingRef.current) return;
      await qc.cancelQueries({ queryKey });
      if (!active.current || clearingRef.current || qc.getQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey)?.generation !== generation) return;
      saveInCache(result);
      void qc.invalidateQueries({ queryKey: unreadKey });
      if (active.current) {
        setPending(null);
        if (result.status === "complete") setReveal({ requestId: result.requestId, count: 0, total: result.replies.length });
        else {
          setReveal(null);
          if (result.status === "failed") setError("这轮没能生成完整回复，消息已保留，可以重试。");
        }
      }
    } catch {
      if (active.current && !clearingRef.current) {
        setReveal(null);
        setError("这次没有收到回复，可以重试同一条消息。");
        // A request with a lost response might already be saved.
        void query.refetch();
      }
    } finally {
      sending.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function loadOlder() {
    const before = turns[0]?.seq;
    if (!before || loadingOlder || clearingRef.current) return;
    setLoadingOlder(true);
    setError("");
    try {
      const result = await api.listDailyChat({ channel, before });
      if (active.current && !clearingRef.current && result.generation === generation) {
        setOlder(items => [...result.turns, ...items]);
        setOlderMore(result.hasMore);
      }
    } catch {
      if (active.current) setError("更早的聊天记录暂时打不开，可以再试一次。");
    } finally {
      if (active.current) setLoadingOlder(false);
    }
  }

  useEffect(() => {
    if (pending && !busy && latest.some(t => t.requestId === pending.requestId)) setPending(null);
  }, [pending, busy, latest]);

  // A completed, shown round counts as read only while Jade is looking at this
  // conversation. No read mutation on background pages or unrevealed replies.
  useEffect(() => {
    if (!foreground || !atBottom || clearing || reveal || busy || confirmClear) return;
    const seqs = turns.filter(t => t.status === "complete" && t.unreadCount > 0 && !marked.current.has(t.seq)).map(t => t.seq).slice(0, 100);
    if (!seqs.length) return;
    seqs.forEach(seq => marked.current.add(seq));
    void api.markDailyChatRead({ channel, generation, seqs }).then(() => {
      void qc.invalidateQueries({ queryKey: unreadKey });
      if (!active.current || clearingRef.current) return;
      qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, prev => prev?.generation === generation ? {
        ...prev, turns: prev.turns.map(t => seqs.includes(t.seq) ? { ...t, unreadCount: 0 } : t),
      } : prev);
      setOlder(items => items.map(t => seqs.includes(t.seq) ? { ...t, unreadCount: 0 } : t));
    }).catch(() => seqs.forEach(seq => marked.current.delete(seq)));
  }, [turns, foreground, atBottom, clearing, reveal, busy, confirmClear, channel, generation, qc]);

  async function clear() {
    if (clearingRef.current) return;
    clearingRef.current = true; setClearing(true); setError("");
    try {
      const result = await api.clearDailyChat({ channel, generation });
      await qc.cancelQueries({ queryKey });
      qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, prev => prev && prev.generation > result.generation ? prev : {
        generation: result.generation, turns: [], hasMore: false,
      });
      qc.setQueryData<ApiResponse<typeof api, "dailyChatUnread">>(unreadKey, prev => prev ? {
        counts: prev.counts.map(c => c.channel === channel ? { ...c, count: 0 } : c),
      } : prev);
      void qc.invalidateQueries({ queryKey: unreadKey });
      void qc.invalidateQueries({ queryKey });
    } catch {
      clearingRef.current = false;
      if (active.current) { setClearing(false); setConfirmClear(false); setError("清空没有成功，请刷新后再试。"); }
      void query.refetch();
    }
  }

  return <>
    <div className="daily-chat-tools" inert={confirmClear}><span>{unreadCount ? unreadCount + " 条未读 · 没看就攒着" : "屋里闲聊 · 不催你"}</span>
      <button type="button" className="room-expand" onClick={() => setConfirmClear(true)} disabled={clearing || !query.data}>清空重开</button>
    </div>
    <p className="daily-chat-source">住户闲聊由屋内 AI 模拟；白天会按时段自己聊，标「回屋时补聊」的才是你打开别墅时补上的。</p>
    {confirmClear && <div className="daily-chat-confirm-backdrop" onKeyDown={e => { if (e.key === "Escape" && !clearing) { e.stopPropagation(); setConfirmClear(false); } }}><div className="daily-chat-confirm" role="alertdialog" aria-modal="true" aria-labelledby="clear-chat-title" aria-describedby="clear-chat-desc">
      <strong id="clear-chat-title">清空{channel === "group" ? "群聊" : "和 " + chatLabel(channel) + " 的聊天"}？</strong>
      <p id="clear-chat-desc">这段聊天和未读消息会永久删除，不能找回。其他聊天不受影响。</p>
      <div><button type="button" className="room-expand" autoFocus disabled={clearing} onClick={() => setConfirmClear(false)}>取消</button>
      <button type="button" className="round-primary" disabled={clearing} onClick={() => void clear()}>{clearing ? "正在清空…" : "确认清空"}</button></div>
    </div></div>}
    <div ref={thread} inert={confirmClear} className="daily-chat-thread" aria-label="聊天记录" onScroll={e => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; setAtBottom(pinned.current); }}>
      {query.isPending && <SheetSkeleton />}
      {query.isError && <p role="alert" className="round-warning">聊天记录暂时打不开。 <button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>}
      {!query.isPending && !query.isError && turns.length === 0 && !pending && <p className="room-empty daily-chat-empty">今天想聊点什么？</p>}
      {(olderMore ?? query.data?.hasMore) && <button type="button" className="room-expand" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? "正在读取…" : "查看更早的聊天"}</button>}
      {turns.map(t => {
        const count = reveal && reveal.requestId === t.requestId ? reveal.count : t.replies.length;
        return <div key={t.requestId} className="daily-chat-turn">
          <time dateTime={new Date(t.kind !== "jade" ? t.completedAt ?? t.createdAt : t.createdAt).toISOString()}>
            {new Date(t.kind !== "jade" ? t.completedAt ?? t.createdAt : t.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            {t.kind.startsWith("catchup") && " · 回屋时补聊"}
            {t.kind === "work_record" && " · 工作记录同步"}
          </time>
          {t.kind === "jade" && <ChatMessage member="jade">{t.message}</ChatMessage>}
          {t.kind === "work_record" && <p className="daily-chat-work"><strong>真实工作记录</strong>{t.message} <small>回执时间：{new Date(t.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small></p>}
          {t.replies.slice(0, count).map(reply => <ChatMessage key={reply.memberId} member={reply.memberId}>{reply.content}</ChatMessage>)}
          {t.status === "generating" && !t.retryable && <p role="status" className="round-muted">{t.kind === "jade" ? "正在准备回复…" : "正在准备闲聊…"}</p>}
          {t.retryable && <div className="round-warning" role="status">{t.status === "failed" ? "这轮回复失败。" : "这轮回复可能中断了。"} <button type="button" className="room-expand" disabled={busy || Boolean(reveal) || turns.some(x => x.requestId !== t.requestId && x.kind === "jade" && x.status === "generating")} onClick={() => void send({ requestId: t.requestId, message: t.message })}>重试这轮</button></div>}
        </div>;
      })}
      {pending && !pendingStored && <ChatMessage member="jade">{pending.message}</ChatMessage>}
      {(busy || (reveal && reveal.count < reveal.total)) && <p className="round-muted" role="status">{busy ? "正在准备回复…" : "还有成员在说话…"}</p>}
      {error && <p role="alert" className="round-warning">{error}</p>}
      {pending && !pendingStored && !busy && <button type="button" className="round-primary" onClick={() => void send(pending)}>重试发送</button>}
    </div>
    <form inert={confirmClear} className="daily-chat-compose round-form" onSubmit={e => {
      e.preventDefault();
      if (!text.trim() || locked || confirmClear || pending || query.isPending || query.isError) return;
      const draft = { requestId: crypto.randomUUID(), message: text.trim() };
      setText("");
      void send(draft);
    }}>
      <textarea aria-label="聊天消息" rows={2} disabled={clearing || confirmClear} {...FIELDS.sendDailyChat.message} value={text} placeholder={channel === "group" ? "和大家说句话…" : `对 ${chatLabel(channel)} 说…`} onChange={e => setText(e.target.value)} />
      <button className="round-primary" type="submit" disabled={!text.trim() || locked || confirmClear || Boolean(pending) || query.isPending || query.isError}>{locked ? "等一等…" : "发送"}</button>
    </form>
  </>;
}
