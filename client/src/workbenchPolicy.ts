// Preserve input on validation errors, including the original line numbers.
export function validateSteps(raw: string) {
  const steps: { title: string }[] = [];
  for (const [i, line] of raw.split("\n").entries()) {
    const title = line.trim().replace(/^(?:[-*·•]\s+(?:\[[ xX]\]\s+)?|\d+[.)、]\s+)/, "").trim();
    if (!title) continue;
    if (title.length > 120) return { steps, error: `第 ${i+1} 行超过 120 个字符，请缩短后再保存。` };
    if (steps.length >= 30) return { steps, error: "最多 30 步，请合并或拆分后再保存。" };
    steps.push({ title });
  }
  return { steps, error: "" };
}

export function decisionLabel(status: string, note: string | null) {
  if (status === "waiting") return "停在卡点，等你拍板";
  if (status === "paused") return "已暂停";
  if (note?.startsWith("拍板申请退回：")) return "已申请退回";
  if (/^逐条确认：同意放行 \d+ 项，暂缓 [1-9]\d* 项/.test(note ?? "")) return "部分放行";
  return status === "redirected" ? "已提出新方向" : "已同意继续";
}
