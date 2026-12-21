// seq is shared across rooms. Never infer gaps from numeric differences.
type Round = { seq: number };
export const WINDOW_LIMIT = 90;
export function mergePage<T extends Round>(previous: T[], page: T[], before: boolean) {
  const merged = [...new Map([...previous, ...page].map(t => [t.seq, t])).values()].sort((a,b) => a.seq - b.seq);
  return { clipped: merged.length > WINDOW_LIMIT,
    turns: before ? merged.slice(0, WINDOW_LIMIT) : merged.slice(-WINDOW_LIMIT) };
}

type ChatFile = {name:string;data:string};
export type Pending = { attachment?:ChatFile; attachmentName?:string; requestId: string; message: string; createdAt: number; state: "sending" | "failed" };
type Buffer = { attachment?:ChatFile; generation: number; draft: string; pending: Pending[] };
const buffers = new Map<string, Buffer>();
const listeners = new Set<() => void>();
const key = (channel: string) => "ai-xiao-tuan-dui:chat:" + channel;
export function subscribeBuffers(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function bufferFor(channel: string, generation: number): Buffer {
  let b = buffers.get(channel);
  if (!b) {
    try {
      const data = JSON.parse(sessionStorage.getItem(key(channel)) ?? "null");
      if (data && Number.isSafeInteger(data.generation) && typeof data.draft === "string" && Array.isArray(data.pending)) {
        // 旧版待发语音（发语音功能已撤）：恢复时直接丢弃，
        // 不许把占位「[语音]」当普通文字重发。
        b = { generation: data.generation, draft: data.draft, pending: data.pending
          .filter((p: Pending & { voice?: unknown; voiceDuration?: unknown }) => !p.voice && !p.voiceDuration)
          .map((p: Pending) => ({ ...p, state: "failed" as const })) };
      }
    } catch { /* In-memory fallback in private webviews. */ }
  }
  if (!b || b.generation < generation) {
    b = { generation, draft: "", pending: [] };
    try { sessionStorage.removeItem(key(channel)); } catch { /* optional */ }
  }
  buffers.set(channel, b);
  return b;
}
export function updateBuffer(channel: string, generation: number, update: (b: Buffer) => Buffer) {
  const current = bufferFor(channel, generation);
  if (current.generation !== generation) return;
  const next = update(current);
  if (current === next) return;
  buffers.set(channel, next);
  try {
    if (!next.draft && !next.pending.length) sessionStorage.removeItem(key(channel));
    else {
      // Do not copy file bytes to web storage or retry an attachment as bare text.
      // 附件字节不进 web storage，但保留占位：刷新后明说
      // 附件已失效请重选，不许静默变成纯文字误发（审计 P1）。
      const pending=next.pending.map(p=>p.attachment?{...p,attachment:undefined,attachmentName:p.attachment.name,state:"failed" as const}:p);
      sessionStorage.setItem(key(channel),JSON.stringify({generation,draft:next.draft,pending}));
    }
  } catch { /* Keep the in-memory copy. */ }
  listeners.forEach(fn => fn());
}
