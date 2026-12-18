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
type Pending = { requestId: string; message: string; createdAt: number; state: "sending" | "failed" };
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

// This timer only asks the server to service a persisted batch; it does not
// own the message or reveal replies. The hourly action/reopening can service
// the same batch if the page has closed. SQL guards concurrent callers.
const flushTimers = new Map<Channel, number>();
function nudgeBatch(channel: Channel, invalidate: () => void) {
  const old = flushTimers.get(channel);
  if (old !== undefined) window.clearTimeout(old);
  flushTimers.set(channel, window.setTimeout(() => {
    flushTimers.delete(channel);
    if (document.visibilityState === "visible") void api.flushDailyChat({ channel }).catch(() => {}).finally(invalidate);
  }, 6500));
}

export function DailyChat({ channel, seedDraft }: { channel: Channel; seedDraft?: { id: number; text: string } }) {
  const query = useQuery({ queryKey: ["dailyChat", channel], queryFn: () => api.listDailyChat({ channel }),
    refetchInterval: q => q.state.data?.turns.some(t => t.status === "queued" || t.status === "generating" || t.nextReplyAt !== null) ? 1200 : 5000,
    refetchIntervalInBackground: false, staleTime: 0 });
  return <section className="daily-chat" aria-label={chatLabel(channel)}>
    {query.isPending ? <SheetSkeleton /> : query.isError && !query.data ? <p role="alert">聊天暂时打不开。<button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>
      : query.data && <Conversation key={channel + ":" + query.data.generation + ":" + (seedDraft?.id ?? 0)} channel={channel} generation={query.data.generation} seedDraft={seedDraft} />}
  </section>;
}

const shortTime = (at: number) => new Date(at).toLocaleString("zh-CN", {
  timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
});
type Event = { key: string; at: number; member: string; content: string; source?: string; workAt?: number; failed?: boolean; retry?: () => void };

function Conversation({ channel, generation, seedDraft }: { channel: Channel; generation: number; seedDraft?: { id: number; text: string } }) {
  const qc = useQueryClient();
  const queryKey = ["dailyChat", channel];
  const query = useQuery({ queryKey, queryFn: () => api.listDailyChat({ channel }), refetchInterval: false, staleTime: 0 });
  const unread = useDailyChatUnread();
  const unreadCount = unread.data?.counts.find(c => c.channel === channel)?.count ?? 0;
  const [text, setText] = useState(seedDraft?.text ?? "");
  const [showHelp, setShowHelp] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const clearingRef = useRef(false);
  const marked = useRef(new Map<number, number>());
  const [foreground, setForeground] = useState(document.visibilityState === "visible");
  const visibleReplies = useRef(new Map<number, Set<number>>());
  const [error, setError] = useState("");
  const [older, setOlder] = useState<Turn[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [retrying, setRetrying] = useState<number | null>(null);
  const active = useRef(true);
  const flushInFlight = useRef(false);
  const thread = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const didOpen = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    const update = () => setForeground(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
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
  const serverNow = query.data?.serverNow ?? 0;
  const stored = new Set(turns.flatMap(t => t.inputs.map(i => i.requestId)));
  const queued = turns.some(t => t.status === "queued");
  const generating = turns.some(t => t.status === "generating" && !t.retryable);
  const next = turns.flatMap(t => t.nextReplyAt === null ? [] : [t.nextReplyAt]).sort((a, b) => a - b)[0];
  const due = turns.some(t => t.kind === "jade" && ((t.status === "queued" && (t.readyAt ?? Infinity) <= serverNow)
    || (t.status === "generating" && t.retryable)));
  const latest = query.data?.turns;
  useEffect(() => {
    if (!latest) return;
    const ids = new Set(latest.flatMap(t => t.inputs.map(i => i.requestId)));
    setPending(items => items.some(i => ids.has(i.requestId)) ? items.filter(i => !ids.has(i.requestId)) : items);
  }, [latest]);
  useEffect(() => {
    if (!foreground || !due || generating || clearing || confirmClear || flushInFlight.current) return;
    flushInFlight.current = true;
    void api.flushDailyChat({ channel }).catch(() => {}).finally(() => {
      flushInFlight.current = false;
      void qc.invalidateQueries({ queryKey: ["dailyChat", channel] });
      void qc.invalidateQueries({ queryKey: unreadKey });
    });
  }, [foreground, due, generating, clearing, confirmClear, channel, serverNow, qc]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey });
    void qc.invalidateQueries({ queryKey: unreadKey });
  };

  async function send(draft: Pending) {
    if (clearingRef.current || confirmClear) return;
    setPending(items => [...items.filter(i => i.requestId !== draft.requestId), { ...draft, state: "sending" }]);
    setError("");
    try {
      await api.sendDailyChat({ channel, generation, requestId: draft.requestId, message: draft.message });
      // The server has assigned this message to a durable batch. Even if this
      // component unmounts, a later page/cron services it.
      if (qc.getQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey)?.generation === generation) {
        nudgeBatch(channel, invalidate);
      }
      invalidate();
    } catch {
      if (active.current && !clearingRef.current) {
        setPending(items => items.map(i => i.requestId === draft.requestId ? { ...i, state: "failed" } : i));
        setError("这条消息可能还没送到，可以重试；已送到的不会重复。");
        invalidate();
      }
    }
  }

  async function retry(t: Turn) {
    if (clearingRef.current || retrying !== null) return;
    setRetrying(t.seq); setError("");
    try { await api.retryDailyChat({ channel, generation, seq: t.seq }); }
    catch { if (active.current) setError("这轮暂时没回成，可以再试一次。"); }
    finally { if (active.current) setRetrying(null); invalidate(); }
  }

  async function loadOlder() {
    const before = turns[0]?.seq;
    if (!before || loadingOlder || clearingRef.current) return;
    setLoadingOlder(true); setError("");
    try {
      const result = await api.listDailyChat({ channel, before });
      if (active.current && !clearingRef.current && result.generation === generation) {
        setOlder(items => [...result.turns, ...items]);
        setOlderMore(result.hasMore);
      }
    } catch { if (active.current) setError("更早的聊天记录暂时打不开，可以再试一次。"); }
    finally { if (active.current) setLoadingOlder(false); }
  }

  const events: Event[] = turns.flatMap(t => {
    const items: Event[] = t.inputs.map(i => ({ key: "jade:" + i.requestId, at: i.createdAt, member: "jade", content: i.message }));
    if (t.kind === "work_record") items.push({ key: "work:" + t.seq, at: t.completedAt ?? t.createdAt,
      member: "work", content: t.message, workAt: t.createdAt, source: "真实工作记录" });
    t.replies.forEach((reply, i) => items.push({ key: "reply:" + t.seq + ":" + i, at: reply.at, member: reply.memberId,
      content: reply.content, source: i === 0 && t.kind.startsWith("catchup") ? "回屋时补聊" : undefined }));
    if (t.retryable && t.status !== "complete") items.push({ key: "failed:" + t.seq, at: t.createdAt, member: "notice",
      content: t.status === "failed" ? "这轮没回成，消息还在。" : "这轮可能中断了，消息还在。", retry: () => void retry(t) });
    return items;
  });
  for (const draft of pending.filter(i => !stored.has(i.requestId))) events.push({
    key: "jade:" + draft.requestId, at: draft.createdAt, member: "jade", content: draft.message,
    failed: draft.state === "failed", retry: draft.state === "failed" ? () => void send(draft) : undefined,
  });
  events.sort((a, b) => a.at - b.at);
  const eventCount = events.length;

  useEffect(() => {
    if (thread.current && (!didOpen.current || pinned.current)) {
      thread.current.scrollTop = thread.current.scrollHeight;
      didOpen.current = true;
    }
  }, [eventCount, query.data]);
  // The server stores a read prefix per turn. A later bubble can enter the
  // viewport first, so keep it locally until the earlier ones have been seen.
  useEffect(() => {
    const root = thread.current;
    if (!root || !foreground || clearing || confirmClear) return;
    function acknowledge(elements: Element[]) {
      if (document.visibilityState !== "visible" || clearingRef.current) return;
      for (const el of elements) {
        const [, seq, index] = (el.getAttribute("data-reply") ?? "").split(":");
        if (!seq) continue;
        const seen = visibleReplies.current.get(+seq) ?? new Set<number>();
        seen.add(Number(index ?? 0));
        visibleReplies.current.set(+seq, seen);
      }
      const reads = turns.flatMap(t => {
        if (t.status !== "complete" || !t.unreadCount) return [];
        const total = t.kind === "work_record" ? 1 : t.replies.length;
        const start = Math.max(total - t.unreadCount, marked.current.get(t.seq) ?? 0);
        let count = start;
        while (count < total && visibleReplies.current.get(t.seq)?.has(count)) count++;
        return count > start ? [{ seq: t.seq, count }] : [];
      }).slice(0, 100);
      if (!reads.length) return;
      reads.forEach(r => marked.current.set(r.seq, r.count));
      void api.markDailyChatRead({ channel, generation, reads }).then(() => {
        void qc.invalidateQueries({ queryKey: unreadKey });
        if (active.current && !clearingRef.current) {
          setOlder(items => items.map(t => {
            const read = reads.find(r => r.seq === t.seq);
            if (!read) return t;
            const total = t.kind === "work_record" ? 1 : t.replies.length;
            return { ...t, unreadCount: Math.min(t.unreadCount, total - read.count) };
          }));
          void qc.invalidateQueries({ queryKey: ["dailyChat", channel] });
        }
      }).catch(() => reads.forEach(r => {
        if (marked.current.get(r.seq) === r.count) marked.current.delete(r.seq);
      }));
    }
    const nodes = Array.from(root.querySelectorAll("[data-reply]"));
    if (typeof IntersectionObserver === "undefined") {
      const check = () => {
        const box = root.getBoundingClientRect();
        acknowledge(nodes.filter(node => {
          const rect = node.getBoundingClientRect();
          return rect.bottom > box.top && rect.top < box.bottom;
        }));
      };
      check();
      root.addEventListener("scroll", check);
      return () => root.removeEventListener("scroll", check);
    }
    const observer = new IntersectionObserver(entries => {
      acknowledge(entries.filter(e => e.isIntersecting && e.intersectionRatio > 0).map(e => e.target));
    }, { root, threshold: [0, 0.01] });
    nodes.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [query.data, older, foreground, clearing, confirmClear, channel, generation, qc]);

  async function clear() {
    if (clearingRef.current) return;
    clearingRef.current = true; setClearing(true); setError("");
    try {
      const result = await api.clearDailyChat({ channel, generation });
      await qc.cancelQueries({ queryKey });
      qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, prev => prev && prev.generation > result.generation ? prev : {
        generation: result.generation, turns: [], hasMore: false, serverNow: Date.now(),
      });
      qc.setQueryData<ApiResponse<typeof api, "dailyChatUnread">>(unreadKey, prev => prev ? {
        counts: prev.counts.map(c => c.channel === channel ? { ...c, count: 0 } : c),
      } : prev);
      invalidate();
    } catch {
      clearingRef.current = false;
      if (active.current) { setClearing(false); setConfirmClear(false); setError("清空没有成功，请刷新后再试。"); }
      invalidate();
    }
  }

  return <>
    <div className="daily-chat-tools" inert={confirmClear}><span>{unreadCount ? unreadCount + " 条未读 · 没看就攒着" : "屋内模拟 · 不催你"}</span>
      <span className="daily-chat-tools-actions">
        <button type="button" className="daily-chat-help-btn" aria-label="聊天说明" aria-expanded={showHelp} onClick={() => setShowHelp(v => !v)}>?</button>
      </span>
    </div>
    {showHelp && <p className="daily-chat-source">屋内 AI 模拟住户聊天，不是真人在线。白天按时段闲聊，标「回屋时补聊」的是打开别墅时补上的。</p>}
    {confirmClear && <div className="daily-chat-confirm-backdrop" onKeyDown={e => { if (e.key === "Escape" && !clearing) { e.stopPropagation(); setConfirmClear(false); } }}><div className="daily-chat-confirm" role="alertdialog" aria-modal="true" aria-labelledby="clear-chat-title" aria-describedby="clear-chat-desc">
      <strong id="clear-chat-title">清空{channel === "group" ? "群聊" : "和 " + chatLabel(channel) + " 的聊天"}？</strong>
      <p id="clear-chat-desc">这段聊天、还没到的回复和未读消息会永久删除，不能找回。其他聊天不受影响。</p>
      <div><button type="button" className="room-expand" autoFocus disabled={clearing} onClick={() => setConfirmClear(false)}>取消</button>
      <button type="button" className="round-primary" disabled={clearing} onClick={() => void clear()}>{clearing ? "正在清空…" : "确认清空"}</button></div>
    </div></div>}
    <div ref={thread} inert={confirmClear} className="daily-chat-thread" aria-label="聊天记录" onScroll={e => {
      const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    }}>
      {query.isPending && <SheetSkeleton />}
      {query.isError && <p role="alert" className="round-warning">聊天记录暂时打不开。 <button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>}
      {!query.isPending && !query.isError && eventCount === 0 && <p className="room-empty daily-chat-empty">今天想聊点什么？</p>}
      {(olderMore ?? query.data?.hasMore) && <button type="button" className="room-expand" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? "正在读取…" : "查看更早的聊天"}</button>}
      {events.map((event, i) => <div key={event.key} data-reply={/^(reply|work):/.test(event.key) ? event.key : undefined} className="daily-chat-turn daily-chat-bubble">
        {(i === 0 || event.source || event.at - events[i - 1]!.at > 180000) && <time dateTime={new Date(event.at).toISOString()}>{shortTime(event.at)}{event.source && " · " + event.source}</time>}
        {event.member === "work" ? <p className="daily-chat-work">{event.content}<small>回执时间：{shortTime(event.workAt!)}</small></p>
          : event.member === "notice" ? <div className="round-warning">{event.content} <button type="button" className="room-expand" disabled={retrying !== null || generating} onClick={event.retry}>重试这轮</button></div>
          : <ChatMessage member={event.member}>{event.content}{event.failed && <button type="button" className="room-expand" onClick={event.retry}>重试发送</button>}</ChatMessage>}
      </div>)}
      {queued ? <p className="round-muted" role="status">正在一起看你刚才发的话…</p>
        : generating ? <p className="round-muted" role="status">正在准备回复…</p>
        : next !== undefined && <p className="round-muted" role="status">{next - serverNow <= 8000 ? "正在输入（屋内模拟）…" : "还有消息稍后到…"}</p>}
      {error && <p role="alert" className="round-warning">{error}</p>}
    </div>
    <form inert={confirmClear} className="daily-chat-compose round-form" onSubmit={e => {
      e.preventDefault();
      if (!text.trim() || clearing || confirmClear || query.isPending || query.isError) return;
      const draft: Pending = { requestId: crypto.randomUUID(), message: text.trim(), createdAt: Date.now(), state: "sending" };
      setText(""); void send(draft);
    }}>
      <textarea aria-label="聊天消息" rows={2} disabled={clearing || confirmClear} {...FIELDS.sendDailyChat.message} value={text} placeholder={channel === "group" ? "和大家说句话…" : `对 ${chatLabel(channel)} 说…`} onChange={e => setText(e.target.value)} />
      <button className="round-primary" type="submit" disabled={!text.trim() || clearing || confirmClear || query.isPending || query.isError}>发送</button>
    </form>
    <div className="daily-chat-clear-row" inert={confirmClear}>
      <button type="button" className="daily-chat-clear" onClick={() => setConfirmClear(true)} disabled={clearing || !query.data}>清空重开</button>
    </div>
  </>;
}
