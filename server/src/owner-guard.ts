import type { Ctx } from "@hatch/space-sdk";

/**
 * Owner 鉴权守卫（2026-12-21 审计 P0）：别墅是私人空间，
 * 全部 action 只许主人本人、主人的 Muse（delegate）与
 * 空间内部任务（无 viewer）调用。分享出去后非 owner 的
 * viewer 一律拒绝——派活、拍板、删聊天、读私聊都不行。
 * ctx.viewer 缺失 = 空间自己起的任务（spawnTask/页面触发
 * 的后台工作），按 SDK 语义视为内部调用放行。
 */
export function assertOwner(ctx: Ctx): void {
  const viewer = (ctx as { viewer?: { isOwner?: boolean } }).viewer;
  if (viewer && viewer.isOwner !== true)
    throw Error("这是 Jade 的私人别墅，只有主人能操作。");
}

/** 给一整组 action 统一套 owner 守卫，保留原类型。 */
export function ownerOnly<T extends Record<string, { handler: (ctx: never, args: never) => Promise<unknown> }>>(actions: T): T {
  const out: Record<string, unknown> = {};
  for (const [name, action] of Object.entries(actions)) {
    out[name] = {
      ...action,
      handler: async (ctx: Ctx, args: never) => {
        assertOwner(ctx);
        return action.handler(ctx as never, args);
      },
    };
  }
  return out as T;
}
