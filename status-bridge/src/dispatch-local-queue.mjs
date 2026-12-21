// Direct CLI dispatch: the bridge owns claims and receipts. Old queue
// records are drained, but new tasks use a separate cancellation-aware lane.
import { spawn } from "node:child_process";
import { mkdir, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { configuredArgv, memberEnv } from "./member-adapter.mjs";
import {
  deliveryQueue, stopQueue, resultQueue, isDispatchId,
  readDispatchFile, publishDispatchFile,
} from "../../server/src/dispatch-files.mjs";

// 这些成员建单即进本地队列执行；与 server/src/dispatch-tasks.ts
// 的 CLI_DIRECT 保持一致（check-single-source 盯着）。
export const LOCAL_QUEUE_MEMBERS = ["gemini", "grok", "gpt-chat", "gpt-astra"];
export const dispatchDeadlineMs=30*60*1000;
export function runProcess({argv,input,env,onSpawn,shouldStop,deadline=Date.now()+dispatchDeadlineMs}){
 return new Promise(resolve=>{
  const child=spawn(argv[0],argv.slice(1),{env,detached:true,stdio:["pipe","pipe","ignore"]});
  let output="",reason="",closed=false,polling=false;
  const stop=why=>{if(closed||reason)return;reason=why;try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}};
  const timer=setTimeout(()=>stop("timeout"),Math.max(1,deadline-Date.now()));
  const poll=setInterval(async()=>{if(polling||closed||reason)return;polling=true;try{if(await shouldStop())stop("stopped");}catch{stop("failed");}finally{polling=false;}},2000);
  child.stdout.on("data",c=>{if(output.length<10000)output=(output+c.toString()).slice(0,10000);});
  child.stdin.on("error",()=>{});
  let started=Promise.resolve();
  child.once("spawn",()=>{started=Promise.resolve().then(()=>onSpawn(child.pid)).then(()=>{if(!reason&&!closed)child.stdin.end(input);}).catch(()=>{if(closed)reason=reason||"failed";else stop("failed");});});
  child.once("error",()=>{reason=reason||"failed";});
  child.once("close",async code=>{closed=true;clearTimeout(timer);clearInterval(poll);await started;resolve({reason:reason||(code===0&&output.trim()?"done":"failed"),output:output.trim()});});
 });
}

export function createLocalDispatchQueue({ bridge, env = process.env, log = console, stateDir, runner = runProcess }) {
  if (!stateDir) throw Error("local dispatch queue stateDir required");
  const queueDirs = [join(stateDir, "dispatch-queue"), join(stateDir, deliveryQueue)];
  const resultsDir = join(stateDir, resultQueue), stopsDir = join(stateDir, stopQueue);
  const running = new Map();
  let polling = false, shutdown = false;

  const file = (dir, id) => join(dir, id + ".json");
  const stopped = id => !!readDispatchFile(file(stopsDir, id));
  const receipt = id => readDispatchFile(file(resultsDir, id));
  // A durable, exclusive "running" exists before launch. After interruption
  // of the bridge itself, never automatically rerun an uncertain claim.
  const result = (id, state, text, once = false) =>
    publishDispatchFile(file(resultsDir, id), { id, state, result: text, at: Date.now() }, once);
  const cancelled = (id, once = false) => result(id, "cancelled", "主机已确认停止。", once);

  async function execute(job, queueFile) {
    const { id, memberId } = job;
    let lease, heartbeat, lost = false, prevented = false;
    try {
      // Recheck after claim before even creating a process.
      if (stopped(id)) { cancelled(id); return; }
      const argv = configuredArgv("ROUND_TABLE_CLI_" + memberId.toUpperCase().replaceAll("-", "_"), env);
      const childEnv = { ...memberEnv(env), AI_TEAM_MEMBER: memberId };
      const out = await runner({
        argv, env: childEnv,
        input: "你收到一项派活任务。仅做明确范围内的工作，不再唤醒其他成员；需要额外风险操作就先报告，不自行执行。完成时直接输出交差结果。\n" + job.task,
        shouldStop: async () => shutdown || lost || stopped(id),
        onSpawn: async (pid) => {
          // runProcess does not send stdin unless onSpawn succeeds.
          if (stopped(id)) { prevented = true; throw Error("dispatch cancelled before input"); }
          const started = bridge.handleEvent({ type: "lease.start", source: "cli", member: memberId, pid, title: "别墅派活" });
          if (!started.ok || !started.lease_id) throw Error("lease refused");
          lease = started.lease_id;
          heartbeat = setInterval(() => { if (!bridge.handleEvent({ type: "lease.heartbeat", lease_id: lease }).ok) lost = true; }, 60000);
          heartbeat.unref();
        },
      });
      // Runner resolves only after child exit. If work finished before it
      // could be stopped, preserve the real completion, not a false cancel.
      if (prevented || (out.reason === "stopped" && stopped(id))) cancelled(id);
      else if (out.reason === "done") result(id, "done", out.output);
      else if (out.reason === "timeout") result(id, "failed", "执行超时（30 分钟），任务已停止；可以重试。");
      else result(id, "failed", "这次执行没成功，可能是工具没启动或连接中断。可以重试。");
    } catch {
      try { result(id, "failed", "这次执行没成功，可能是成员未配置或工具没启动。可以重试。"); }
      catch { /* claim remains; never silently restart potentially executed work */ }
    } finally {
      clearInterval(heartbeat);
      if (lease) bridge.handleEvent({ type: "lease.end", lease_id: lease, reason: "pid-gone" });
      try { if (receipt(id)?.state !== "running" && receipt(id)) await unlink(queueFile).catch(() => {}); }
      catch { /* keep unreadable state for inspection */ }
    }
  }

  async function tick() {
    if (polling || shutdown) return;
    polling = true;
    try {
      await Promise.all([...queueDirs, resultsDir, stopsDir].map(dir => mkdir(dir, { recursive: true })));
      // A cancel can arrive even before the queue file. Use exclusive receipt
      // creation; if a different worker already claimed, only it can confirm.
      for (const name of await readdir(stopsDir)) {
        const id = name.slice(0, -5);
        if (name.endsWith(".json") && isDispatchId(id) && stopped(id) && !receipt(id)) cancelled(id, true);
      }
      for (const queueDir of queueDirs) {
        const names = (await readdir(queueDir)).filter(n => n.endsWith(".json")).sort();
        for (const name of names) {
          const id = name.slice(0, -5);
          if (!isDispatchId(id)) continue;
          const path = join(queueDir, name);
          let job;
          try { job = readDispatchFile(path); } catch { continue; }
          if (!job || job.id !== id || !LOCAL_QUEUE_MEMBERS.includes(job.memberId) || typeof job.task !== "string") continue;
          const prev = receipt(id);
          if (prev) {
            if (["done", "failed", "cancelled"].includes(prev.state)) await unlink(path).catch(() => {});
            continue;
          }
          if (stopped(id)) { if (cancelled(id, true)) await unlink(path).catch(() => {}); continue; }
          if (running.has(job.memberId) || bridge.snapshot()[job.memberId]?.status === "working") continue;
          if (!result(id, "running", "", true)) continue;
          const p = execute(job, path).finally(() => running.delete(job.memberId));
          running.set(job.memberId, p);
        }
      }
    } catch (e) {
      log.warn?.("local dispatch queue scan failed:", e?.message);
    } finally {
      polling = false;
    }
  }

  return { tick, stop() { shutdown = true; return Promise.allSettled([...running.values()]); } };
}
