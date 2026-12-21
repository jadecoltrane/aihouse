// server.js — Status Bridge HTTP 服务。只监听 127.0.0.1:18790（本机）。
//   POST /event            收租约事件（lease.start / heartbeat / end / waiting）
//   GET  /health           存活与概要
//   GET  /debug/leases     当前全部租约 + 成员聚合状态（本地排错）
//   GET  /publish-queue    待中继发布的意图（?since=<seq>）
//   POST /publish-queue/ack {seq}  中继确认已发布到的 seq
// 无外部依赖，纯 Node 标准库。事件处理全是内存操作，响应 < 5ms。

import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Bridge, loadJson } from "./bridge.js";
import { createRoomService } from "../../server/src/room.mjs";
import { projectBridgeCall } from "./project-bridge.mjs";
import {debateBridgeCall} from "./debate-bridge.mjs";
import {createHostQueue} from "./host-queue.mjs";
import {createDispatchRelay,createDispatchWorker} from "./dispatch-worker.mjs";
import {createDispatchWebLeases} from "./dispatch-web-leases.mjs";
import {createLocalDispatchQueue} from "./dispatch-local-queue.mjs";
import {createHostAutostart} from "./host-autostart.mjs";
import {createWorkbenchDecisionPoller,createDecisionRouter} from "./workbench-decisions.mjs";
import {createWorkbenchSync} from "./workbench-sync.mjs";
import {createPipelineLauncher} from "./pipeline-runner.mjs";
import {repoRoot} from "./pipeline-host.mjs";
import {pruneConsumedEvidence} from "./evidence-retention.mjs";
const room = createRoomService();
const hostQueue=createHostQueue({project:projectBridgeCall,debate:debateBridgeCall,...(process.env.ROOM_DISPATCH_TASKS==="1"?{dispatch:(...args)=>createDispatchRelay()(...args)}:{}),dir:process.env.ROOM_HOST_QUEUE_DIR||fileURLToPath(new URL("../.host-claims/",import.meta.url))});
let dispatchTimer,dispatchWorker,dispatchWebLeases,localQueueTimer,localQueue,autoTimer,hostAutostart,workbenchTimer,evidenceTimer,workbenchSyncTimer,workbenchSync;

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const PORT = Number(process.env.STATUS_BRIDGE_PORT || 18790);
const HOST = "127.0.0.1";

const config = loadJson(join(ROOT, "config", "member-routing.json"), loadJson(join(ROOT,"config","member-routing.example.json"),{}));
const ignore = loadJson(join(ROOT, "config", "ignore-patterns.json"), { patterns: [] });

const paths = {
  state: join(ROOT, "state", "state.json"),
  outbox: join(ROOT, "state", "publish-queue.jsonl"),
  relayOffset: join(ROOT, "state", "relay-offset.json"),
  alerts: join(ROOT, "state", "alerts.jsonl"),
};

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  warn: (...a) => console.warn(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
};

const bridge = new Bridge({ config, ignorePatterns: ignore.patterns || [], paths, log });

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "content-type": "application/json", "content-length": Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => { chunks.push(c); if (Buffer.concat(chunks).length > 256 * 1024) { req.destroy(); reject(new Error("body too large")); } });
    req.on("end", () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  try {
    if(url.pathname.startsWith("/room/host/")){
      if(req.method!=="POST")return send(res,404,{ok:false,error:"not found"});
      const token=String(req.headers.authorization||"").replace(/^Bearer /,"");
      try{return send(res,200,await hostQueue(url.pathname.slice("/room/host/".length),await readBody(req),token));}
      catch(e){return send(res,e.status||400,{ok:false,error:e.status?e.message:"host queue unavailable"});}
    }
    if(url.pathname.startsWith("/room/debates/")){
      if(req.method!=="POST")return send(res,404,{ok:false,error:"not found"});
      const operation=url.pathname.slice("/room/debates/".length);
      const token=String(req.headers.authorization||"").replace(/^Bearer /,"");
      try{return send(res,200,await debateBridgeCall(operation,await readBody(req),token));}
      catch(e){return send(res,e.status||400,{ok:false,error:e.message});}
    }
    if (url.pathname.startsWith("/room/projects/")) {
      if(req.method!=="POST")return send(res,404,{ok:false,error:"not found"});
      const operation=url.pathname.slice("/room/projects/".length);
      const token=String(req.headers.authorization||"").replace(/^Bearer /,"");
      try {return send(res,200,await projectBridgeCall(operation,await readBody(req),token));}
      catch(e){return send(res,e.status||400,{ok:false,error:e.message});}
    }
    if (url.pathname.startsWith("/room/")) {
      const name = "room_" + url.pathname.slice(6);
      if (req.method !== "POST" || !["room_context", "room_read", "room_post", "room_pass"].includes(name)) return send(res, 404, { ok: false, error: "not found" });
      // Deliberately disjoint from /event: no leases, publisher or wakeups.
      try { return send(res, 200, await room[name](await readBody(req))); }
      catch (e) { return send(res, e.status || 400, { ok: false, error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/event") {
      const ev = await readBody(req);
      const out = bridge.handleEvent(ev);
      if (out.ok) {
        // 顺手附带待中继数与合并后的待发清单（≤4 条），让调用方一眼看到还攒了多少。
        const pu = bridge.publisher.pendingUpdates();
        out.pending_relay_count = pu.updates.length;
        out.pending_updates = pu.updates.slice(0, 4);
      }
      return send(res, out.ok ? 200 : 400, out);
    }
    if (req.method === "GET" && url.pathname === "/health") {
      const snap = bridge.snapshot();
      return send(res, 200, { ok: true, uptime: process.uptime(), leases: bridge.aggregator.leases.size, members: snap });
    }
    // 轻量探针：只返回待中继数，不列整条队列。供 drain Hook 先确认真有
    // 新条目再拉起 Node 脚本，避免每 30 秒冷启动一次 Node。
    if (req.method === "GET" && url.pathname === "/pending") {
      const { maxSeq, updates } = bridge.publisher.pendingUpdates();
      return send(res, 200, { relayOffset: bridge.publisher.relayOffset, maxSeq, pendingCount: updates.length, hasPending: updates.length > 0 });
    }
    if (req.method === "GET" && url.pathname === "/debug/leases") {
      return send(res, 200, { leases: bridge.aggregator.debugLeases(), members: bridge.snapshot() });
    }
    if (req.method === "GET" && url.pathname === "/publish-queue") {
      const since = Number(url.searchParams.get("since") || 0);
      const items = bridge.publisher.pendingIntents().filter((x) => x.seq > since);
      const { maxSeq, updates } = bridge.publisher.pendingUpdates();
      return send(res, 200, { items, relayOffset: bridge.publisher.relayOffset, maxSeq, updates, lastRelayedByMember: bridge.publisher.lastRelayedByMember });
    }
    if (req.method === "POST" && url.pathname === "/publish-queue/ack") {
      const body = await readBody(req);
      const ok = bridge.publisher.ack(Number(body.seq), body.relayed);
      return send(res, 200, { ok, relayOffset: bridge.publisher.relayOffset, lastRelayedByMember: bridge.publisher.lastRelayedByMember });
    }
    return send(res, 404, { ok: false, error: "not found" });
  } catch (e) {
    return send(res, 500, { ok: false, error: e.message });
  }
});

server.listen(PORT, HOST, () => {
  log.info(`[status-bridge] listening on http://${HOST}:${PORT} (pid ${process.pid})`);
  bridge.start();
  // 本地文件队列执行器无条件启动（主人 2026-12-14 定）：空间把任务写进
  // state/dispatch-queue/，这里直接跑，结果写 state/dispatch-results/。
  localQueue=createLocalDispatchQueue({bridge,log,stateDir:join(ROOT,"state")});
  void localQueue.tick();
  localQueueTimer=setInterval(()=>void localQueue.tick(),5000);localQueueTimer.unref();
  // 议事/辩论自动触发：每 60 秒 poll OPEN 档案（私密辩论也主持）并 spawn runner。
  hostAutostart=createHostAutostart({hostQueue,token:process.env.ROUND_TABLE_TOKEN_CHII});
  void hostAutostart.tick();
  autoTimer=setInterval(()=>void hostAutostart.tick(),60000);autoTimer.unref();
  if(process.env.ROOM_DISPATCH_TASKS==="1"){
    try{const relay=createDispatchRelay();dispatchWorker=createDispatchWorker({relay,bridge,log});dispatchWebLeases=createDispatchWebLeases({relay,bridge,token:process.env.ROUND_TABLE_TOKEN_CHII,log});const tick=()=>{void dispatchWorker.tick();void dispatchWebLeases.tick();};tick();dispatchTimer=setInterval(tick,5000);dispatchTimer.unref();}
    catch{/* 旧 relay worker 保留，缺配置时静默（本地队列已接管派活）。 */}
  }
  // 工作台拍板唤醒（全私有本地通道，不经 GitHub / room-journal）：
  // 每 5 秒轮询 state/workbench-decision-outbox.json，去重后路由并敲门铃唤醒小叽。
  const stateDir=process.env.AIHOUSE_STATE_DIR||join(ROOT,"state");
  const router=createDecisionRouter({stateDir,launchPipeline:createPipelineLauncher({stateDir,log}),log});
  const poller=createWorkbenchDecisionPoller({stateDir,log,onDecision:(e)=>router.routeDecision(e)});
  void poller.tick();workbenchTimer=setInterval(()=>void poller.tick(),5000);workbenchTimer.unref();
  // Pull reports independently of the phone and the legacy dispatch switch.
  if(process.env.ROUND_TABLE_SPACE_RELAY_URL && process.env.ROUND_TABLE_TOKEN_CHII){
    try{
      workbenchSync=createWorkbenchSync({log});
      void workbenchSync.tick();
      workbenchSyncTimer=setInterval(()=>void workbenchSync.tick(),15000);workbenchSyncTimer.unref();
    }catch{log.warn("[workbench] background sync relay is not configured correctly");}
  }
  // Local files only. Check daily without waking a model or touching cloud storage.
  const day=24*60*60*1000;
  let pruning=false;
  const retain=async ()=>{
    if(pruning||existsSync(join(stateDir,"workbench-pipeline.lock")))return;
    pruning=true;
    try{const retired=await pruneConsumedEvidence({repoRoot,stateDir,dryRun:false});if(retired.removed.length)log.info("[workbench] expired evidence pruned",retired.removed.length,"runs",retired.bytes,"bytes");}
    catch(e){log.warn("[workbench] evidence cleanup skipped:",e.message);}
    finally{pruning=false;}
  };
  void retain();evidenceTimer=setInterval(()=>void retain(),day);evidenceTimer.unref();
});

function shutdown(signal) {
  log.info(`[status-bridge] ${signal}, shutting down`);
  clearInterval(dispatchTimer);clearInterval(localQueueTimer);clearInterval(autoTimer);clearInterval(workbenchTimer);clearInterval(evidenceTimer);clearInterval(workbenchSyncTimer);void workbenchSync?.stop();dispatchWebLeases?.stop();hostAutostart?.stop();
  const finish=()=>{bridge.stop();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref();};
  const stops=[dispatchWorker?.stop(),localQueue?.stop()].filter(Boolean);
  if(stops.length)void Promise.allSettled(stops).finally(finish);else finish();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
