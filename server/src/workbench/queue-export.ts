/**
 * 协作队列导出（Jade 2026-12-21 批准队列改造）：工作台是
 * 项目/仓库/下一步/负责人的单一源，自动导出人话队列文件
 * 回 Memory 仓库 Meta/collaboration/协作队列.md 供其他 AI
 * 读。文件标记区只生成不手改；工作台变化后同步导出，
 * 失败落账明说不静默。标记区外是历史手维护内容（想法池
 * 等），导出时原样保留，不丢数据。
 */
import type { Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import * as schema from "../schema";
import { listProjectsSnapshot } from "./projects";
import { buildQueueMarkdown, normalizeRepo } from "./queue-markdown.mjs";

export { normalizeRepo };

export type QueueExportState = { at: number; ok: boolean; detail: string };

export async function queueExportState(ctx: Ctx): Promise<QueueExportState> {
  const [row] = await ctx.db<typeof schema>().select()
    .from(schema.workbenchQueueExport).limit(1);
  return row ? { at: row.at, ok: row.ok === 1, detail: row.detail }
    : { at: 0, ok: false, detail: "还没有导出过" };
}

/** 导出一次并落账。永不抛错打断工作台变更本身；成败都
 *  写进 workbench_queue_export，界面明说。 */
export async function exportWorkbenchQueue(ctx: Ctx): Promise<QueueExportState> {
  const at = Date.now();
  let state: QueueExportState;
  try {
    const projects = await listProjectsSnapshot(ctx);
    const markdown = buildQueueMarkdown(projects, at);
    const made = await ctx.executePrivileged(privileged.workbenchQueueExport, { markdown });
    state = { at, ok: made.ok, detail: made.detail };
  } catch (error) {
    state = { at, ok: false, detail: "导出失败：" + (error instanceof Error ? error.message : String(error)).slice(0, 200) };
  }
  try {
    await ctx.db<typeof schema>().insert(schema.workbenchQueueExport)
      .values({ id: 1, at: state.at, ok: state.ok ? 1 : 0, detail: state.detail })
      .onConflictDoUpdate({ target: schema.workbenchQueueExport.id,
        set: { at: state.at, ok: state.ok ? 1 : 0, detail: state.detail } });
    ctx.invalidateQueries(["workbenchCommits"]);
  } catch { /* 落账失败不掩盖导出结果本身 */ }
  return state;
}
