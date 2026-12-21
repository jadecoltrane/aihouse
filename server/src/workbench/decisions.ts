// workbench 拆分（2026-12-21）：decisions 职责，纯搬运。
// action 薄封装在 ../workbench.ts。
import { table } from "./cards";
import { privileged } from "@space/privileged";
import { and, eq, ne } from "drizzle-orm";
import * as schema from "../schema";
import type { Ctx } from "@hatch/space-sdk";

/**
 * 拍板唤醒：把一条已落库的拍板（含私密说明 note）写入主机本地私有通道
 * （stateDir/workbench-decision-outbox.json，mode 0600），绝不写公开
 * room-journal 分支。本机状态桥每 5 秒轮询私有通道、去重并敲门铃唤醒小叽。
 * DB 永远是主记录：本地通道写失败只留 decisionEventPending=1，
 * 不抛错、不回滚拍板，下次后台同步时补写。
 */
export async function sendDecisionEvent(
  ctx: Ctx,
  row: typeof table.$inferSelect,
): Promise<boolean> {
  if (!row.decidedAt || row.status === "waiting") return false;
  const decision =
    row.status === "continued"
      ? ("continue" as const)
      : row.status === "redirected"
        ? ("redirect" as const)
        : ("pause" as const);
  try {
    const r = await ctx.executePrivileged(privileged.workbenchDecision, {
      cardId: row.id,
      decision,
      note: row.directionNote ?? null,
      decidedAt: row.decidedAt.toISOString(),
      seen: row.seen === 1,
    });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  await ctx
    .db<typeof schema>()
    .update(table)
    .set({ decisionEventPending: 0 })
    .where(eq(table.id, row.id));
  return true;
}

/** 补写所有待发拍板事件（每次最多 3 张）。 */

/** 补写所有待发拍板事件（每次最多 3 张）。 */
export async function flushPendingDecisionEvents(ctx: Ctx) {
  const pending = await ctx
    .db<typeof schema>()
    .select()
    .from(table)
    .where(
      and(eq(table.decisionEventPending, 1), ne(table.status, "waiting")),
    )
    .limit(3);
  let allSent=true;
  for (const row of pending) if(!await sendDecisionEvent(ctx, row))allSent=false;
  return allSent;
}

/**
 * 作品集收割提醒的自动判断（拍板后触发，Jade 2026-12-16 选「接上」）：
 * - 里程碑卡 → milestone：过关后顺口问一句设计手记（选填，可跳过）。
 * - 带方案对比/取舍、或逐条确认的拍板 → decision：提醒「留这个」，
 *   留了小叽顺手把矛盾、方案利弊、为什么选这个收进 Memory 故事板。
 * - 普通小卡 → null，完全不打扰；Jade 想留可在卡上手动点「留进作品集」。
 * 先停（pause）不触发：还没定下来的事不收割。
 */

/**
 * 作品集收割提醒的自动判断（拍板后触发，Jade 2026-12-16 选「接上」）：
 * - 里程碑卡 → milestone：过关后顺口问一句设计手记（选填，可跳过）。
 * - 带方案对比/取舍、或逐条确认的拍板 → decision：提醒「留这个」，
 *   留了小叽顺手把矛盾、方案利弊、为什么选这个收进 Memory 故事板。
 * - 普通小卡 → null，完全不打扰；Jade 想留可在卡上手动点「留进作品集」。
 * 先停（pause）不触发：还没定下来的事不收割。
 */
export function classifyHarvest(
  row: typeof table.$inferSelect,
  decision: "continue" | "redirect" | "pause",
  note: string | null,
): "milestone" | "decision" | null {
  if (decision === "pause") return null;
  if (/里程碑/.test(row.title)) return "milestone";
  const text = `${row.title}\n${row.summary}\n${row.reviewText ?? ""}\n${note ?? ""}`;
  if (/方案\s*[ABＡＢ]|二选一|取舍|对比|选了|为什么选|逐条确认/.test(text)) return "decision";
  const numbered = row.summary
    .split("\n")
    .filter((l) => /^\s*(?:[1-9]\d*[.)、]|[-·•*])/.test(l)).length;
  if (numbered >= 2 && row.reviewText) return "decision";
  return null;
}

/**
 * Jade 点了「留这个」：把收割事件追加到同一条拍板事件通道，桥收到后
 * 只敲门铃唤醒小叽去收进故事板，绝不重跑下一步。写失败不回滚，
 * 卡上 kept 状态是主记录，小叽下次看工作台也能补收。
 */

/**
 * Jade 点了「留这个」：把收割事件追加到同一条拍板事件通道，桥收到后
 * 只敲门铃唤醒小叽去收进故事板，绝不重跑下一步。写失败不回滚，
 * 卡上 kept 状态是主记录，小叽下次看工作台也能补收。
 */
export async function sendHarvestEvent(
  ctx: Ctx,
  row: typeof table.$inferSelect,
): Promise<boolean> {
  if (row.harvestState !== "kept" || !row.harvestAt) return false;
  const project = row.title.match(/^\[([^\]]+)\]/)?.[1]?.trim() || "粉色别墅";
  const note = [
    `🎞️ 留进作品集：[${project}] ${row.title.replace(/^\[[^\]]+\]\s*/, "")}`,
    row.harvestKind === "milestone" ? "种类：里程碑" : "种类：拍板取舍",
    row.designerNote ? `设计手记原话：${row.designerNote}` : "设计手记：未留",
    "请小叽顺手收进 Memory 对应项目的故事板（01-storyboard.md），配图走 Google Drive 只贴链接。",
  ].join("｜").slice(0, 500);
  try {
    const r = await ctx.executePrivileged(privileged.workbenchDecision, {
      cardId: row.id,
      decision: "harvest-keep",
      note,
      decidedAt: row.harvestAt.toISOString(),
      seen: true,
    });
    return Boolean(r.ok);
  } catch {
    return false;
  }
}
