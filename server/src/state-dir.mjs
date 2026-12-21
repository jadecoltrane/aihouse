// 状态目录唯一解析（2026-12-21 审计：此前 4 种解析、env
// 尊重不一致，同一进程两个状态根）。规则：AIHOUSE_STATE_DIR
// 优先；否则主机部署副本的 state/。桥从仓库副本跑时由
// server.js 显式传自己的 state 目录，不再各算各的。
import { join } from "node:path";
export function resolveStateDir(env = process.env) {
  return env.AIHOUSE_STATE_DIR || join(env.HOME ?? "", "workspace", "goals", "ai", "status-bridge", "state");
}
