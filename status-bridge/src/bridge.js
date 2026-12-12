// bridge.js — 组合层：把路由 / 聚合 / 文案 / 校验 / 发布接在一起。
// 对外只暴露 handleEvent(ev) 与 snapshot()；server.js 只负责 HTTP 进出。

import { readFileSync } from "node:fs";
import { Aggregator } from "./aggregator.js";
import { Publisher } from "./publisher.js";
import { Reconciler } from "./reconciler.js";
import { route, splitArgv } from "./router.js";
import { isRoomCommand } from "./room-ignore.js";

export class Bridge {
  constructor({ config, ignorePatterns, paths, log }) {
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
    if (type === "lease.start") {
      if (this.isIgnored(ev.command || "")) return { ok: true, ignored: true };
      const argv = ev.argv && ev.argv.length ? ev.argv : splitArgv(ev.command || "");
      const routed = ev.member ? { member: ev.member, via: "P0-explicit" } : route({ ...ev, argv }, this.config);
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
