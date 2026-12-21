import { bufferFor, updateBuffer, subscribeBuffers, mergePage, type Pending } from "./chatWindow";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { bytesToBase64 } from "@hatch/space-sdk/client";
import { ChatMessage, CHAT_NAMES, FileCard, stripFaceEmoji, TypingBubble, VoiceBubble, type ChatMediaView } from "./VillaChat";
import { SheetSkeleton } from "./SheetSkeleton";

const FIELDS = actionFields<typeof Actions>();

type Turn = ApiResponse<typeof api, "sendDailyChat">;
type Channel = Turn["conversationId"];

export const chatLabel = (channel: Channel): string => channel === "group" ? "全屋群聊" : (CHAT_NAMES[channel] ?? channel);

export const unreadKey = ["dailyChatUnread"];
export function useDailyChatUnread(poll = false) {
  return useQuery({ queryKey: unreadKey, queryFn: () => api.dailyChatUnread({}),
    enabled: poll, staleTime: 5000, refetchInterval: poll ? 15000 : false, refetchIntervalInBackground: false });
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
  useDailyChatUnread(true);
  const qc = useQueryClient();
  useEffect(() => {
    async function arrive() {
      if (document.visibilityState !== "visible" || arrivalInFlight || Date.now() - lastArrival < 15000) return;
      lastArrival = Date.now();
      arrivalInFlight = true;
      // 到达对账前先记下未读数：对账后只有未读数真的变了，
      // 才失效聊天记录让对应频道增量跟读；没新消息时不整表
      // 刷新所有频道（此前每次回前台都无条件全量失效）。
      const before = qc.getQueryData<ApiResponse<typeof api, "dailyChatUnread">>(unreadKey)?.counts;
      try {
        // Existing read-only receipt reconciliation (never creates or wakes tasks).
        await api.listDispatchTasks({}).catch(() => {});
        if (document.visibilityState === "visible") await api.catchUpDailyChat({});
      } catch { /* no fake messages; the next arrival may try an eligible window */ }
      finally {
        arrivalInFlight = false;
        const after = await qc.fetchQuery({ queryKey: unreadKey, queryFn: () => api.dailyChatUnread({}) }).catch(() => undefined);
        for (const {channel,count} of after?.counts ?? []) {
          if (before?.find(c => c.channel === channel)?.count !== count)
            void qc.invalidateQueries({ queryKey: ["dailyChat",channel] });
        }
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

type ChatPage = ApiResponse<typeof api, "listDailyChat">;
function useConversationQuery(channel: Channel) {
  return useQuery<ChatPage>({
    queryKey: ["dailyChat", channel],
    queryFn: async ({client,queryKey}) => {
      const previous = client.getQueryData<ChatPage>(queryKey);
      if (!previous) return api.listDailyChat({ channel });
      const seqs = previous.turns.filter(t => t.status === "complete" && !t.unreadCount && t.nextReplyAt === null && t.nextReadAt === null)
        .map(t => t.seq);
      const {order,...page} = await api.listDailyChat({channel,known:{generation:previous.generation,seqs}});
      let result: ChatPage;
      if (!order || previous.generation !== page.generation) result = page;
      else {
        const byId = new Map([...previous.turns,...page.turns].map(t => [t.seq,t]));
        if (order.some(seq => !byId.has(seq))) result = await api.listDailyChat({ channel });
        else result = {...page,turns:order.map(seq => byId.get(seq)!)};
      }
      // 气泡防闪退（Jade 2026-12-21）：并发轮询的旧响应后到
      // 时，已出现的气泡和已读状态不许被刷掉再回来——与完成
      // 时刻的缓存逐轮取并集（气泡只增、已读只增）。
      const current = client.getQueryData<ChatPage>(queryKey);
      if (current && current.generation === result.generation) {
        const prevBySeq = new Map(current.turns.map(t => [t.seq, t]));
        result = { ...result, turns: result.turns.map(t => {
          const prev = prevBySeq.get(t.seq);
          if (!prev) return t;
          const replies = prev.replies.length > t.replies.length ? prev.replies : t.replies;
          const inputs = t.inputs.map(inp => {
            const pi = prev.inputs.find(x => x.requestId === inp.requestId);
            return pi ? { ...inp, readBy: [...new Set([...pi.readBy, ...inp.readBy])] } : inp;
          });
          return replies === t.replies && inputs.every((inp, i) => inp === t.inputs[i])
            ? t : { ...t, replies, inputs };
        }) };
      }
      return result;
    },
    refetchInterval: q => {
      const page = q.state.data;
      if (!page) return 5000;
      return page.turns.reduce((ms,t) => {
        if (t.status === "generating") return Math.min(ms,1200);
        // 排队/待投递：到打字窗开启或气泡到时再拉，不空转轮询。
        const nextAt = [t.nextReplyAt, t.nextTypingAt, t.nextReadAt].filter((v): v is number => v !== null)
          .sort((a,b) => a-b)[0];
        if (nextAt !== undefined) return Math.min(ms,Math.max(250,nextAt - page.serverNow));
        return t.status === "queued" ? Math.min(ms,1200) : ms;
      },5000);
    },
    refetchIntervalInBackground:false, staleTime:0,
  });
}
type ChatProps = {
  channel:Channel; seedDraft?:{id:number;text:string}; compact?:boolean;
  onExpand?:()=>void;
  /** Long-press on the channel avatar (Jade 2026-12-20): a fresh signal
   *  opens the clear-and-restart confirmation; consumed via callback. */
  clearSignal?:number; onClearSignalConsumed?:()=>void;
  /** Clear confirmation closed: restore=true on cancel/confirm-done so a
   *  long-press never counts as switching chats; false on failure, where
   *  the error stays visible in this thread. */
  onClearClosed?:(restore:boolean)=>void;
};
export function DailyChat({channel,seedDraft,...display}:ChatProps) {
  const query = useConversationQuery(channel);
  const seedGeneration = useRef<number | undefined>(undefined);
  if (query.data && seedGeneration.current === undefined) seedGeneration.current = query.data.generation;
  return <section className="daily-chat" aria-label={chatLabel(channel)}>
    {query.isPending ? <SheetSkeleton /> : query.isError && !query.data ? <p role="alert">聊天暂时打不开。<button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>
      : query.data && <Conversation key={channel + ":" + query.data.generation + ":" + (seedDraft?.id ?? 0)} channel={channel} generation={query.data.generation} seedDraft={query.data.generation === seedGeneration.current ? seedDraft : undefined} query={query} {...display} />}
  </section>;
}

const shortTime = (at: number) => new Date(at).toLocaleString("zh-CN", {
  timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
});
type Event = { seq?:number; replyIndex?:number; attachmentName?:string; requestId?:string; voice?:{duration:number}; sending?: boolean; key: string; at: number; member: string; content: string; media?: ChatMediaView; source?: string; workAt?: number; failed?: boolean; retry?: () => void; readBy?: string[] };

function Conversation({channel,generation,seedDraft,query,compact,onExpand,clearSignal,onClearSignalConsumed,onClearClosed}:ChatProps & {
  query:ReturnType<typeof useConversationQuery>; generation:number;
}) {
  const qc = useQueryClient();
  const queryKey = ["dailyChat", channel];
  const unread = useDailyChatUnread();
  const unreadCount = unread.data?.counts.find(c => c.channel === channel)?.count ?? 0;
  const buffer = useSyncExternalStore(subscribeBuffers, () => bufferFor(channel, generation));
  const pending = buffer.generation === generation ? buffer.pending : [];
  const setPending = (fn: (items: Pending[]) => Pending[]) => updateBuffer(channel, generation, b => {
    const next = fn(b.pending);
    return next === b.pending ? b : { ...b, pending: next };
  });
  const [seed, setSeed] = useState(seedDraft?.text ?? "");
  const text = buffer.generation === generation ? buffer.draft : "";
  const setText = (draft: string) => updateBuffer(channel, generation, b => ({ ...b, draft }));
  useLayoutEffect(() => {
    if (seed && !text) { setText(seed); setSeed(""); }
  }, [seed]);
  const composer = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = composer.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.max(42, Math.min(116, el.scrollHeight + 2)) + "px";
    }
  }, [text]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [openReceipt, setOpenReceipt] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const clearingRef = useRef(false);
  const marked = useRef(new Map<number, number>());
  const [foreground, setForeground] = useState(document.visibilityState === "visible");
  const visibleReplies = useRef(new Map<number, Set<number>>());
  const [error, setError] = useState("");
  const [readingFile,setReadingFile]=useState(false);
  const attachment=buffer.generation===generation?buffer.attachment:undefined;
  const setAttachment=(value?:Pending["attachment"])=>updateBuffer(channel,generation,b=>({...b,attachment:value}));
  async function attach(file:File) {
    if(!file.size || file.size>512*1024 || file.name.length>120 ||
       !/^[^/\\\x00-\x1f\u202a-\u202e\u2066-\u2069]+\.(?:txt|md|csv|pdf|png|jpe?g|webp)$/i.test(file.name)) {
      setError("请选择不超过 512 KB 的图片（PNG、JPG、WebP）、PDF、TXT、MD 或 CSV，文件名最长 120 字。");
      return;
    }
    setError("");setReadingFile(true);
    try {
      const bytes=new Uint8Array(await file.arrayBuffer());
      const data=bytesToBase64(bytes);
      if(active.current && !clearingRef.current)setAttachment({name:file.name,data});
    } catch { setError("文件读取失败，请重新选择。"); }
    finally { setReadingFile(false); }
  }
  async function download(requestId:string) {
    try {
      const {name,data}=await api.readDailyAttachment({channel,generation,requestId});
      if(!active.current || clearingRef.current)return;
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
      link.download=name;
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    } catch { setError("附件暂时无法下载，请重试。"); }
  }
  // Jade 发语音（2026-12-21 拍板）：点麦克风开始、再点
  // 发送，录音条保留可播放，服务端转文字进成员推理；
  // 最长 60 秒自动发送。没麦克风权限就明说，不装能录。
  const [recording, setRecording] = useState<number | null>(null);
  const recorder = useRef<{stop:(send:boolean)=>void} | null>(null);
  useEffect(() => () => { recorder.current?.stop(false); }, []);
  async function startRecording() {
    if (recorder.current || clearingRef.current || confirmClear) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("这个浏览器录不了音，请打字发。");
      return;
    }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { setError("没拿到麦克风权限，录不了音；可以在系统设置里允许，或打字发。"); return; }
    if (!active.current) { stream.getTracks().forEach(t => t.stop()); return; }
    const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
      .find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    let wantSend = false;
    const timer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      setRecording(secs);
      if (secs >= 60) recorder.current?.stop(true);
    }, 250);
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      window.clearInterval(timer);
      stream.getTracks().forEach(t => t.stop());
      recorder.current = null;
      setRecording(null);
      if (!wantSend || !active.current || clearingRef.current) return;
      const duration = Math.max(1, Math.min(60, Math.round((Date.now() - startedAt) / 1000)));
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/mp4" });
      if (!blob.size) { setError("刚才没录到声音，再试一次。"); return; }
      void blob.arrayBuffer().then(buf => {
        if (!active.current || clearingRef.current) return;
        const draft: Pending = { requestId: crypto.randomUUID(), message: "[语音]",
          voice: { data: bytesToBase64(new Uint8Array(buf)), mime: blob.type, duration },
          createdAt: Date.now(), state: "sending" };
        goLatest(); void send(draft);
      }).catch(() => setError("录音读取失败，请重新录一条。"));
    };
    recorder.current = { stop: (sendIt: boolean) => { wantSend = sendIt; if (rec.state !== "inactive") rec.stop(); } };
    setError("");
    setRecording(0);
    rec.start();
  }
  const [older, setOlder] = useState<Turn[]>([]);
  const [olderMore, setOlderMore] = useState(false);
  const [newerMore, setNewerMore] = useState(false);
  const pagingId = useRef(0);
  const anchor = useRef<{ key: string; top: number } | null>(null);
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
  }, [compact]);

  const latest = query.data?.turns ?? [];
  const historical = older.length > 0;
  const lastRange = useRef(latest);
  useLayoutEffect(() => {
    const previous = lastRange.current;
    lastRange.current = latest;
    if (!pinned.current && !historical && previous[0] && previous[0].seq !== latest[0]?.seq) {
      // A poll must not evict the row under the reader's finger.
      setOlder(previous);
      setOlderMore(!!query.data?.hasMore);
    }
  }, [latest, historical, query.data?.hasMore]);
  const currentById = new Map(latest.map(t => [t.seq, t]));
  // Freeze the range while reading history. Polls can update visible rows but
  // cannot replace the boundary between pages or silently skip older turns.
  const turns = historical ? older.map(t => currentById.get(t.seq) ?? t) : latest;
  const hasNewer = historical && (newerMore || (latest.at(-1)?.seq ?? 0) > (turns.at(-1)?.seq ?? 0));
  useLayoutEffect(() => {
    const point = anchor.current;
    const root = thread.current;
    if (!root || !point) return;
    const target = Array.from(root.querySelectorAll<HTMLElement>("[data-event]")).find(el => el.dataset.event === point.key);
    if (target) root.scrollTop += target.getBoundingClientRect().top - point.top;
    anchor.current = null;
  }, [older]);
  function goLatest() {
    pagingId.current++; setLoadingOlder(false); anchor.current = null;
    pinned.current = true;
    didOpen.current = false;
    setOlder([]); setNewerMore(false); setOlderMore(false);
  }
  const serverNow = query.data?.serverNow ?? 0;
  const stored = new Set(turns.flatMap(t => t.inputs.map(i => i.requestId)));
  const generating = latest.some(t => t.status === "generating" && !t.retryable);
  const typing = latest.find(t => t.typing)?.typing ?? null;
  const due = latest.some(t => t.kind === "jade" && ((t.status === "queued" && (t.readyAt ?? Infinity) <= serverNow)
    || (t.status === "generating" && t.retryable)));
  useEffect(() => {
    if (!latest.length) return;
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
      await api.sendDailyChat({ channel, generation, requestId: draft.requestId, message: draft.message, attachment:draft.attachment, voice:draft.voice });
      if (!active.current) setPending(items => items.filter(i => i.requestId !== draft.requestId));
      // The server has assigned this message to a durable batch. Even if this
      // component unmounts, a later page/cron services it.
      if (qc.getQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey)?.generation === generation) {
        nudgeBatch(channel, invalidate);
      }
      invalidate();
    } catch {
      setPending(items => items.map(i => i.requestId === draft.requestId ? { ...i, state: "failed" } : i));
      if (active.current && !clearingRef.current) {
        setError("这条消息可能还没送到，可以重试；已送到的不会重复。");
        invalidate();
      }
    }
  }

  async function retry(t: Turn) {
    if (clearingRef.current || retrying !== null) return;
    setRetrying(t.seq); setError("");
    try { const r = await api.retryDailyChat({ channel, generation, seq: t.seq });
      if (!r.ok && active.current) setError("这一轮暂时重试不了（可能正在处理或已更新），稍后再试。"); }
    catch { if (active.current) setError("这轮暂时没回成，可以再试一次。"); }
    finally { if (active.current) setRetrying(null); invalidate(); }
  }

  async function loadPage(before: boolean) {
    const edge = before ? turns[0]?.seq : turns.at(-1)?.seq;
    if (!edge || loadingOlder || clearingRef.current) return;
    const pageId = ++pagingId.current;
    setLoadingOlder(true); setError("");
    try {
      const result = await api.listDailyChat({ channel, ...(before ? { before: edge } : { after: edge }) });
      if (!active.current || clearingRef.current || pageId !== pagingId.current) return;
      if (result.generation !== generation) { invalidate(); return; }
      const root = thread.current;
      if (root) {
        const rect = root.getBoundingClientRect();
        const first = Array.from(root.querySelectorAll<HTMLElement>("[data-event]")).find(el =>
          el.getBoundingClientRect().bottom > rect.top && el.getBoundingClientRect().top < rect.bottom);
        if (first?.dataset.event) anchor.current = {key: first.dataset.event, top: first.getBoundingClientRect().top};
      }
      pinned.current = false;
      const merged = mergePage(turns, result.turns, before);
      setOlder(merged.turns);
      setOlderMore(before ? result.hasMore : olderMore || merged.clipped);
      setNewerMore(before ? newerMore || merged.clipped : result.hasMore);
    } catch { if (active.current && pageId === pagingId.current) setError("这页聊天记录暂时打不开，请重试。"); }
    finally { if (active.current && pageId === pagingId.current) setLoadingOlder(false); }
  }

  const events: Event[] = turns.flatMap(t => {
    const items: Event[] = t.inputs.map(i => ({ key: "jade:" + i.requestId, at: i.createdAt, member: "jade", content: i.message, attachmentName:i.attachmentName, voice:i.voice, requestId:i.requestId, readBy:i.readBy }));
    if (t.kind === "work_record") items.push({ key: "work:" + t.seq, at: t.completedAt ?? t.createdAt,
      member: "work", content: t.message, workAt: t.createdAt, source: "真实工作记录" });
    t.replies.forEach((reply, i) => items.push({ key: "reply:" + t.seq + ":" + i, seq: t.seq, replyIndex: i, at: reply.at, member: reply.memberId,
      content: stripFaceEmoji(reply.content), media: reply.media,
      source: i === 0 && t.kind.startsWith("catchup") ? "回屋时补聊" : undefined }));
    if (t.retryable && t.status !== "complete") items.push({ key: "failed:" + t.seq, at: t.createdAt, member: "notice",
      content: t.status === "failed" ? "这轮没回成，消息还在。" : "这轮可能中断了，消息还在。", retry: () => void retry(t) });
    return items;
  });
  if (!historical) for (const draft of pending.filter(i => !stored.has(i.requestId))) events.push({
    key: "jade:" + draft.requestId, at: draft.createdAt, member: "jade",
    content: draft.voiceDuration && !draft.voice ? "（语音已失效，请重新录一条）"
      : draft.attachmentName && !draft.attachment ? draft.message + "（附件《" + draft.attachmentName + "》已失效，请重新选择后再发）" : draft.message,
    attachmentName:draft.attachment?.name,
    voice:draft.voice ? {duration:draft.voice.duration} : draft.voiceDuration ? {duration:draft.voiceDuration} : undefined,
    sending: draft.state === "sending", failed: draft.state === "failed", retry: draft.state === "failed" && !draft.attachmentName && !draft.voiceDuration ? () => void send(draft) : undefined,
  });
  events.sort((a, b) => a.at - b.at);
  const eventCount = events.length;

  useEffect(() => {
    if (thread.current && (!didOpen.current || pinned.current)) {
      thread.current.scrollTop = thread.current.scrollHeight;
      didOpen.current = true;
    }
  }, [eventCount, latest, historical, compact, typing?.memberId]);
  // The server stores a read prefix per turn. A later bubble can enter the
  // viewport first, so keep it locally until the earlier ones have been seen.
  useEffect(() => {
    const root = thread.current;
    if (!root || !foreground || clearing || confirmClear) return;
    const visibleSeqs = new Set(turns.map(t => t.seq));
    for (const seq of visibleReplies.current.keys()) if (!visibleSeqs.has(seq)) visibleReplies.current.delete(seq);
    for (const seq of marked.current.keys()) if (!visibleSeqs.has(seq)) marked.current.delete(seq);
    let observing = true;
    function acknowledge(elements: Element[]) {
      if (!observing) return;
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
          if (historical) setOlder(items => items.map(t => {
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
    return () => { observing = false; observer.disconnect(); };
  }, [latest, older, foreground, clearing, confirmClear, channel, generation, qc, compact]);

  async function clear() {
    if (clearingRef.current) return;
    clearingRef.current = true; setClearing(true); setError("");
    try {
      const result = await api.clearDailyChat({ channel, generation });
      bufferFor(channel, result.generation);
      await qc.cancelQueries({ queryKey });
      qc.setQueryData<ApiResponse<typeof api, "listDailyChat">>(queryKey, prev => prev && prev.generation > result.generation ? prev : {
        generation: result.generation, turns: [], hasMore: false, serverNow: Date.now(),
      });
      qc.setQueryData<ApiResponse<typeof api, "dailyChatUnread">>(unreadKey, prev => prev ? {
        counts: prev.counts.map(c => c.channel === channel ? { ...c, count: 0 } : c),
      } : prev);
      invalidate();
      onClearClosed?.(true);
    } catch {
      clearingRef.current = false;
      if (active.current) { setClearing(false); setConfirmClear(false); setError("清空没有成功，请刷新后再试。"); }
      invalidate();
      onClearClosed?.(false);
    }
  }

  useEffect(()=>{
    if(compact && confirmClear)onExpand?.();
  },[compact,confirmClear,onExpand]);
  const clearSignalSeen = useRef(0);
  useEffect(()=>{
    if(clearSignal && clearSignal!==clearSignalSeen.current){
      clearSignalSeen.current=clearSignal;
      onClearSignalConsumed?.();
      if(!clearingRef.current) setConfirmClear(true);
    }
  },[clearSignal,onClearSignalConsumed]);
  const lastReply=compact ? latest.flatMap(t=>t.replies).filter(r=>r.memberId===channel).at(-1) : undefined;
  const failed=!!compact && (pending.some(item=>item.state==="failed") || latest.some(t=>t.retryable && t.status!=="complete"));
  const preview=failed?"有消息未送达，点开重试"
    :typing?"···"
    :lastReply?.media?.kind==="voice"?"[语音] "+lastReply.media.duration+"″"
    :lastReply?.media?.kind==="image"?"[图片] "+stripFaceEmoji(lastReply.content)
    :lastReply?.media?.kind==="file"?"[文件] "+lastReply.media.name
    :lastReply?stripFaceEmoji(lastReply.content):undefined;
  return <>
    {compact && preview && <button type="button" className="visit-bubble" aria-live="polite" onClick={onExpand}>{preview}</button>}
    {!compact && <>
    <div className="daily-chat-tools" inert={confirmClear}><span>{unreadCount ? unreadCount + " 条未读" : ""}</span>
      {unreadCount > 0 && <button type="button" className="room-expand" onClick={() => {
        const first = turns.find(t => t.unreadCount > 0);
        const el = first && thread.current?.querySelector<HTMLElement>(`[data-event^="reply:${first.seq}:"]`);
        el?.scrollIntoView({ block: "center" });
      }}>定位未读</button>}</div>
    {seed && text && <button type="button" disabled={confirmClear} className="room-expand" onClick={() => {
      if (text.length + 1 + seed.length > 2000) { setError("草稿太长，请先缩短内容。"); return; }
      setText(text + "\n" + seed); setSeed("");
    }}>把这步加到现有草稿</button>}
    {confirmClear && <div className="daily-chat-confirm-backdrop" onKeyDown={e => { if (e.key === "Escape" && !clearing) { e.stopPropagation(); setConfirmClear(false); onClearClosed?.(true); } }}><div className="daily-chat-confirm" role="alertdialog" aria-modal="true" aria-labelledby="clear-chat-title" aria-describedby="clear-chat-desc">
      <strong id="clear-chat-title">清空{channel === "group" ? "群聊" : "和 " + chatLabel(channel) + " 的聊天"}？</strong>
      <p id="clear-chat-desc">这段聊天、附件、草稿、待发送消息和未读回复会永久删除，不能找回。其他聊天不受影响；成员仍记得群聊里你说过的话和近期的真实工作记录。</p>
      <div><button type="button" className="room-expand" autoFocus disabled={clearing} onClick={() => { setConfirmClear(false); onClearClosed?.(true); }}>取消</button>
      <button type="button" className="round-primary" disabled={clearing} onClick={() => void clear()}>{clearing ? "正在清空…" : "确认清空"}</button></div>
    </div></div>}
    <div ref={thread} inert={confirmClear} className="daily-chat-thread" aria-label="聊天记录" onScroll={e => {
      const el = e.currentTarget;
      pinned.current = !historical && el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    }}>
      {query.isError && <p role="alert" className="round-warning">聊天记录暂时打不开。 <button type="button" className="room-expand" onClick={() => void query.refetch()}>重试</button></p>}
      {(historical ? olderMore : query.data?.hasMore) && <button type="button" className="room-expand" disabled={loadingOlder} onClick={() => void loadPage(true)}>{loadingOlder ? "正在读取…" : "查看更早的聊天"}</button>}
      {!events.length && !query.isPending && <p className="wb-hint">还没有聊过，说句话打个招呼吧。</p>}
      {events.map((event, i) => <div key={event.key} data-event={event.key} data-reply={/^(reply|work):/.test(event.key) ? event.key : undefined} className="daily-chat-turn daily-chat-bubble">
        {(i === 0 || event.source || event.at - events[i - 1]!.at > 180000) && <time dateTime={new Date(event.at).toISOString()}>{shortTime(event.at)}{event.source && " · " + event.source}</time>}
        {event.member === "work" ? <p className="daily-chat-work">{event.content}<small>回执时间：{shortTime(event.workAt!)}</small></p>
          : event.member === "notice" ? <div className="round-warning">{event.content} <button type="button" className="room-expand" disabled={retrying !== null || generating} onClick={event.retry}>重试这轮</button></div>
          : <ChatMessage member={event.member}>
            {event.voice
              ? <VoiceBubble media={{kind:"voice",key:event.requestId ?? event.key,duration:event.voice.duration}}
                  transcript={event.content.includes("转文字中") ? "转文字中…"
                    : event.content.includes("转文字没成功") ? "转文字没成功，成员听不到这条"
                    : event.content}
                  onRepair={event.requestId && !event.sending && !event.failed ? async () => {
                    try {
                      const got = await api.readDailyVoice({channel,generation,requestId:event.requestId!});
                      const bytes = Uint8Array.from(atob(got.data), c => c.charCodeAt(0));
                      return { url: URL.createObjectURL(new Blob([bytes], {type:got.mime})), duration: got.duration };
                    } catch { return null; }
                  } : undefined} />
              : event.media?.kind === "voice"
              ? <VoiceBubble media={event.media} transcript={event.content}
                  onRepair={event.seq!==undefined?async force=>{
                    try{return await api.repairDailyVoice({channel,generation,seq:event.seq!,replyIndex:event.replyIndex??0,force});}
                    catch{return null;}
                  }:undefined} />
              : event.media?.kind === "image"
              ? <>{event.media.url
                  ? <img className="villa-chat-image" src={event.media.url} alt={event.content} loading="lazy" />
                  : null}<span className="villa-chat-caption">{event.content}</span></>
              : event.media?.kind === "file"
              ? <><span className="villa-chat-caption">{event.content}</span><FileCard media={event.media} /></>
              : event.content}
            {event.attachmentName && <button type="button" className="chat-download" disabled={!event.requestId}
            onClick={()=>event.requestId && void download(event.requestId)}>{event.requestId?"下载 · ":"附件 · "}{event.attachmentName}</button>}{event.sending && <small> · 发送中</small>}{event.failed && <button type="button" className="room-expand" onClick={event.retry}>重试发送</button>}</ChatMessage>}
        {event.member === "jade" && event.readBy && !event.sending && !event.failed && (channel === "group"
          ? <div className="chat-receipt"><button type="button" aria-expanded={openReceipt === event.key}
              onClick={() => setOpenReceipt(openReceipt === event.key ? null : event.key)}>{event.readBy.length}人已读</button>
              {openReceipt === event.key && <span>{["chii","gemini","grok","gpt"].map(id =>
                (CHAT_NAMES[id] ?? id) + (event.readBy!.includes(id) ? "已读" : "未读")).join(" · ")}</span>}</div>
          : <div className="chat-receipt"><span>{event.readBy.length ? "已读" : "未读"}</span></div>)}
      </div>)}
      {hasNewer && <button type="button" className="room-expand" disabled={loadingOlder} onClick={() => void loadPage(false)}>查看较新的聊天</button>}
      {!historical && typing && <TypingBubble member={typing.memberId} />}
      {error && <p role="alert" className="round-warning">{error}</p>}
    </div>
    {historical && <button className="daily-chat-latest" type="button" disabled={loadingOlder || confirmClear} onClick={goLatest}>{hasNewer ? "有更新 · " : ""}回到最新消息 ↓</button>}
    </>}
    {compact && (error || query.isError) && <button type="button" role="alert" className="round-warning" onClick={onExpand}>{error || "聊天暂时无法同步，展开重试。"}</button>}
    {attachment && <div className="chat-file"><span>{attachment.name}</span>
      <button type="button" onClick={()=>setAttachment()} aria-label="移除附件">×</button></div>}
    {recording !== null && <div className="chat-recording" role="status">
      <span className="chat-recording-dot" aria-hidden="true" />
      <span>录音中 {recording}″，说完点发送</span>
      <button type="button" onClick={() => recorder.current?.stop(false)}>取消</button>
      <button type="button" className="round-primary" onClick={() => recorder.current?.stop(true)}>发送语音</button>
    </div>}
    <form inert={confirmClear} className="daily-chat-compose round-form" onSubmit={e => {
      e.preventDefault();
      if ((!text.trim() && !attachment) || readingFile || clearing || confirmClear || query.isPending || query.isError) return;
      const draft: Pending = { requestId: crypto.randomUUID(), message: text.trim() || "发送了一个附件", attachment, createdAt: Date.now(), state: "sending" };
      goLatest(); setSeed(""); setText(""); setAttachment(); void send(draft);
    }}>
      <label className="chat-clip" title="添加附件（最大 512 KB，成员看得见；PDF 暂读不了内容）">
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m21 11-9 9a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.9-2.9l8-8"/></svg>
        <input type="file" accept=".txt,.md,.csv,.pdf,.png,.jpg,.jpeg,.webp" aria-label="选择附件，最大 512 KB"
          disabled={readingFile || clearing || confirmClear} onChange={event=>{
            const file=event.target.files?.[0];event.target.value="";if(file)void attach(file);
          }}/>
      </label>
      <button type="button" className="chat-mic" aria-label={recording !== null ? "停止录音并发送" : "录语音，成员能听懂"}
        title="录语音（最长 60 秒，转文字给成员听）" disabled={clearing || confirmClear}
        onClick={() => recorder.current ? recorder.current.stop(true) : void startRecording()}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>
      </button>
      <textarea ref={composer} aria-label="聊天消息" rows={1} disabled={clearing || confirmClear} {...FIELDS.sendDailyChat.message} value={text} placeholder={channel === "group" ? "和大家说句话…" : `对 ${chatLabel(channel)} 说…`} onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          // Enter 发送、Shift+Enter 换行；中文输入法选词的
          // Enter（composition 中）不误发。
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }} />
      <button className="round-primary" type="submit" disabled={(!text.trim() && !attachment) || readingFile || clearing || confirmClear || query.isPending || query.isError}>发送</button>
    </form>
  </>;
}
