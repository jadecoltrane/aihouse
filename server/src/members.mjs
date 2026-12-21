// 成员注册表：全仓唯一事实源（2026-12-21 审计收敛）。
// 路由 ID（5 人）、聊天席位（4 席，GPT 两档合一）、家族
// 判定（含 gemini-web 别名）都从这里派生，别处不许手抄。
// client / server / status-bridge 共用本文件（纯数据+纯函数，
// 浏览器包也可 import）。
export const MEMBERS = Object.freeze([
  { id: "chii", label: "小叽", family: "chii", chatSeat: "chii", note: "站长：统筹、派活、裁决、发布" },
  { id: "gpt-chat", label: "GPT 普通档", family: "gpt", chatSeat: "gpt", note: "命令行，日常代码" },
  { id: "gpt-astra", label: "GPT Astra", family: "gpt", chatSeat: "gpt", note: "命令行，难活和架构" },
  { id: "gemini", label: "Gemini", family: "gemini", chatSeat: "gemini", note: "方案、读仓核查和验收" },
  { id: "grok", label: "Grok", family: "grok", chatSeat: "grok", note: "调研和独立复核" },
]);
export const MEMBER_IDS = Object.freeze(MEMBERS.map((m) => m.id));
export const CHAT_SEATS = Object.freeze(["chii", "gemini", "grok", "gpt"]);
/** 历史/通道别名 → 注册表 ID。gemini-web 是 Gemini 的网页通道，
 *  家族必须归 gemini（此前两份 memberFamily 在此分叉）。 */
export const MEMBER_ALIASES = Object.freeze({
  "gemini-web": "gemini", gpt: "gpt-chat", codex: "gpt-chat",
  "小叽": "chii", "叽": "chii", Gemini: "gemini", Grok: "grok", GPT: "gpt-chat",
});
export function canonicalMember(id) {
  return MEMBER_ALIASES[id] ?? id;
}
export function memberFamily(id) {
  const canonical = canonicalMember(id);
  return MEMBERS.find((m) => m.id === canonical)?.family ?? canonical;
}
export function memberLabel(id) {
  return MEMBERS.find((m) => m.id === canonicalMember(id))?.label ?? id;
}
export function chatSeatOf(id) {
  return MEMBERS.find((m) => m.id === canonicalMember(id))?.chatSeat ?? null;
}
