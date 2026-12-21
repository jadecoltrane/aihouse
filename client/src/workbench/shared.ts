// Workbench 拆分（2026-12-21）：shared，纯搬运。主体组合在 ../Workbench.tsx。
import { api } from "../api";
import { displayMemberName } from "../teamSeats";
import { decisionLabel } from "../workbenchPolicy";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";
import type { ApiResponse } from "../api";
import type { Figure } from "../team";

export const FIELDS = actionFields<typeof Actions>();

export type ListResp = ApiResponse<typeof api, "listWorkbenchCards">;

export type Card = ListResp["cards"][number];

export type WorkbenchProject = NonNullable<ListResp["projects"]>[number];

/** 标题旁的归类标签只认 archiveState，与底部归类选择器共用这一处。 */

/** 标题旁的归类标签只认 archiveState，与底部归类选择器共用这一处。 */
export const PROJECT_CATEGORY_LABEL: Record<WorkbenchProject["archiveState"], string> = {
  ongoing: "未封存",
  sealed: "已经封存",
};

export function projectCategoryLabel(project: Pick<WorkbenchProject, "archiveState">): string {
  return PROJECT_CATEGORY_LABEL[project.archiveState];
}

export function repoUrl(repo: string): string | null {
  const clean = repo.trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(clean)) return `https://github.com/${clean}`;
  return null;
}

export const MEMBER_LABELS: Record<string, string> = {
  chii: "小叽",
  gemini: "Gemini",
  "gemini-web": "Gemini",
  grok: "Grok",
  "gpt-chat": "GPT",
  "gpt-astra": "GPT",
  gpt: "GPT",
};

export const MODE_LABELS: Record<string, string> = {
  "major-project": "大项目模式",
  "daily-direct": "日常直通",
};

export function memberLabel(id: string): string {
  return MEMBER_LABELS[id] ?? displayMemberName(id);
}

export function figureOfMember(idOrName: string): Figure {
  const s = (idOrName || "").toLowerCase();
  if (s.includes("chii") || s.includes("小叽") || s.includes("叽")) return "chick";
  if (s.includes("gemini") || s.includes("agy")) return "gemini";
  if (s.includes("grok")) return "grok";
  if (s.includes("gpt") || s.includes("astra") || s.includes("codex")) return "codex";
  return "chick";
}

/** 历史记录按步骤归档：从标题或正文提取“第 N 步”，无步骤号归入日常直通/零散记录。 */

/** 历史记录按步骤归档：从标题或正文提取“第 N 步”，无步骤号归入日常直通/零散记录。 */
export function stepGroupOf(card: Pick<Card, "title" | "summary">): string {
  const text = `${card.title}\n${card.summary}`;
  const m = text.match(/第\s*(\d+)(?:\s*\/\s*\d+)?\s*步/);
  if (m?.[1]) return `第 ${m[1]} 步`;
  if (/里程碑/.test(card.title)) return "阶段里程碑";
  return "日常直通与零散记录";
}

/** 仓库版本号链接：仓库是成员干活的地方，卡只负责把人带回原版看。 */

/** 仓库版本号链接：仓库是成员干活的地方，卡只负责把人带回原版看。 */
export function commitUrl(sha: string, repo: string): string | null {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) return null;
  const url = repoUrl(repo);
  if (!url) return null;
  // A card for another project must never link to aihouse by default.
  const match = url.match(/^https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/?$/i);
  return match?.[1] ? `https://github.com/${match[1].replace(/\.git$/, "")}/commit/${sha}` : null;
}

/** 项目标签：标题带 [项目名] 前缀就用它，没带默认粉色别墅。 */

/** 项目标签：标题带 [项目名] 前缀就用它，没带默认粉色别墅。 */
export function projectOf(card: Card): string {
  const m = card.title.match(/^\[([^\]]+)\]\s*/);
  return m?.[1]?.trim() || "粉色别墅";
}

export function titleOf(card: Card): string {
  return card.title.replace(/^\[[^\]]+\]\s*/, "");
}

/**
 * 卡片色条三段式（色盲友好：暖色系 + 清晰文字标签，绝不刺眼红点轰炸）：
 * 常规卡：待拍板 / 核对中 / 已放行
 * 异常卡：需处理 / 核对中 / 已放行
 */

/**
 * 卡片色条三段式（色盲友好：暖色系 + 清晰文字标签，绝不刺眼红点轰炸）：
 * 常规卡：待拍板 / 核对中 / 已放行
 * 异常卡：需处理 / 核对中 / 已放行
 */
export function cardStripeState(card: Card): {
  isAlert: boolean;
  activeIdx: 0 | 1 | 2;
  labels: [string, string, string];
} {
  const isAlert = card.status === "paused" || /异常暂停|硬伤|退回|申诉|拦下/.test(`${card.title} ${card.summary}`);
  const labels: [string, string, string] = isAlert
    ? ["需处理", "核对中", "已放行"]
    : ["待拍板", "核对中", "已放行"];
  if (card.status !== "waiting") {
    labels[2] = decisionLabel(card.status, card.directionNote);
    return { isAlert, activeIdx: 2, labels };
  }
  if (card.status === "waiting" && card.seen) {
    return { isAlert, activeIdx: 1, labels };
  }
  return { isAlert, activeIdx: 0, labels };
}

/**
 * 作品集收割提醒（拍板后出现，Jade 选「接上」）：
 * - 里程碑卡过关：顺口问一句设计手记，写不写都行。
 * - 带取舍的拍板：问一句留不留，留了小叽顺手收进故事板。
 * - 普通卡不自动提醒，只留一个小小的手动「留进作品集」。
 */

export type ProjectDraft = ApiResponse<typeof api, "draftWorkbenchProject">;

/** 手动确认立项；会议转来的草稿同样需要确认，不会派活。 */

export type Step = WorkbenchProject["steps"][number];

export type Criteria = WorkbenchProject["criteria"][number];

export type Pulse = ListResp["pulses"][number];

export const stamp = (at:number) => new Date(at).toLocaleString("zh-CN",{
  timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",
});
