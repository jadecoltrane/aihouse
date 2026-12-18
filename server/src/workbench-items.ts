/** 从汇总卡正文里提取可逐条确认的条目（至少 2 条才显示勾选框，避免单条画蛇添足）。 */
export function parseSummaryItems(summary: string): string[] {
  const lines = summary
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^(?:几轮里最好的是|这一版未通过|顺手查到|这轮动了|当前规矩文档|原定由|本次按规则走的是)/.test(l));
  const itemized = lines.filter((l) => /^(?:[1-9]\d*[.)、]|[①②③④⑤⑥⑦⑧⑨⑩]|[-·•*]|\s*第\s*\d+\s*轮)/.test(l));
  return itemized.length >= 2 ? itemized : [];
}

// A revision and the original line index identify a choice, even for repeated titles.
// Preserve the existing private bridge format. Never emit a partial list.
export function itemizedNote(summary: string, choices: Array<{ index: number; approved: boolean; note: string }>) {
  const items = parseSummaryItems(summary);
  if (!items.length || items.length !== choices.length || !choices.some(c => c.approved)) {
    throw Error("请核对全部条目，全部暂缓可以选「先停」。");
  }
  const lines = items.map((item, index) => {
    const c = choices[index];
    if (!c || c.index !== index || c.note.length > 80 || /[\r\n\u2028\u2029]/.test(c.note + item)
        || item.includes("｜说明：")) throw Error("条目或备注格式不完整，请核对后再拍板。");
    return `- ${c.approved ? "放行" : "暂缓"}：${item}${c.note.trim() ? "｜说明：" + c.note.trim() : ""}`;
  });
  const kept = choices.filter(c => c.approved).length;
  const note = [`逐条确认：同意放行 ${kept} 项，暂缓 ${items.length - kept} 项。`, ...lines].join("\n");
  if (note.length > 32000) throw Error("清单太长，请拆成几张卡后再拍板。");
  return note;
}
