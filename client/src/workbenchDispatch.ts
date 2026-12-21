// 工作台派活的纯逻辑：校验、确认页文案、回执状态。界面在 WorkbenchTeam.tsx。
import { ROLE_MEMBERS, memberLabel } from "../../server/src/project-roles.mjs";

export type DispatchMemberId = "chii" | "gpt-chat" | "gpt-astra" | "gemini" | "grok";
export type DispatchState = "queued" | "approval" | "ready" | "web_wait" | "starting" | "running" | "web_sent" |
  "stopping" | "done" | "failed" | "timeout" | "cancelled";

export const DISPATCH_MEMBERS = ROLE_MEMBERS.map(m => ({ id: m.id as DispatchMemberId, label: m.label, note: m.note }));
export const MAX_DISPATCH_CHARS = 120;

const STATE_LABELS: Record<DispatchState, string> = {
  queued: "等小叽预检", approval: "等你同意", ready: "排队中", web_wait: "等小叽转交",
  starting: "正在启动", running: "执行中", web_sent: "已转交网页", stopping: "正在停止",
  done: "已交差", failed: "没跑成", timeout: "超时已停", cancelled: "已取消",
};
const PENDING: DispatchState[] = ["queued", "approval", "ready", "web_wait"];
const ACTIVE: DispatchState[] = ["starting", "running", "web_sent", "stopping"];

export const dispatchStateLabel = (s: DispatchState) => STATE_LABELS[s] ?? s;
export const isLive = (s: DispatchState) => PENDING.includes(s) || ACTIVE.includes(s);
/** 排队中的任务可以取消；执行中的只能申请停止，要等真实回执。 */
export const stopLabel = (s: DispatchState) =>
  PENDING.includes(s) ? "取消" : s === "stopping" ? null : ACTIVE.includes(s) ? "申请停止" : null;
export const canRetry = (s: DispatchState) => s === "failed" || s === "timeout" || s === "cancelled";

/** 每份草稿一个请求号；内容一改就换新号，同一份内容重复提交只会建一单。 */
export function newRequestId(): string {
  return "D-" + crypto.randomUUID();
}

export function validateDispatch(task: string, memberId: string): string {
  const text = task.trim();
  if (!DISPATCH_MEMBERS.some(m => m.id === memberId)) return "请选一位接收成员。";
  if (!text) return "请写下要做的事。";
  if (text.length > MAX_DISPATCH_CHARS) return `最多 ${MAX_DISPATCH_CHARS} 个字，现在 ${text.length} 个。`;
  return "";
}

/** 成员实际收到的文字，和服务端 dispatchBrief 一致。 */
export function dispatchBrief(project: string, task: string): string {
  return project ? `[${project}] ${task.trim()}` : task.trim();
}

/** 确认页的“执行影响”，按成员的真实接单方式写。 */
export function dispatchImpact(memberId: DispatchMemberId): string[] {
  const who = memberLabel(memberId);
  const common = [
    "派活不会批准发布，也不会推进项目步骤；成果仍要你在工作台核对。",
    "会用掉该成员的额度，具体用量要等回执，这里无法预估。",
  ];
  if (memberId === "chii") return ["先进小叽的队列，小叽预检后才执行；有风险会先回来问你。", ...common];
  return [`确认后主机上的 ${who} 命令行会立即开始执行，不经过小叽预检。`, "执行中可以申请停止，但要等主机确认才算停下。", ...common];
}
