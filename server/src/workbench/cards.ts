// workbench 拆分（2026-12-21）：cards 职责，纯搬运。
// action 薄封装在 ../workbench.ts。
import { revision } from "./projects";
import { z } from "@hatch/space-sdk";
import { eq, sql } from "drizzle-orm";
import * as schema from "../schema";
import type { Ctx } from "@hatch/space-sdk";

export const jargonPattern =
  /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修|校验未过|停机/i;

export function assertPlainWords(fields: Record<string, string | undefined>) {
  for (const [name, text] of Object.entries(fields)) {
    if (text && jargonPattern.test(text)) {
      throw Error(
        `卡的「${name}」里有术语，Jade 看不懂。改成人话再报：写清谁干什么、你点什么、点了会发生什么。`,
      );
    }
  }
}

export const table = schema.workbenchCards;
// Match the established card-title convention, including old unprefixed villa cards.

// Match the established card-title convention, including old unprefixed villa cards.
export function cardProject(title: string): string {
  return title.match(/^\[([^\]]+)\]\s*/)?.[1]?.trim() || "粉色别墅";
}

export const cardProjectSql=sql<string>`COALESCE(NULLIF(CASE
  WHEN substr(${table.title},1,1)='[' AND instr(${table.title},']')>2
  THEN trim(substr(${table.title},2,instr(${table.title},']')-2))
  END,''),'粉色别墅')`;

export const cardShape = z.object({
  projectId:z.string().nullable(), stepId:z.string().nullable(), stepNumber:z.number().nullable(),
  stepVersion:z.string().nullable(), effect:z.string().nullable(),
  revision,
  id: z.string(),
  actor: z.string(),
  title: z.string(),
  summary: z.string(),
  changedFiles: z.array(z.string()),
  reviewBy: z.string().nullable(),
  reviewText: z.string().nullable(),
  nextStep: z.string(),
  nextIfNot: z.string().nullable(),
  commitSha: z.string().nullable(),
  screenshotUrl: z.string().nullable(),
  screenshotCaption: z.string().nullable(),
  status: z.enum(["waiting", "continued", "redirected", "paused"]),
  seen: z.boolean(),
  directionNote: z.string().nullable(),
  harvestKind: z.enum(["milestone", "decision"]).nullable(),
  harvestState: z.enum(["pending", "kept", "skipped"]).nullable(),
  designerNote: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});

export type CardOut = z.infer<typeof cardShape>;

export function parseFiles(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function toOut(ctx: Ctx, row: typeof table.$inferSelect): Promise<CardOut> {
  return {
    id: row.id,
    revision: row.revision,
    projectId:row.projectId, stepId:row.stepId, stepVersion:row.stepVersion,
    stepNumber:row.stepNumber, effect:row.effect,
    actor: row.actor,
    title: row.title,
    summary: row.summary,
    changedFiles: parseFiles(row.changedFiles),
    reviewBy: row.reviewBy ?? null,
    reviewText: row.reviewText ?? null,
    nextStep: row.nextStep,
    nextIfNot: row.nextIfNot ?? null,
    commitSha: row.commitSha ?? null,
    screenshotUrl: row.screenshotKey ? await ctx.blobs.getUrl(row.screenshotKey) : null,
    screenshotCaption: row.screenshotCaption ?? null,
    status: row.status,
    seen: row.seen === 1,
    directionNote: row.directionNote ?? null,
    harvestKind: row.harvestKind ?? null,
    harvestState: row.harvestState ?? null,
    designerNote: row.designerNote ?? null,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
  };
}

/**
 * 拍板唤醒：把一条已落库的拍板（含私密说明 note）写入主机本地私有通道
 * （stateDir/workbench-decision-outbox.json，mode 0600），绝不写公开
 * room-journal 分支。本机状态桥每 5 秒轮询私有通道、去重并敲门铃唤醒小叽。
 * DB 永远是主记录：本地通道写失败只留 decisionEventPending=1，
 * 不抛错、不回滚拍板，下次后台同步时补写。
 */

export async function readRow(ctx: Ctx, id: string) {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  if (!row) throw Error("这张卡找不到了，刷新后再试。");
  return row;
}

// Import the text-only host outbox into the actual waiting-card table.
