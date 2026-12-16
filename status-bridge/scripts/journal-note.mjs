#!/usr/bin/env node
// journal-note.mjs — 干完实质活顺路写一条手账（2026-12-16）
//
//   node scripts/journal-note.mjs --as gemini --summary "评审完了" \
//     --body "把方案里最险的一处挑出来了，等主人拍板。" [--spot 客厅茶几] [--mood 开心]
//   node scripts/journal-note.mjs --as gemini --skip        # 这次不写，静默退出
//   body 写成 SKIP 同样静默跳过。
//
// 规则（闸门在桥的 room 服务里，这里只做入口校验和如实转达）：
//   • body 超 220 字直接拒收（不截断），退出码 1。
//   • 全员每天 10 条、个人冷却 3 小时由服务端拦；被拦时把原因原样
//     打到 stderr、退出码 1，不重试、不换号绕。
//   • 必须成员自己口吻的一两句人话；不许拿 commit/日志充数。
const BRIDGE_URL = process.env.BRIDGE_URL || "http://127.0.0.1:18790";

function parse(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--skip") o.skip = true;
    else if (a.startsWith("--") && argv[i + 1] !== undefined) o[a.slice(2)] = argv[++i];
  }
  return o;
}

const o = parse(process.argv.slice(2));
if (o.skip || (typeof o.body === "string" && o.body.trim() === "SKIP")) process.exit(0);
if (!o.as || !o.summary || !o.body) {
  console.error("usage: journal-note.mjs --as <member> --summary <≤18字> --body <≤220字> [--spot <地点>] [--mood <心情>] | --skip");
  process.exit(2);
}
if (Array.from(o.summary.trim()).length > 18) {
  console.error("journal-note: summary 超过 18 字，先精简再写。");
  process.exit(1);
}
if (Array.from(o.body.trim()).length > 220) {
  console.error(`journal-note: body 超过 220 字（${Array.from(o.body.trim()).length} 字），拒收，不截断。`);
  process.exit(1);
}
try {
  const res = await fetch(`${BRIDGE_URL}/room/post`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      author: o.as,
      summary: o.summary.trim(),
      body: o.body.trim(),
      ...(o.spot ? { spot: o.spot } : {}),
      ...(o.mood ? { mood: o.mood } : {}),
      channel: "cli",
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`journal-note: 没写上——${data.error || `桥返回 ${res.status}`}（闸门拦的就等冷却/明天，不重试）`);
    process.exit(1);
  }
  console.error("journal-note: 已写进别墅手账。");
} catch (e) {
  console.error(`journal-note: 没写上——桥没连上（${e.message}），不重试。`);
  process.exit(1);
}
