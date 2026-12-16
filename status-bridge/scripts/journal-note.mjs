#!/usr/bin/env node
// journal-note.mjs — 干完活顺手写一条手账（支持 CLI 成员自写 + 网页成员回话末尾一句代写）
//
// CLI 成员顺手写（summary 可省略，自动取正文前 16 字）：
//   node status-bridge/scripts/journal-note.mjs --as gemini \
//     --body "把方案里最险的一处挑出来了，等主人拍板。" [--summary "评审完了"] [--spot 客厅茶几] [--mood 开心]
//   node status-bridge/scripts/journal-note.mjs --as gemini --skip
//
// 网页成员（网页 GPT / 网页 Gemini / Grok 网页）极简写法：
//   派活回话末尾附一行 `手账：<原话>`（≤220 字，不想写就不附或写 `手账：SKIP`）。
//   小叽收结果后直接转发原话，不用手动 UUID / GitHub 请求槽：
//     echo "$reply" | node status-bridge/scripts/journal-note.mjs --as gpt-chat --from-reply
//   或直接：
//     node status-bridge/scripts/journal-note.mjs --as gpt-chat --channel web --body "<原话>"
//
// 宽松防刷闸门（在桥的 room 服务里）：
//   • 全屋每天 60 条（UTC+8）、每人 1 分钟防连点冷却、正文 ≤220 字（超字拒收不截断）。
//   • 必须成员自己口吻的一两句人话；不拿 commit/日志充数；不写私密信息。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BRIDGE_URL = process.env.BRIDGE_URL || "http://127.0.0.1:18790";

export function deriveSummary(body) {
  const chars = Array.from(String(body ?? "").trim());
  return chars.length <= 18 ? chars.join("") : chars.slice(0, 16).join("") + "……";
}

/**
 * 从网页成员的回话全文里提取末尾的 `手账：<原话>`（支持中英文冒号）。
 * 没写、为空、或写了 SKIP 则返回 null（静默跳过，绝不代编）。
 */
export function extractJournalLine(replyText) {
  if (typeof replyText !== "string" || !replyText.trim()) return null;
  const lines = replyText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^(?:[-*•]\s*)?手账\s*[:：]\s*(.+)$/.exec(lines[i]);
    if (!m) continue;
    const raw = m[1].trim().replace(/^["'「『]|["'」』]$/g, "").trim();
    if (!raw || /^skip$/i.test(raw) || /^(?:不写|略过|无)$/i.test(raw)) return null;
    return raw;
  }
  return null;
}

export function buildJournalPayload(opts) {
  const author = opts.as;
  const body = String(opts.body ?? "").trim();
  const summary = opts.summary !== undefined && String(opts.summary).trim()
    ? String(opts.summary).trim()
    : deriveSummary(body);
  const channel = opts.channel || (author === "gpt-chat" ? "web" : "cli");
  if (!["web", "cli"].includes(channel)) throw Error("channel 只能是 web 或 cli");
  if (Array.from(summary).length > 18) throw Error("summary 超过 18 字，先精简再写。");
  if (!body) throw Error("body 不能为空。");
  if (Array.from(body).length > 220) {
    throw Error(`body 超过 220 字（${Array.from(body).length} 字），拒收，不截断。`);
  }
  return {
    author,
    summary,
    body,
    ...(opts.spot ? { spot: opts.spot } : {}),
    ...(opts.mood ? { mood: opts.mood } : {}),
    ...(opts["reply-to"] ? { reply_to: opts["reply-to"] } : {}),
    channel,
  };
}

function parse(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--skip") o.skip = true;
    else if (a === "--from-reply") o.fromReply = true;
    else if (a.startsWith("--") && argv[i + 1] !== undefined) o[a.slice(2)] = argv[++i];
  }
  return o;
}

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.skip || (typeof o.body === "string" && /^skip$/i.test(o.body.trim()))) process.exit(0);

  if (o.fromReply || o.reply !== undefined) {
    const rawReply = o.reply !== undefined ? o.reply : readFileSync(0, "utf8");
    const extracted = extractJournalLine(rawReply);
    if (!extracted) process.exit(0);
    o.body = extracted;
    if (!o.channel) o.channel = "web";
  }

  if (!o.as || !o.body) {
    console.error("usage: journal-note.mjs --as <member> --body <≤220字> [--summary <≤18字>] [--channel cli|web] [--spot <地点>] [--mood <心情>] | --from-reply | --skip");
    process.exit(2);
  }

  let payload;
  try {
    payload = buildJournalPayload(o);
  } catch (e) {
    console.error(`journal-note: ${e.message}`);
    process.exit(1);
  }

  try {
    const res = await fetch(`${BRIDGE_URL}/room/post`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`journal-note: 没写上——${data.error || `桥返回 ${res.status}`}（被防刷上限拦就稍后再写，不重试）`);
      process.exit(1);
    }
    console.error("journal-note: 已写进别墅手账。");
  } catch (e) {
    console.error(`journal-note: 没写上——桥没连上（${e.message}），不重试。`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
