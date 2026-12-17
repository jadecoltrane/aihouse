/** A deterministic, editable first draft; never creates a project or invents progress. */
export function buildProjectDraft(idea: string) {
  const summary = idea.trim();
  if (!summary || summary.length > 400) throw Error("请用一句话描述想做的事（最多 400 字）。");
  const subject = summary.replace(/^(?:主人[~～，,：:\s]*)?(?:我想要?|我希望|我打算|想要?|请帮我|帮我|准备)\s*/, "")
    .split(/[。！？!?；;\n]/, 1)[0]?.trim() || summary;
  const name = subject.replace(/^[，,：:\s]+|[，,：:\s]+$/g, "").slice(0, 60) || summary.slice(0, 60);
  return {
    name,
    summary,
    steps: [
      { title: `明确「${name}」的范围和完成标准` },
      { title: `完成「${name}」的核心内容` },
      { title: "核对成果，调整不足并收尾" },
    ],
  };
}
