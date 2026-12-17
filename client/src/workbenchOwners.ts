// The selector has four seats; persisted owner routes are never collapsed.
export const OWNER_OPTIONS = [
  { id: "chii", label: "小叽" },
  { id: "gemini", label: "Gemini" },
  { id: "grok", label: "Grok" },
  { id: "gpt", label: "GPT" },
] as const;

export function ownerSeat(route: string): string {
  if (["gpt-chat", "gpt-astra", "gpt", "codex"].includes(route)) return "gpt";
  if (route === "gemini-web") return "gemini";
  return OWNER_OPTIONS.some(o => o.id === route) ? route : "";
}

export function ownerRoute(seat: string, previous = ""): string {
  // Re-selecting an existing seat preserves its actual route. A new GPT
  // assignment uses the same default route as the former meeting selector.
  if (previous && ownerSeat(previous) === seat) return previous;
  if (seat === "gpt") return "gpt-astra";
  if (seat === "chii" || seat === "gemini" || seat === "grok") return seat;
  throw Error("请选择一位负责人。");
}
