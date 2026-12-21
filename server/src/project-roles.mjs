// 项目角色表：成员是“谁”，角色是“做什么”。同一位成员可以兼几个角色。
// 负责人沿用项目已有的 currentOwner，不在这里重复保存。
// 工作台界面、服务端校验共用本文件；主机状态桥按同样规则另行校验。

export const ROLE_MEMBERS = [
  { id: "chii", label: "小叽", family: "chii", note: "站长：统筹、派活、裁决、发布" },
  { id: "gpt-chat", label: "GPT 普通档", family: "gpt", note: "命令行，日常代码" },
  { id: "gpt-astra", label: "GPT Astra", family: "gpt", note: "命令行，难活和架构" },
  { id: "gemini", label: "Gemini", family: "gemini", note: "方案、读仓核查和验收" },
  { id: "grok", label: "Grok", family: "grok", note: "调研和独立复核" },
];

export const PROJECT_ROLES = [
  { id: "builder", label: "施工", note: "日常按施工单改代码" },
  { id: "architect", label: "架构", note: "整体设计、难活施工、判断要不要重构" },
  { id: "artist", label: "技术美术", note: "模型、材质、光照和动作的方案与对照实验" },
  { id: "reviewer", label: "复核", note: "独立核对施工结果，和施工方不同家族" },
  { id: "translator", label: "需求翻译", note: "把 Jade 的原话写成施工单和可检查的标准" },
];

export const DEFAULT_PROJECT_ROLES = Object.freeze({
  builder: "gpt-chat",
  architect: "gpt-astra",
  artist: "gemini",
  reviewer: "grok",
  translator: "gemini",
});

/** 进入自动流程的角色只能交给命令行成员，小叽留在统筹位。 */
const PIPELINE_ROLES = new Set(["builder", "architect", "reviewer", "translator"]);

export function memberFamily(id) {
  return ROLE_MEMBERS.find((m) => m.id === id)?.family ?? id;
}

export function memberLabel(id) {
  return ROLE_MEMBERS.find((m) => m.id === id)?.label ?? id;
}

/** 补齐缺失角色，丢弃未知角色和未知成员。 */
export function normalizeProjectRoles(raw) {
  let value = raw;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { value = {}; }
  }
  const out = { ...DEFAULT_PROJECT_ROLES };
  if (value && typeof value === "object") {
    for (const role of PROJECT_ROLES) {
      const member = value[role.id];
      if (typeof member === "string" && ROLE_MEMBERS.some((m) => m.id === member)) out[role.id] = member;
    }
  }
  return out;
}

/** 返回人话问题列表；空数组表示可以保存。 */
export function checkProjectRoles(roles) {
  const problems = [];
  for (const role of PROJECT_ROLES) {
    const member = roles?.[role.id];
    if (!ROLE_MEMBERS.some((m) => m.id === member)) problems.push(`请为「${role.label}」选一位成员。`);
    else if (member === "chii" && PIPELINE_ROLES.has(role.id))
      problems.push(`小叽负责统筹，「${role.label}」请交给其他成员。`);
  }
  if (problems.length) return problems;
  const reviewerFamily = memberFamily(roles.reviewer);
  for (const id of ["builder", "architect"]) {
    if (memberFamily(roles[id]) === reviewerFamily) {
      const label = PROJECT_ROLES.find((r) => r.id === id)?.label;
      problems.push(`复核要和${label}来自不同家族：${memberLabel(roles[id])} 和 ${memberLabel(roles.reviewer)} 是同一家。`);
    }
  }
  return problems;
}

/** 开工时用：难活交给架构，其他交给施工；复核和需求翻译按表填。 */
export function runMembersFromRoles(roles, { hard = false } = {}) {
  const r = normalizeProjectRoles(roles);
  return { builder: hard ? r.architect : r.builder, reviewer: r.reviewer, translator: r.translator };
}
