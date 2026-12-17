// 本地文件队列执行器（主人 2026-12-14 定，替代从未接通的 relay worker）：
// 空间把任务 JSON 写进 state/dispatch-queue/<id>.json，这里每 5 秒扫一次，
// claim 后用成员 CLI（ROUND_TABLE_CLI_<MEMBER>）直接跑，stdin 传任务原文，
// 结果写 state/dispatch-results/<id>.json（running→done/failed），空间
// listDispatchTasks 时合并回 DB。不经 relay、不经小叽预检。
// 成员与模型档（Jade 2026-12-17 定）：gpt-chat 是普通任务档，gpt-astra
// 是难任务档，两者都走 codex 命令行、不再走网页端。模型选择不在代码里
// 写死：ROUND_TABLE_CLI_GPT_CHAT 的 argv 由主机配置为 6.2 Sol 高档的
// codex 调用，ROUND_TABLE_CLI_GPT_ASTRA 为 6.3 Astra 中档，参数形式以
// 主机现有 codex 配置为准；未配置的成员会在 execute 里如实失败
// （结果写明成员未配置），不会假装跑过。
import { mkdir, readdir, readFile, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { configuredArgv, memberEnv } from "./member-adapter.mjs";
import { runProcess } from "./dispatch-worker.mjs";

export function createLocalDispatchQueue({ bridge, env = process.env, log = console, stateDir, runner = runProcess }) {
  if (!stateDir) throw Error("local dispatch queue stateDir required");
  const queueDir = join(stateDir, "dispatch-queue");
  const resultsDir = join(stateDir, "dispatch-results");
  const running = new Map();
  const inFlight = new Set();
  let polling = false, shutdown = false;

  async function writeResult(id, state, result) {
    await mkdir(resultsDir, { recursive: true });
    await writeFile(join(resultsDir, id + ".json"), JSON.stringify({ id, state, result, at: Date.now() }));
  }
  async function resultState(id) {
    try { return JSON.parse(await readFile(join(resultsDir, id + ".json"), "utf8")).state; }
    catch { return null; }
  }

  async function execute(job) {
    const { id, memberId } = job;
    let lease, heartbeat, lost = false;
    try {
      await writeResult(id, "running", "");
      const argv = configuredArgv("ROUND_TABLE_CLI_" + memberId.toUpperCase().replaceAll("-", "_"), env);
      const childEnv = { ...memberEnv(env), AI_TEAM_MEMBER: memberId };
      const out = await runner({
        argv, env: childEnv,
        input: "你收到一项派活任务。仅做明确范围内的工作，不再唤醒其他成员；需要额外风险操作就先报告，不自行执行。完成时直接输出交差结果。\n" + job.task,
        shouldStop: async () => shutdown || lost,
        onSpawn: async (pid) => {
          const started = bridge.handleEvent({ type: "lease.start", source: "cli", member: memberId, pid, title: "别墅派活" });
          if (!started.ok || !started.lease_id) throw Error("lease refused");
          lease = started.lease_id;
          heartbeat = setInterval(() => { if (!bridge.handleEvent({ type: "lease.heartbeat", lease_id: lease }).ok) lost = true; }, 60000);
          heartbeat.unref();
        },
      });
      if (out.reason === "done") await writeResult(id, "done", out.output);
      else if (out.reason === "timeout") await writeResult(id, "failed", "执行超时（30 分钟），任务已停止；可以重试。");
      else await writeResult(id, "failed", "这次执行没成功，可能是工具没启动或连接中断。可以重试。");
    } catch {
      try { await writeResult(id, "failed", "这次执行没成功，可能是成员未配置或工具没启动。可以重试。"); } catch { /* 结果目录不可写时下一轮队列残留会被跳过 */ }
    } finally {
      clearInterval(heartbeat);
      if (lease) bridge.handleEvent({ type: "lease.end", lease_id: lease, reason: "pid-gone" });
    }
  }

  async function tick() {
    if (polling || shutdown) return;
    polling = true;
    try {
      await mkdir(queueDir, { recursive: true });
      await mkdir(resultsDir, { recursive: true });
      const names = (await readdir(queueDir)).filter((n) => n.endsWith(".json")).sort();
      for (const name of names) {
        const id = name.slice(0, -5);
        if (inFlight.has(id)) continue;
        const path = join(queueDir, name);
        let job;
        try { job = JSON.parse(await readFile(path, "utf8")); }
        catch { await unlink(path).catch(() => {}); continue; }
        if (!job || job.id !== id || typeof job.memberId !== "string" || typeof job.task !== "string") {
          await unlink(path).catch(() => {});
          continue;
        }
        // 已有终态结果的是残留队列文件，清掉不重跑。
        const prev = await resultState(id);
        if (prev === "done" || prev === "failed") { await unlink(path).catch(() => {}); continue; }
        // 成员忙（本进程在跑或桥快照 working）就留到下一轮。
        if (running.has(job.memberId)) continue;
        if (bridge.snapshot()[job.memberId]?.status === "working") continue;
        // claim：先删队列文件，结果文件是唯一状态源。
        await unlink(path).catch(() => {});
        inFlight.add(id);
        const p = execute(job).finally(() => { running.delete(job.memberId); inFlight.delete(id); });
        running.set(job.memberId, p);
      }
    } catch (e) {
      log.warn?.("local dispatch queue scan failed:", e?.message);
    } finally {
      polling = false;
    }
  }

  return { tick, stop() { shutdown = true; return Promise.allSettled([...running.values()]); } };
}
