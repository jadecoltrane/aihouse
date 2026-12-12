// bridge.js — 组合层：把路由 / 聚合 / 文案 / 校验 / 发布接在一起。
// 对外只暴露 handleEvent(ev) 与 snapshot()；server.js 只负责 HTTP 进出。

import { readFileSync } from "node:fs";
import { Aggregator } from "./aggregator.js";
import { Publisher } from "./publisher.js";
import { Reconciler } from "./reconciler.js";
import { route, splitArgv, normalizeRoutingConfig, MEMBERS } from "./router.js";
import { authenticateProjectActor } from "../../server/src/project-auth.mjs";
import { isRoomCommand } from "./room-ignore.js";

export class Bridge {
  constructor({ config, ignorePatterns, paths, log }) {
    config=normalizeRoutingConfig(config);
    this.config = config;
    this.ignorePatterns = ignorePatterns || [];
    this.paths = paths;
    this.log = log || console;
    this.aggregator = new Aggregator(config, {
      onChange: (kind) => {
        // 租约变化 → 立刻算一次发布；member.idle 由防抖回调触发，同样走这里
        if (kind === "member.idle") this.publisher.publishIfNeeded(this.aggregator.snapshot());
        else this.publisher.publishIfNeeded(this.aggregator.snapshot());
        // 结构变化（除高频 heartbeat 外）置脏快照：下个 tick 写盘。
        // heartbeat 只改内存时间戳，不写盘。
        if (kind !== "lease.heartbeat" && this.reconciler) this.reconciler.snapshotDirty = true;
      },
    });
    this.publisher = new Publisher(this);
    this.reconciler = new Reconciler(this);
  }

  isIgnored(command) {
    const joined = String(command || "");
    if (isRoomCommand(joined)) return true;
    return (this.ignorePatterns || []).some((p) => {
      try { return new RegExp(p).test(joined); } catch { return joined.includes(p); }
    });
  }

  // 事件入口：lease.start / lease.heartbeat / lease.end / lease.waiting
  handleEvent(ev) {
    const type = ev?.type;
    if (!type) return { ok: false, error: "missing type" };
    const existing=this.aggregator.leases.get(ev.lease_id);
    const debate=["debate-host","debate-speaker"].includes(ev.source)||["debate-host","debate-speaker"].includes(existing?.source);
    if(debate){
      try{authenticateProjectActor("chii",ev.dispatch_token);}catch{return {ok:false,error:"debate requires host credential"};}
      if(type==="lease.start"){
        const kind=ev.source,active=[...this.aggregator.leases.values()].filter(l=>l.expiresAt>this.aggregator.now());
        if(!/^[DV]-[0-9a-f]{12}$/.test(ev.debate_id??"")||!MEMBERS.has(ev.member)||existing)return {ok:false,error:"invalid debate lease"};
        if(kind==="debate-host"&&(ev.member!=="chii"||active.some(l=>l.source==="debate-host"||l.source==="debate-speaker")))return {ok:false,error:"another debate is active"};
        if(kind==="debate-speaker"&&(!active.some(l=>l.source==="debate-host"&&l.debateId===ev.debate_id)||active.some(l=>l.source==="debate-speaker")||typeof ev.turn_id!=="string"||!ev.turn_id.trim()))return {ok:false,error:"mic lease already held or host missing"};
        ev={type,source:kind,member:ev.member,debateId:ev.debate_id,turnId:ev.turn_id,title:"["+ev.debate_id+"] "+(kind==="debate-host"?"主持辩论":"自由辩论持麦")};
      }else{
        if(!existing||!["debate-host","debate-speaker"].includes(existing.source)||!["lease.heartbeat","lease.end"].includes(type))return {ok:false,error:"unknown debate lease"};
        ev={type,lease_id:ev.lease_id,reason:ev.reason};
      }
    }
    const web=ev.source==="web-dispatch"||existing?.source==="web-dispatch";
    if(web){
      try{authenticateProjectActor("chii",ev.dispatch_token);}catch{return {ok:false,error:"web-dispatch requires host credential"};}
      if(type==="lease.start"){
        if(!["gpt-chat","gemini"].includes(ev.member)||typeof ev.title!=="string"||!ev.title.trim()||Array.from(ev.title).length>120||existing)return {ok:false,error:"invalid web-dispatch start"};
        // Explicit host-held lease; no fake PID/session or implicit parent renewal.
        ev={type,source:"web-dispatch",member:ev.member,title:ev.title.trim(),ttl:180};
      }else{
        if(!existing||existing.source!=="web-dispatch")return {ok:false,error:"unknown web-dispatch lease"};
        // Never copy credentials, prompt text, session or PID into lease state.
        ev={type,lease_id:ev.lease_id,reason:ev.reason,waiting:ev.waiting};
        if(!["lease.heartbeat","lease.end"].includes(type))return {ok:false,error:"unsupported web-dispatch event"};
      }
    }
    if (type === "lease.start") {
      if (this.isIgnored(ev.command || "")) return { ok: true, ignored: true };
      const argv = ev.argv && ev.argv.length ? ev.argv : splitArgv(ev.command || "");
      const routed = route({ ...ev, argv }, this.config);
      if(!MEMBERS.has(routed.member))return {ok:false,error:"unknown member"};
      const lease = this.aggregator.startLease({ ...ev, argv, member: routed.member });
      // lease.start 立刻认领 session：短命租约（1 秒内结束）等不到 5 秒 tick 也能注册，
      // 否则修法 B 永远认不到它，防诈尸和真实短任务都会丢认领。
      if (this.reconciler) { try { this.reconciler._noteMainSessions(); } catch {} }
      return { ok: true, lease_id: lease.id, member: routed.member, via: routed.via };
    }
    if (type === "lease.heartbeat") {
      const lease = this.aggregator.heartbeat(ev.lease_id, ev);
      return lease ? { ok: true, lease_id: lease.id } : { ok: false, error: "unknown lease" };
    }
    if (type === "lease.end") {
      const lease = this.aggregator.endLease(ev.lease_id, ev.reason || "ended");
      return lease ? { ok: true, lease_id: lease.id } : { ok: false, error: "unknown lease" };
    }
    if (type === "lease.waiting") {
      const lease = this.aggregator.markWaitingUser(ev.lease_id, ev.waiting !== false);
      return lease ? { ok: true, lease_id: lease.id } : { ok: false, error: "unknown lease" };
    }
    return { ok: false, error: `unknown type ${type}` };
  }

  snapshot() {
    return this.aggregator.snapshot();
  }

  start() {
    this.reconciler.restoreSnapshot();
    this.reconciler.start(5000);
    // 启动时按 diff 推一次恢复的状态（lastPublished 已由 lastRelayedByMember
    // 初始化，无变化的成员不重发，重启不再写全员 idle）。
    this.publisher.publishIfNeeded(this.aggregator.snapshot());
  }

  stop() {
    this.reconciler.stop();
    this.reconciler.persistSnapshot();
  }
}

export function loadJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return fallback; }
}
