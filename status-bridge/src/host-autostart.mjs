// 议事/辩论自动触发（主人 2026-12-14 定）：桥每 60 秒 poll 一次
// hostQueue，发现 OPEN 档案就 spawn 对应 runner（debate-run /
// project-dispatch auto），不用再等小叽手动接单。同一 id 运行中不
// 重复 spawn，结束后 1 分钟冷却（辩论中途崩了能续跑）。辩论公开/私密都自动主持（私密
// 走本地私有 relay，不进公开仓库）；私密议事仍不自动，poll 不可用静默跳过。
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_DIR = fileURLToPath(new URL(".", import.meta.url));

export function createHostAutostart({ hostQueue, token, env = process.env, cooldownMs = 60 * 1000, spawnChild = spawn }) {
  const running = new Map();
  const lastSpawn = new Map();
  let polling = false;

  async function tick() {
    if (polling || !token || !hostQueue) return;
    polling = true;
    try {
      const out = await hostQueue("poll", { author: "chii" }, token);
      for (const item of out?.items ?? []) {
        if (item.privacy !== "public" && item.kind !== "debate") continue;
        const script = item.kind === "debate" ? "debate-run.mjs"
          : item.kind === "project" ? "project-dispatch.mjs" : null;
        if (!script) continue;
        if (running.has(item.id)) continue;
        if (Date.now() - (lastSpawn.get(item.id) ?? 0) < cooldownMs) continue;
        const args = item.kind === "debate"
          ? [join(SRC_DIR, script), item.id]
          : [join(SRC_DIR, script), item.id, "auto"];
        lastSpawn.set(item.id, Date.now());
        // 子进程带桥进程完整环境（含 config/secrets.env 已加载的密钥）。
        const child = spawnChild(process.execPath, args, { env: { ...env, ROUND_TABLE_MEMBER_TOKEN: env.ROUND_TABLE_MEMBER_TOKEN || token }, detached: true, stdio: "ignore" });
        running.set(item.id, child);
        const done = () => running.delete(item.id);
        child.once("close", done);
        child.once("error", done);
        child.unref?.();
      }
    } catch {
      // poll 不可用（私有 relay/ GitHub 暂时读不到）静默，下一轮再试。
    } finally {
      polling = false;
    }
  }

  return {
    tick,
    stop() { for (const child of running.values()) { try { child.kill("SIGTERM"); } catch { /* already gone */ } } },
  };
}
