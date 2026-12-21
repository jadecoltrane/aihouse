/**
 * 协作队列人话生成（纯函数，检查脚本可直接测）：
 * 工作台单一源 → 标记区 markdown。仓库没登记明说缺
 * 登记不猜；下一步/负责人取工作台当前步。
 */
import { memberLabel } from "../members.mjs";

const STATUS_LABEL = {
  active: "进行中", paused: "已暂停", done: "已完成",
};

/** 仓库登记归一化：只认 owner/name 或 GitHub 地址，其余
 *  返回空串由上层明说缺登记，不猜。 */
export function normalizeRepo(repo) {
  const clean = repo.trim().replace(/\.git$/, "");
  const url = clean.match(/^https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/?$/i);
  if (url?.[1]) return url[1];
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(clean) ? clean : "";
}

function shanghaiStamp(at) {
  return new Date(at).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

export function buildQueueMarkdown(projects, at) {
  const lines = [
    "<!-- workbench-queue:generated:start -->",
    "# 跨项目协作队列（工作台自动导出）",
    "",
    `> 生成来源：粉色别墅工作台（项目/仓库/下一步/负责人的单一源） · 生成时间：${shanghaiStamp(at)}（北京时间）`,
    "> 本标记区由工作台自动生成，只读不手改；要改项目状态、下一步或负责人，去工作台改，改完自动同步到这里。",
    "> 标记区下方是历史手维护内容（想法池等），导出时原样保留。",
    "",
  ];
  if (!projects.length) lines.push("工作台还没有登记项目。", "");
  for (const p of projects) {
    const repo = normalizeRepo(p.repo);
    const step = p.steps.find(s => s.index === p.currentStep);
    const next = p.status === "done" ? "已完成，没有下一步"
      : step ? `第 ${p.currentStep}/${p.totalSteps} 步：${step.title}` : "下一步未登记";
    const owner = step?.owner ?? p.currentOwner;
    lines.push(
      `## ${p.name}（${STATUS_LABEL[p.status]}${p.archiveState === "sealed" ? " · 已封存" : ""}）`,
      "",
      ...(p.summary ? [`- 说明：${p.summary}`] : []),
      `- 仓库：${repo ? `\`${repo}\`` : "缺登记（工作台没填仓库，不猜）"}`,
      `- 下一步：${next}`,
      `- 负责人：${memberLabel(owner)}`,
      `- 角色分工：施工 ${memberLabel(p.roles.builder)} · 架构 ${memberLabel(p.roles.architect)} · 视觉 ${memberLabel(p.roles.artist)} · 评审 ${memberLabel(p.roles.reviewer)} · 翻译 ${memberLabel(p.roles.translator)}`,
      ...(p.pauseReason ? [`- 暂停原因：${p.pauseReason}`] : []),
      "",
    );
  }
  lines.push("<!-- workbench-queue:generated:end -->");
  return lines.join("\n");
}

