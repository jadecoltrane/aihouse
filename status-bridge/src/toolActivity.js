// toolActivity.js — 工具活动探针（2026-12-12 Jade 定的：纯聊天/语音不算干活）。
// 主会话 transcript jsonl 里，message/thinking 只是聊天，只有
// function_call / function_call_output 才是真正干活的证据。状态灯的
// 建租、续租、绿灯判定都改看「最近一次工具活动时间」，不再看文件 mtime
//（聊天也写文件，mtime 新鲜 ≠ 在干活）。
// 文件可能 100MB+，只尾读有界字节（默认 256KB）；按 mtime+size 缓存扫描
// 结果，文件没变不重读，15s/60s tick 保持便宜。

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { isRoomTool, isRoomCommand } from "./room-ignore.js";

const TOOL_ITEM_TYPES = new Set(["function_call", "function_call_output"]);

// 解析 transcript 时间字段：created_at 可能是 ISO 字符串或 epoch 数字
//（秒或毫秒）。解析不出 → null（该行不算证据，宁可漏判不误判）。
export function parseTranscriptTime(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    // 小于 1e12 按秒算，否则按毫秒算。
    return value < 1e12 ? Math.round(value * 1000) : Math.round(value);
  }
  if (typeof value === "string" && value) {
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

// 尾读扫描一段 transcript 文本，返回最近一次工具活动时间（ms）或 null。
// 尾读第一行可能被截断，逐行容错 parse，坏行跳过。
export function scanTranscriptTailForToolActivity(text) {
  let latest = null;
  const roomCalls = new Set();
  for (const line of String(text || "").split("\n")) {
    if (!line || !line.includes("function_call")) continue; // 快速过滤，省 parse
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const item = row?.item;
    if (!item || !TOOL_ITEM_TYPES.has(item.type)) continue;
    const callId = item.call_id ?? item.callId;
    if (item.type === "function_call") {
      let args = item.arguments;
      if (typeof args === "string") { try { args = JSON.parse(args); } catch { args = {}; } }
      if (isRoomTool(item.name) || (typeof args?.command === "string" && isRoomCommand(args.command))) {
        if (callId) roomCalls.add(callId);
        continue;
      }
    } else if (isRoomTool(item.name) || (callId && roomCalls.has(callId))) continue;
    const t = parseTranscriptTime(row.created_at ?? item.created_at ?? row.timestamp);
    if (t != null && (latest == null || t > latest)) latest = t;
  }
  return latest;
}

export function createToolActivityProbe(config, opts = {}) {
  const cache = new Map(); // sessionId -> { mtimeMs, size, latestToolMs }
  const sessionsDirOf = () => {
    const cfg = config?.defaults || {};
    return cfg.main_agent_sessions_dir || join(process.env.HOME || "/home/hatch", "agents");
  };
  const tailBytesOf = () => {
    const cfg = config?.defaults || {};
    return cfg.main_agent_transcript_tail_bytes ?? 256 * 1024;
  };
  const fileOf = opts.fileOf || ((sessionId) =>
    join(sessionsDirOf(), `agent-${sessionId}`, "sessions", `${sessionId}.jsonl`));

  // 最近一次工具活动时间（ms），无证据/文件不存在 → null。
  function latestToolActivityMs(sessionId) {
    if (!sessionId) return null;
    const file = fileOf(sessionId);
    let st;
    try { st = statSync(file); } catch { cache.delete(sessionId); return null; }
    const hit = cache.get(sessionId);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.latestToolMs;
    let latestToolMs = null;
    try {
      const tail = Math.min(st.size, tailBytesOf());
      const buf = Buffer.alloc(tail);
      const fd = openSync(file, "r");
      try { readSync(fd, buf, 0, tail, st.size - tail); } finally { closeSync(fd); }
      latestToolMs = scanTranscriptTailForToolActivity(buf.toString("utf8"));
    } catch {
      latestToolMs = null;
    }
    cache.set(sessionId, { mtimeMs: st.mtimeMs, size: st.size, latestToolMs });
    return latestToolMs;
  }

  return { latestToolActivityMs };
}
