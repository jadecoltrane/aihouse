// reconciler.js — 活跃度探针 + 防僵尸三层联防。
// ① 每 5 秒对带 pid 的租约做 kill(pid, 0) 探活，进程不在 5 秒内补发 lease.end；
// ② 租约 TTL 180s（turn 租约 60s），无心跳过期即回收；
// ③ 停滞检测：pid 活着但超 10 分钟无心跳 → STALLED（+告警）；超 30 分钟强制回收。
// 兜底进程扫描：定期扫 /proc，找未被租约覆盖的 agy/codex/grok 进程补租约。
// 修法 A＋B（2026-12-10）：主会话续期改成委派感知（有工具活动 或 名下有
// 活跃委派子租约即续，含 DELEGATED 态父租约）；租约死后主会话恢复干活时
// 15 秒内自动重建（source=auto-resume，只认桥见过的 chii sessionId）。
// 2026-12-12 Jade 定的：纯聊天/语音不算干活——建租/续租/绿灯判定都只认
// transcript 里的 function_call/function_call_output（见 toolActivity.js），
// 不再看 jsonl mtime；虚拟机重启（boot_id 变化）清全部快照租约，灯立刻灭。

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SCAN_CMDS = ["agy", "codex", "grok"];

export class Reconciler {
  constructor(bridge, opts = {}) {
    this.bridge = bridge;
    this.config = bridge.config;
    this.agg = bridge.aggregator;
    this.log = bridge.log || console;
    this.scanEveryTicks = opts.scanEveryTicks ?? 60; // 每 60 个 tick（5 分钟）扫一次进程（兜底，bridge-exec 已覆盖主路径）
    this.tickCount = 0;
    this.timer = null;
    // 快照脏标记：只有结构变化（租约新建/结束、认领表新增）时才写盘，
    // 60 秒心跳只改内存时间戳，不每 5 秒 tick 写一次 state.json。
    this.snapshotDirty = false;
    // 见过的 chii sessionId（修法 B 认主会话用）。只认桥亲眼见过的 chii 租约
    // 上的 sessionId——~/agents/ 下有大量子线程的 session 目录，绝不能靠
    // “扫目录找新鲜文件”认主会话。来源：live 租约（每 tick 记）＋快照
    // （persistSnapshot 写进 state.json、restoreSnapshot 恢复，2026-12-11
    // 持久化，桥重启不再忘掉）。
    this.knownMainSessions = new Map(); // sessionId -> lastSeenAt
    this.bootId = this._readBootId();
  }

  // 读本机启动标识（/proc/sys/kernel/random/boot_id），虚拟机更换后会变。
  // 读失败 → null（不启用换机清洗）。
  _readBootId() {
    try {
      return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() || null;
    } catch {
      return null;
    }
  }

  start(intervalMs = 5000) {
    this.stop();
    this.timer = setInterval(() => this.tick(), intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  tick() {
    const now = Date.now();
    this.tickCount++;
    try { this.agg.promotePendingTurns(); } catch (e) { this.log.error?.("[reconciler] promote error", e); }

    for (const lease of [...this.agg.leases.values()]) {
      // ① PID 探活
      if (lease.pid) {
        let alive = true;
        try { process.kill(lease.pid, 0); } catch (e) { alive = e.code === "EPERM"; }
        if (!alive) {
          this.log.info?.(`[reconciler] pid ${lease.pid} gone, ending lease ${lease.id} (${lease.memberId})`);
          this.agg.endLease(lease.id, "pid-gone");
          continue;
        }
      }
      // ② TTL 过期回收
      if (now > lease.expiresAt) {
        this.log.info?.(`[reconciler] lease ${lease.id} (${lease.memberId}) expired, ending`);
        this.agg.endLease(lease.id, "ttl-expired");
        continue;
      }
      // ③ 停滞检测（只针对 ACTIVE 且带 pid 或有心跳来源的租约）。
      // source=subagent 的子租约没有独立心跳源，生命周期由父租约＋硬上限
      // 管，不走这里（否则续命用的 renewExpiry 不刷新 lastHeartbeatAt，
      // 10 分钟就被误判 STALLED）。
      if (lease.state === "ACTIVE" && lease.source !== "subagent") {
        const heavy = (this.config.heavy_commands || []).some((h) => (lease.command || "").includes(h));
        const stallMs = (heavy ? this.config.defaults.heavy_stall_minutes : this.config.defaults.stall_minutes) * 60 * 1000;
        if (now - lease.lastHeartbeatAt > stallMs) {
          lease.state = "STALLED";
          lease.stalledAt = now;
          lease.updatedAt = now;
          this.log.warn?.(`[reconciler] lease ${lease.id} (${lease.memberId}) STALLED: no heartbeat for ${Math.round((now - lease.lastHeartbeatAt) / 60000)}m`);
          this._writeAlert({ type: "stalled", leaseId: lease.id, memberId: lease.memberId, title: lease.title, command: lease.command, at: now });
          this.agg.onChange("lease.stalled", lease);
        }
      } else if (lease.state === "STALLED" && lease.stalledAt) {
        // 超 30 分钟仍无进展 → 强制回收
        if (now - lease.stalledAt > this.config.defaults.stall_force_minutes * 60 * 1000) {
          this.log.warn?.(`[reconciler] lease ${lease.id} (${lease.memberId}) force-ended after 30m stalled`);
          this.agg.endLease(lease.id, "stall-force");
        }
      }
    }

    if (this.tickCount % this.scanEveryTicks === 0) {
      try { this.scanProcesses(); } catch (e) { this.log.error?.("[reconciler] scan error", e.message); }
    }
    // 记下见过的 chii sessionId（供修法 B 认主会话用），每 tick 都记，
    // 租约过期被回收前一定已记下。新增 session 时快照变脏。
    try { this._noteMainSessions(); } catch (e) { this.log.error?.("[reconciler] note sessions error", e.message); }
    // 修法 B（死后自动重建）：每 3 个 tick（15s）跑一次，stat＋尾读探针
    //（有缓存）。新会话注册过一次 knownMainSessions 后，恢复干活（有工具
    // 活动）可自动点亮绿灯，纯聊天不点。
    if (this.tickCount % 3 === 0) {
      try { this.autoResumeMainAgentLeases(); } catch (e) { this.log.error?.("[reconciler] auto-resume error", e.message); }
    }
    // 修法 A（委派感知续期）＋委派子租约续命：每 12 个 tick（60s）跑一次。
    if (this.tickCount % 12 === 0) {
      try { this.autoRenewMainAgentLeases(); } catch (e) { this.log.error?.("[reconciler] auto-renew error", e.message); }
      try { this.renewDelegatedChildren(); } catch (e) { this.log.error?.("[reconciler] delegated-renew error", e.message); }
    }
    // 快照只在结构变化时写盘（脏标记由 onChange / 认领表新增时置位），
    // 心跳只改内存时间戳，不每 5 秒写一次 state.json。
    if (this.snapshotDirty) {
      this.persistSnapshot();
      this.snapshotDirty = false;
    }
  }

  // 记住见过的 chii sessionId（供修法 B 用）。只认桥亲眼见过的 chii 租约
  // 上的 sessionId——~/agents/ 下有大量子线程的 session 目录，绝不能靠
  // “扫目录找新鲜文件”认主会话，否则会把子线程的 session 也当成主会话。
  _noteMainSessions() {
    for (const lease of this.agg.leases.values()) {
      if (lease.memberId === "chii" && lease.sessionId) {
        if (!this.knownMainSessions.has(lease.sessionId)) this.snapshotDirty = true;
        this.knownMainSessions.set(lease.sessionId, Date.now());
      }
    }
  }

  // 该成员名下是否有活跃的委派子租约。只认 ACTIVE/WAITING_USER，
  // 外加 DELEGATED（按定义仍持有未结束的委派子租约，等价于活跃）；
  // STALLED 的不算（30 分钟内会被强制回收，届时父租约按正常路径处理）。
  _hasActiveDelegatedChildren(memberId) {
    let delegated;
    try {
      delegated = this.agg.delegatedActivity(memberId);
    } catch (e) {
      this.log.error?.("[reconciler] delegated check error", e.message);
      return false;
    }
    if (!delegated) return false;
    return delegated.children.some(
      (c) => c.state === "ACTIVE" || c.state === "WAITING_USER" || c.state === "DELEGATED"
    );
  }

  // 主会话 lease 自动续期（修法 A：委派感知，2026-12-10 Jade 定的）。
  // 续租条件（二选一）：① session jsonl 在保活窗口内新鲜（原有条件）；
  // ② 该成员名下有活跃的委派子租约。子线程活着 = 父级工作没做完，
  // 父租约就不该死。这把“等待”重新定义为“工作中”，与协调者的真实
  // 工作方式对齐（根因：2026-12-10 21:43，14 分钟等 Jade 回话，
  // jsonl 空档 837 秒超 600 秒窗口，续期器停续，租约过期翻 idle）。
  // 注意：父租约挂上子租约后会变 DELEGATED 态，所以续租范围必须包含
  // DELEGATED，否则委派一开始父租约就再也续不上——这正是 21:43 的死法。
  // STALLED 的父租约不续（heartbeat 会把它翻回 ACTIVE，冲掉停滞检测）。
  // 委派口径与蓝灯判定一致（只认自己名下的匿名子线程）：派给 gemini／
  // codex／grok 的跨成员 CLI 子租约不给父租约续命，对方干活时小叽干净
  // 变灰，等对方交活、小叽开始验收写入新日志时，自动重新亮绿。
  // 兜底上限按续命来源拆开：jsonl 持续有写入 → 180 分钟；
  // 纯靠委派子租约无写入续命 → 45 分钟。超长任务应由主会话发一条新的
  // lease.start（新租约、cap 重算）。cap 到顶后修法 B 会在主会话恢复活动时接手。
  autoRenewMainAgentLeases() {
    const now = Date.now();
    const cfg = this.config.defaults || {};
    // 2026-12-12 Jade 定的：续租看工具活动不看 mtime（纯聊天不续租），
    // 窗口放宽到 600 秒（长工具调用/慢思考期间不误灭）。
    const windowMs = (cfg.main_agent_tool_renew_window_seconds ?? 600) * 1000;
    const maxRenewMs = (cfg.main_agent_max_renew_minutes ?? 180) * 60 * 1000;
    const maxRenewDelegatedMs = (cfg.main_agent_max_renew_delegated_minutes ?? 45) * 60 * 1000;
    const delegated = this._hasActiveDelegatedChildren("chii");
    // 同 session 多条租约共用一次探针结果（探针本身有 mtime/size 缓存，
    // 这里再按 session 去重，避免多租约重复尾读）。
    const toolFreshBySession = new Map();
    for (const lease of [...this.agg.leases.values()]) {
      try {
        if (lease.memberId !== "chii" || !lease.sessionId) continue;
        if (lease.state !== "ACTIVE" && lease.state !== "WAITING_USER" && lease.state !== "DELEGATED") continue;
        if (!toolFreshBySession.has(lease.sessionId)) {
          const t = this.agg.toolActivity.latestToolActivityMs(lease.sessionId);
          toolFreshBySession.set(lease.sessionId, t != null && now - t <= windowMs);
        }
        const fresh = toolFreshBySession.get(lease.sessionId);
        if (!fresh && !delegated) {
          // 活动已停且无委派中的子线程：不续，租约 180s TTL 到期后自然回收。
          // 同时把 cap 计时清掉，这样若只是短暂静默（租约还没过期）后又恢复
          // 活动，cap 窗口重算。
          if (lease.autoRenewSince) lease.autoRenewSince = null;
          if (lease.autoRenewDelegationSince) lease.autoRenewDelegationSince = null;
          continue;
        }
        if (fresh) {
          // jsonl 有写入：走 180 分钟上限，委派-only 计时清零。
          if (lease.autoRenewSince == null) lease.autoRenewSince = now;
          if (lease.autoRenewDelegationSince) lease.autoRenewDelegationSince = null;
          if (now - lease.autoRenewSince > maxRenewMs) {
            this.log.warn?.(`[reconciler] auto-renew: lease ${lease.id} hit max renew ${Math.round(maxRenewMs / 60000)}m, stop`);
            continue;
          }
        } else {
          // 纯靠委派无写入：走更短的 45 分钟上限，防止僵尸子租约互续拖 2 小时。
          if (lease.autoRenewDelegationSince == null) lease.autoRenewDelegationSince = now;
          if (now - lease.autoRenewDelegationSince > maxRenewDelegatedMs) {
            this.log.warn?.(`[reconciler] auto-renew: lease ${lease.id} hit delegated-only max renew ${Math.round(maxRenewDelegatedMs / 60000)}m, stop`);
            continue;
          }
        }
        this.agg.heartbeat(lease.id);
      } catch (e) {
        this.log.error?.("[reconciler] auto-renew error", e.message);
      }
    }
  }

  // 委派子租约续期（蓝灯续航，2026-12-11 Jade 定的）。
  // source=subagent 的子租约没有 pid、没有心跳来源，TTL 180 秒一到就死，
  // 蓝灯最多亮 3 分钟。父租约活着时由续期器每 60 秒顺手续一次，
  // 与修法 A 同节奏。只续 parentId 指向 live chii 租约的子租约；父租约
  // 死后（或 cap 到顶停续后）子租约不再续，180 秒内自然过期，不会僵死。
  // CLI 子租约不用这里续——bridge-exec 每 60 秒自己发 heartbeat。
  // 打破父子互续死循环：子租约不能只靠「父活着」无脑续命——它没有独立
  // 活性信号（无 pid、无 session 心跳），崩了没发 end 时会和父租约互相
  // 架着续到 120 分钟 cap。所以加两道闸：① 硬上限（出生起 30 分钟，
  // delegated_child_max_age_minutes），到点不再续；② 只续过期时间
  // （renewExpiry），不刷新 lastHeartbeatAt、不翻 STALLED，STALLED
  // 检测（tick 里已跳过 subagent）不被冲掉。
  renewDelegatedChildren() {
    const now = Date.now();
    const cfg = this.config.defaults || {};
    const maxAgeMs = (cfg.delegated_child_max_age_minutes ?? 30) * 60 * 1000;
    for (const lease of [...this.agg.leases.values()]) {
      try {
        if (lease.source !== "subagent") continue;
        if (lease.state !== "ACTIVE" && lease.state !== "WAITING_USER") continue;
        const parent = lease.parentId ? this.agg.leases.get(lease.parentId) : null;
        if (!parent || parent.memberId !== "chii") continue;
        if (parent.state !== "ACTIVE" && parent.state !== "WAITING_USER" && parent.state !== "DELEGATED") continue;
        if (now - lease.createdAt > maxAgeMs) {
          this.log.warn?.(`[reconciler] delegated child ${lease.id} hit max age ${Math.round(maxAgeMs / 60000)}m, stop renewing`);
          continue;
        }
        this.agg.renewExpiry(lease.id);
      } catch (e) {
        this.log.error?.("[reconciler] delegated-renew error", e.message);
      }
    }
  }

  // 主会话 lease 死后自动重建（修法 B，2026-12-10 Jade 定的）。
  // 每 15 秒跑一次（只做 fs.stat，几乎零开销）。条件：某已知主会话 session 的
  // jsonl 在保活窗口内新鲜（小叽刚恢复活动），且当前没有任何 live 的 chii
  // 租约带这个 sessionId，且文件状态比显式结束水位新（结束之后确实又有
  // 新写入）→ 自动新建一条租约，source 记 auto-resume，
  // TTL／心跳规则与正常 lease 相同；新建后修法 A 会继续接手续租。
  // 只认 knownMainSessions 里的 sessionId（见 _noteMainSessions）；
  // 新 session 靠主会话开工发 lease.start（修法 C 约定）或快照恢复来认领。
  // 水位防诈尸：正常 lease.end 后，防抖 30 秒内的工具返回和收尾回复还会
  // 写 jsonl，水位是在防抖结束、真正翻 idle 那一刻采的；重建前必须比水位
  // 新，否则就是旧任务的尾巴写入，不建。0 token：只走本机文件状态＋内存
  // 租约表，不调模型、不叫醒 Hook（新租约的状态变化会正常走
  // publisher→outbox→中继，那是本来就该发的）。
  autoResumeMainAgentLeases() {
    const now = Date.now();
    const cfg = this.config.defaults || {};
    const windowMs = (cfg.main_agent_keepalive_window_seconds ?? 240) * 1000;
    const sessionsDir = cfg.main_agent_sessions_dir || join(process.env.HOME || "/home/hatch", "agents");
    const staleAfterMs = 24 * 3600 * 1000; // 超过 24 小时没动静的 session 不再惦记
    for (const sessionId of [...this.knownMainSessions.keys()]) {
      try {
        const file = join(sessionsDir, `agent-${sessionId}`, "sessions", `${sessionId}.jsonl`);
        let st;
        try {
          st = statSync(file);
        } catch {
          this.knownMainSessions.delete(sessionId);
          continue;
        }
        if (now - st.mtimeMs > staleAfterMs) {
          this.knownMainSessions.delete(sessionId);
          continue;
        }
        // 2026-12-12 Jade 定的：建租必须有工具活动证据（240 秒内有
        // function_call/function_call_output），纯聊天写 jsonl 不建租不点灯。
        const toolAt = this.agg.toolActivity.latestToolActivityMs(sessionId);
        if (toolAt == null || now - toolAt > windowMs) continue;
        // 只认未过期的 live 租约：过期未回收的租约不能挡住重建
        //（否则灯灭着却永远建不回来）。
        const hasLive = [...this.agg.leases.values()].some(
          (l) => l.memberId === "chii" && l.sessionId === sessionId && l.expiresAt > now
        );
        if (hasLive) continue; // 已有租约，不重复建
        // 刚显式结束、防抖还没走完：水位没采，尾巴写入会误判成新活动，先不建。
        if (this.agg.recentlyEndedSessions && this.agg.recentlyEndedSessions.has(sessionId)) continue;
        // 水位检查：显式结束之后没有新写入 → 不重建（防尾巴写入诈尸）。
        // 工具活动也必须晚于水位采样时刻，旧任务的工具尾巴不算恢复活动。
        const wm = this.agg.lastExplicitEndWatermark.get(sessionId);
        if (wm && st.mtimeMs <= wm.mtimeMs && st.size <= wm.size) continue;
        if (wm?.at && toolAt <= wm.at) continue;
        const lease = this.agg.startLease({
          member: "chii",
          session_id: sessionId,
          source: "auto-resume",
          title: "正在执行任务",
        });
        this.knownMainSessions.set(sessionId, now);
        this.log.info?.(`[reconciler] auto-resume: created lease ${lease.id} for session ${sessionId}`);
      } catch (e) {
        this.log.error?.("[reconciler] auto-resume error", e.message);
      }
    }
  }

  _writeAlert(alert) {
    try {
      appendFileSync(this.bridge.paths.alerts, JSON.stringify(alert) + "\n");
    } catch { /* ignore */ }
  }

  // 兜底进程扫描：/proc 里找未被租约覆盖的已知 CLI 进程
  scanProcesses() {
    let pids = [];
    try {
      pids = execFileSync("ls", ["/proc"], { encoding: "utf8" }).split("\n").filter((x) => /^\d+$/.test(x));
    } catch { return; }
    const covered = new Set([...this.agg.leases.values()].map((l) => l.pid).filter(Boolean));
    const scanLeaseByPid = new Map([...this.agg.leases.values()].filter((l) => l.source === "scan" && l.pid).map((l) => [l.pid, l]));
    const ignoreRes = (this.bridge.ignorePatterns || []).map((p) => new RegExp(p));
    for (const pidStr of pids) {
      const pid = Number(pidStr);
      // 已被扫描租约覆盖的进程：续租（否则长任务会在 180s TTL 到期时闪灭一次，直到下次扫描才重建）
      if (scanLeaseByPid.has(pid)) {
        this.agg.heartbeat(scanLeaseByPid.get(pid).id);
        continue;
      }
      if (covered.has(pid)) continue;
      let cmdline = "";
      try { cmdline = readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0/g, " ").trim(); } catch { continue; }
      if (!cmdline) continue;
      const base = cmdline.split(" ")[0].split("/").pop();
      if (!SCAN_CMDS.includes(base)) continue;
      if (ignoreRes.some((re) => re.test(cmdline))) continue;
      // 只认本用户进程
      try {
        const status = readFileSync(`/proc/${pid}/status`, "utf8");
        const uid = /Uid:\s*(\d+)/.exec(status)?.[1];
        if (uid && Number(uid) !== process.getuid?.()) continue;
      } catch { continue; }
      this.log.info?.(`[reconciler] scan found uncovered ${base} pid=${pid}, creating fallback lease`);
      this.bridge.handleEvent({
        type: "lease.start", source: "scan", command: cmdline,
        argv: cmdline.split(" ").filter(Boolean), pid, cwd: "",
      });
    }
  }

  persistSnapshot() {
    try {
      // 认领表随快照一起持久化（2026-12-11）：只加字段，不改已有字段。
      // 另存 last_boot_id：虚拟机更换后 boot_id 会变，重启时据此清洗旧 PID 租约。
      // 水位表在 agg.serialize() 里一起存。只在结构变化时调用（脏标记）。
      const data = JSON.stringify({
        ...this.agg.serialize(),
        knownMainSessions: [...this.knownMainSessions.entries()],
        last_boot_id: this.bootId,
      });
      const tmp = this.bridge.paths.state + ".tmp";
      writeFileSync(tmp, data);
      renameSync(tmp, this.bridge.paths.state);
    } catch (e) { this.log.error?.("[reconciler] snapshot persist error", e.message); }
  }

  restoreSnapshot() {
    try {
      if (!existsSync(this.bridge.paths.state)) return 0;
      const data = JSON.parse(readFileSync(this.bridge.paths.state, "utf8"));
      // 换机清洗（Fix D，2026-12-12 加强）：快照里存的 last_boot_id 与
      // 当前 boot_id 不同，说明虚拟机换过了——旧租约全部作废（不只带 PID
      // 的：主会话租约恢复回来会让灯在新机器上假亮，Jade 要求重启后灯
      // 立刻灭）。只恢复 knownMainSessions 和水位表；真在干活的话修法 B
      // 会凭工具活动在 15 秒内重建。桥进程自身重启（boot_id 不变）行为
      // 不变，仍正常恢复。快照没有 last_boot_id（旧快照）时不清洗。
      let bootChanged = false;
      if (data.last_boot_id && this.bootId && data.last_boot_id !== this.bootId) {
        bootChanged = true;
        const before = (data.leases || []).length;
        data.leases = [];
        this.log.warn?.(`[reconciler] boot_id changed (${data.last_boot_id} -> ${this.bootId}), dropped all ${before} leases from snapshot`);
      }
      if (!data.last_boot_id || bootChanged) this.snapshotDirty = true; // 下次 tick 把当前 boot_id 写进快照
      const n = this.agg.restore(data);
      if (n > 0) this.log.info?.(`[reconciler] restored ${n} leases from snapshot`);
      // 认领表随快照持久化（2026-12-11）：桥重启后不再忘掉主会话。
      // 只认 [sessionId, lastSeenAt] 形、且 24 小时内见过的条目（与修法 B
      // 的 staleAfterMs 同口径）；旧快照没有该字段时跳过，不报错。
      if (Array.isArray(data.knownMainSessions)) {
        const now = Date.now();
        let restored = 0;
        for (const entry of data.knownMainSessions) {
          if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "number") continue;
          if (now - entry[1] > 24 * 3600 * 1000) continue;
          this.knownMainSessions.set(entry[0], entry[1]);
          restored++;
        }
        if (restored > 0) this.log.info?.(`[reconciler] restored ${restored} known main sessions from snapshot`);
      }
      // 顺带认领快照里的 chii sessionId，桥重启后修法 B 仍能找到主会话
      //（快照只留 1 小时内的租约，更老的 session 靠下一次 lease.start 重新认领）。
      this._noteMainSessions();
      return n;
    } catch (e) {
      this.log.error?.("[reconciler] snapshot restore error", e.message);
      return 0;
    }
  }
}
