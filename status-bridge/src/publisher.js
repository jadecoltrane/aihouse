// publisher.js — Diff 发布器：全系统唯一决定“空间该显示什么”的地方。
// 对比上次已发布快照，只在状态变化或 60s 心跳时发布。
//
// 发布通道（现状说明，见 README）：
//   主机上没有可直接调用 artifact action（setmemberstatus）的 API——
//   它只能由 Muse 的 artifact.invoke_action 工具或空间内浏览器 SDK 调用。
//   因此 Step 1 的 publisher 把“发布意图”写进耐久 outbox
//   （state/publish-queue.jsonl，逐行 JSON，seq 递增），
//   再由中继（relay：父 agent 或定时 drain 任务）读 outbox 调 setmemberstatus。
//   Bridge 侧保证：只有这里写 outbox，同一成员状态只有唯一权威计算逻辑。
//   未来若平台开放主机可调的 action 端口，把 transport 换成 direct 即可，
//   聚合/路由/文案逻辑一行不用改。

import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";

export class Publisher {
  constructor(bridge, opts = {}) {
    this.bridge = bridge;
    this.config = bridge.config;
    this.log = bridge.log || console;
    this.lastPublished = {}; // memberId -> {status, task, health, at}
    this.lastPublishAt = 0;
    this.lastCopyPublishAt = {}; // memberId -> 上次纯文案变更的发布时间（节流用）
    this.seq = 0;
    this.relayOffset = 0;
    // lastRelayedByMember: memberId -> {status, task, health}，空间上次真正被告知
    // 的状态。用于重启后去重（避免把已同步过的状态当成“变化”重发）以及
    // pendingUpdates 的无实质变化过滤。持久化在 relay-offset.json。
    this.lastRelayedByMember = {};
    this.directUrl = opts.directUrl || process.env.STATUS_BRIDGE_DIRECT_URL || null;
    this._loadOffset();
  }

  _loadOffset() {
    try {
      if (existsSync(this.bridge.paths.relayOffset)) {
        const d = JSON.parse(readFileSync(this.bridge.paths.relayOffset, "utf8"));
        this.relayOffset = d.lastAckedSeq || 0;
        this.seq = d.lastSeq || 0;
        this.lastRelayedByMember = d.lastRelayedByMember || {};
        // 用上次真正同步给空间的状态初始化 lastPublished：重启后 diff 不再把
        // 已同步过的成员误判为“变化”，从而不再 force 写全员 idle。
        const at = d.at || 0;
        for (const [memberId, st] of Object.entries(this.lastRelayedByMember)) {
          if (st && typeof st.status === "string") {
            this.lastPublished[memberId] = { status: st.status, task: st.task || "", health: st.health || "idle", activity: st.activity ?? null, at };
          }
        }
      }
    } catch { /* ignore */ }
    // 若无 offset 文件，从 outbox 行数恢复 seq
    if (this.seq === 0) {
      try {
        if (existsSync(this.bridge.paths.outbox)) {
          const lines = readFileSync(this.bridge.paths.outbox, "utf8").trim().split("\n").filter(Boolean);
          if (lines.length) this.seq = JSON.parse(lines[lines.length - 1]).seq || lines.length;
        }
      } catch { /* ignore */ }
    }
  }

  _saveOffset() {
    try {
      writeFileSync(this.bridge.paths.relayOffset, JSON.stringify({ lastAckedSeq: this.relayOffset, lastSeq: this.seq, lastRelayedByMember: this.lastRelayedByMember, at: Date.now() }));
    } catch { /* ignore */ }
  }

  // 从 outbox 文件重算 lastRelayedByMember：取 seq <= relayOffset 的条目，
  // 每成员只留最新一条（即空间截至该 seq 被告知的内容）。
  _recomputeRelayed() {
    const latest = {};
    try {
      if (existsSync(this.bridge.paths.outbox)) {
        for (const line of readFileSync(this.bridge.paths.outbox, "utf8").split("\n")) {
          if (!line.trim()) continue;
          try {
            const item = JSON.parse(line);
            if (item.seq <= this.relayOffset && item.memberId) {
              latest[item.memberId] = { status: item.status, task: item.task || "", health: item.health || (item.status === "working" ? "active" : "idle"), activity: item.activity ?? null };
            }
          } catch { /* skip bad line */ }
        }
      }
    } catch { /* ignore */ }
    for (const [memberId, st] of Object.entries(latest)) this.lastRelayedByMember[memberId] = st;
  }

  ack(seq, relayed) {
    if (typeof seq === "number" && seq > this.relayOffset) {
      this.relayOffset = seq;
      // 以 outbox 为准重算已同步快照；调用方如附带 relayed 快照，以调用方为准覆盖。
      this._recomputeRelayed();
      if (relayed && typeof relayed === "object") {
        for (const [memberId, st] of Object.entries(relayed)) {
          if (st && typeof st.status === "string") {
            this.lastRelayedByMember[memberId] = { status: st.status, task: st.task || "", health: st.health || (st.status === "working" ? "active" : "idle"), activity: st.activity ?? null };
          }
        }
      }
      this._saveOffset();
      this._maybeRotateOutbox();
      return true;
    }
    return false;
  }

  pendingIntents() {
    const out = [];
    try {
      if (!existsSync(this.bridge.paths.outbox)) return out;
      for (const line of readFileSync(this.bridge.paths.outbox, "utf8").split("\n")) {
        if (!line.trim()) continue;
        try {
          const item = JSON.parse(line);
          if (item.seq > this.relayOffset) out.push(item);
        } catch { /* skip bad line */ }
      }
    } catch { /* ignore */ }
    return out;
  }

  // 合并后的有效待发布变更：每成员只留待发布区最新一条，再滤掉与空间上次
  // 被告知状态（lastRelayedByMember）无实质变化的项。无 relay 记录的成员
  // 视为 idle + 空文案。返回 {maxSeq, updates}，updates 按 memberId 排序。
  pendingUpdates() {
    const latest = {};
    let maxSeq = 0;
    for (const item of this.pendingIntents()) {
      if (item.seq > maxSeq) maxSeq = item.seq;
      if (item.memberId && this.config.members.includes(item.memberId)) latest[item.memberId] = item; // discard pending legacy codex entries, keep maxSeq for ack
    }
    const updates = [];
    for (const item of Object.values(latest)) {
      const prev = this.lastRelayedByMember[item.memberId] || { status: "idle", task: "" };
      if (prev.status !== item.status || (prev.task || "") !== (item.task || "") || (prev.activity ?? null) !== (item.activity ?? null)) {
        updates.push({
          memberId: item.memberId,
          status: item.status,
          task: item.task || "",
          health: item.health || (item.status === "working" ? "active" : "idle"),
          activity: item.activity ?? null,
          activeTaskCount: item.activeTaskCount ?? 0,
          seq: item.seq,
        });
      }
    }
    updates.sort((a, b) => a.memberId.localeCompare(b.memberId));
    return { maxSeq, updates };
  }

  // 计算期望快照并按需发布。只在状态/文案真的变了时才写队列；60s 无变化心跳
  // 默认关闭（outbox_heartbeat_enabled，见 config defaults），仅当 directUrl
  // 启用（未来直连）或配置显式打开时才发。重启也不重发无变化的成员——
  // lastPublished 已由 lastRelayedByMember 初始化，diff 为准。
  publishIfNeeded(snapshot) {
    const now = Date.now();
    const cfg = this.config?.defaults || {};
    const copyThrottleMs = (cfg.copy_throttle_seconds ?? 90) * 1000;
    const changed = [];
    for (const [memberId, st] of Object.entries(snapshot)) {
      const prev = this.lastPublished[memberId];
      if (!prev || prev.status !== st.status || prev.task !== st.task || prev.health !== st.health || (prev.activity ?? null) !== (st.activity ?? null)) {
        // 灯色翻转（status / activity 变了）立刻推；纯文案微调（只 task 变了，
        // 灯色和 health 都没变）90 秒节流一次，省中继唤醒。节流时不更新
        // lastPublished，diff 留到下次（心跳会再触发 publishIfNeeded）。
        const colorChanged = !prev || prev.status !== st.status || (prev.activity ?? null) !== (st.activity ?? null);
        const copyOnly = prev && !colorChanged && prev.health === st.health && prev.task !== st.task;
        if (copyOnly && now - (this.lastCopyPublishAt[memberId] || 0) < copyThrottleMs) {
          continue;
        }
        changed.push({ memberId, ...st });
      }
    }
    const heartbeatEnabled = this.directUrl != null || this.config?.defaults?.outbox_heartbeat_enabled === true;
    const heartbeatDue = heartbeatEnabled && (now - this.lastPublishAt > 60 * 1000);
    const working = Object.values(snapshot).some((s) => s.status === "working");
    if (changed.length === 0 && !(heartbeatDue && working)) return [];

    const published = [];
    // 有变化的成员立即发布；心跳时只重发 working 的成员（保活），idle 不刷
    const targets = changed.length > 0 ? changed : Object.entries(snapshot)
      .filter(([, st]) => st.status === "working")
      .map(([memberId, st]) => ({ memberId, ...st }));
    for (const t of targets) {
      const intent = {
        seq: ++this.seq,
        ts: now,
        memberId: t.memberId,
        status: t.status,
        task: t.task || "",
        health: t.health || "active",
        activity: t.activity ?? null,
        activeTaskCount: t.activeTaskCount ?? 0,
      };
      try {
        appendFileSync(this.bridge.paths.outbox, JSON.stringify(intent) + "\n");
      } catch (e) {
        this.log.error?.("[publisher] outbox append failed", e.message);
        continue;
      }
      this.lastPublished[t.memberId] = { status: t.status, task: t.task, health: t.health, activity: t.activity ?? null, at: now };
      this.lastCopyPublishAt[t.memberId] = now;
      published.push(intent);
      this.log.info?.(`[publisher] ${t.memberId} -> ${t.status} ${t.task ? `「${t.task}」` : ""} (seq ${intent.seq})`);
      if (this.directUrl) {
        // 未来直连接口：POST intent 到配置的端点（现阶段未配置则只写 outbox）
        fetch(this.directUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(intent) })
          .catch(() => {});
      }
    }
    if (published.length > 0) { this.lastPublishAt = now; this._saveOffset(); this._maybeRotateOutbox(); }
    return published;
  }

  // outbox 轮转：文件超 1000 行，或全部 ack 且超 50 行时，只留最近 50 行。
  // seq 靠 relay-offset.json 续号，截断文件不影响续号和待发布判定。
  // 先 stat 文件大小，小文件（<50KB）直接跳过，不读整文件。
  _maybeRotateOutbox() {
    try {
      if (!existsSync(this.bridge.paths.outbox)) return;
      const sz = statSync(this.bridge.paths.outbox).size;
      if (sz < 50 * 1024) return;
      const lines = readFileSync(this.bridge.paths.outbox, "utf8").split("\n").filter(Boolean);
      const allAcked = this.relayOffset >= this.seq;
      if (lines.length <= 1000 && !(allAcked && lines.length > 50)) return;
      const keep = lines.slice(-50);
      writeFileSync(this.bridge.paths.outbox, keep.length ? keep.join("\n") + "\n" : "");
      this.log.info?.(`[publisher] outbox rotated: ${lines.length} -> ${keep.length} lines`);
    } catch { /* ignore */ }
  }
}
