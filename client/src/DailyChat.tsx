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

export function DailyChat({ channel }: { channel: Channel }) {
  return <section className="daily-chat" aria-label={chatLabel(channel)}>
    <Conversation key={channel} channel={channel} />
  </section>;
}

function Conversation({ channel }: { channel: Channel }) {
  const qc = useQueryClient();
  const queryKey = ["dailyChat", channel];
  const query = useQuery({
    queryKey, queryFn: () => api.listDailyChat({ channel }),
    refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 0,
    refetchInterval: q => q.state.data?.turns.some(t => t.status === "generating" && !t.retryable) ? 3000 : false,
  });
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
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
    if (thread.current && ((!didOpen.current && query.data) || pending || reveal)) {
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
  const generating = turns.some(t => t.status === "generating");
  const locked = busy || Boolean(reveal) || generating;
  const latest = query.data?.turns ?? [];

  function saveInCache(turn: Turn) {
    qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, previous => {
      const list = [...(previous?.turns ?? []).filter(t => t.requestId !== turn.requestId), turn].sort((a, b) => a.seq - b.seq);
      return { turns: list.slice(-30), hasMore: Boolean(previous?.hasMore || list.length > 30) };
    });
    // A retry can update a turn from an earlier page.
    if (active.current) setOlder(items => items.map(t => t.requestId === turn.requestId ? turn : t));
  }

  async function send(draft: Pending) {
    if (sending.current || reveal) return;
    sending.current = true;
    setPending(draft);
    setBusy(true);
    setError("");
    // Hide even a concurrent history fetch of this round until this request
    // returns; if unmounted, re-opening simply shows persisted history.
    setReveal({ requestId: draft.requestId, count: 0, total: 0 });
    try {
      const result = await api.sendDailyChat({ channel, ...draft });
      await qc.cancelQueries({ queryKey });
      saveInCache(result);
      if (active.current) {
        setPending(null);
        if (result.status === "complete") setReveal({ requestId: result.requestId, count: 0, total: result.replies.length });
        else {
          setReveal(null);
          if (result.status === "failed") setError("这轮没能生成完整回复，消息已保留，可以重试。");
        }
      }
    } catch {
      if (active.current) {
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
    if (!before || loadingOlder) return;
    setLoadingOlder(true);
    setError("");
    try {
      const result = await api.listDailyChat({ channel, before });
      if (active.current) {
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

  return <>
    <div ref={thread} className="daily-chat-thread" aria-label="聊天记录" onScroll={e => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>
      {query.isPending && <SheetSkeleton />}
      {query.isError && <p role="alert" className="round-warning">聊天记录暂时打不开。 <button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>}
      {!query.isPending && !query.isError && turns.length === 0 && !pending && <p className="room-empty daily-chat-empty">今天想聊点什么？</p>}
      {(olderMore ?? query.data?.hasMore) && <button type="button" className="room-expand" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? "正在读取…" : "查看更早的聊天"}</button>}
      {turns.map(t => {
        const count = reveal && reveal.requestId === t.requestId ? reveal.count : t.replies.length;
        return <div key={t.requestId} className="daily-chat-turn">
          <time dateTime={new Date(t.createdAt).toISOString()}>{new Date(t.createdAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time>
          <ChatMessage member="jade">{t.message}</ChatMessage>
          {t.replies.slice(0, count).map(reply => <ChatMessage key={reply.memberId} member={reply.memberId}>{reply.content}</ChatMessage>)}
          {t.status === "generating" && !t.retryable && <p role="status" className="round-muted">正在准备回复…</p>}
          {t.retryable && <div className="round-warning" role="status">{t.status === "failed" ? "这轮回复失败。" : "这轮回复可能中断了。"} <button type="button" className="room-expand" disabled={busy || Boolean(reveal) || turns.some(x => x.requestId !== t.requestId && x.status === "generating")} onClick={() => void send({ requestId: t.requestId, message: t.message })}>重试这轮</button></div>}
        </div>;
      })}
      {pending && !pendingStored && <ChatMessage member="jade">{pending.message}</ChatMessage>}
      {(busy || (reveal && reveal.count < reveal.total)) && <p className="round-muted" role="status">{busy ? "正在准备回复…" : "还有成员在说话…"}</p>}
      {error && <p role="alert" className="round-warning">{error}</p>}
      {pending && !pendingStored && !busy && <button type="button" className="round-primary" onClick={() => void send(pending)}>重试发送</button>}
    </div>
    <form className="daily-chat-compose round-form" onSubmit={e => {
      e.preventDefault();
      if (!text.trim() || locked || pending || query.isPending || query.isError) return;
      const draft = { requestId: crypto.randomUUID(), message: text.trim() };
      setText("");
      void send(draft);
    }}>
      <textarea aria-label="聊天消息" rows={2} {...FIELDS.sendDailyChat.message} value={text} placeholder={channel === "group" ? "和大家说句话…" : `对 ${chatLabel(channel)} 说…`} onChange={e => setText(e.target.value)} />
      <button className="round-primary" type="submit" disabled={!text.trim() || locked || Boolean(pending) || query.isPending || query.isError}>{locked ? "等一等…" : "发送"}</button>
    </form>
  </>;
}
