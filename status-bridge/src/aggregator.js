// aggregator.js — 租约表：多任务并发、按 memberId 聚合、引用计数、父子委派去重。
// 内部 4 态 ACTIVE / WAITING_USER / STALLED / IDLE（+ 租约级 DELEGATED / PENDING），
// 再投影到现有的 working / idle。仅当某成员名下活跃租约数为 0 才翻 idle。
// 退出防抖 30s：最后一条租约结束后先显示「刚完成：xxx」，30 秒后才翻 idle。

import { randomUUID} from "node:crypto";
import { statSync } from "node:fs";
import { join } from "node:path";
import { summarize} from "./summarizer.js";
import { createToolActivityProbe } from "./toolActivity.js";

const hostHeld = l=>["web-dispatch","debate-host","debate-speaker"].includes(l.source);
const PRIORITY = { STALLED: 4, WAITING_USER: 3, space: 2, "web-dispatch": 2, "debate-host":2, "debate-speaker":2, subagent: 1, cli: 1, cron: 1, turn: 0, scan: 0};

export class Aggregator {
constructor(config, opts = {}) {
this.config = config;
this.leases = new Map(); // leaseId -> lease
this.byMember = new Map(); // memberId -> Set(leaseId)
this.pendingIdle = new Map(); // memberId -> { timer, title, sessionIds}
this.lastFinished = new Map(); // memberId -> { title, at}
// 显式结束水位：sessionId -> {mtimeMs, size, at}。endLease 时不记，等 30 秒
// 防抖结束、真正翻 idle 的那一刻再采样（自然吃掉工具返回和收尾回复的尾巴
// 写入），否则修法 B 会被尾巴写入击穿、绿灯诈尸。随快照持久化，桥重启不丢。
this.lastExplicitEndWatermark = new Map();
// 刚显式结束的 session：sessionId -> 结束时间。防抖 30 秒窗口内修法 B
// 不得重建（水位还没采，尾巴写入会让它误判成新活动）。水位采完后清除；
// 新租约来了（session 恢复活动）也清除。
this.recentlyEndedSessions = new Map();
// 每 session 的结束水位定时器：sessionId -> timer。按 session 走，
// 不绑成员级 pendingIdle——同一成员有多个并发租约时，结束其中一条
// 也要给该 session 记水位，不能等成员全部 idle。
this.endWatermarkTimers = new Map();
this.onChange = opts.onChange || (() => {});
this.now = opts.now || (() => Date.now());
// 工具活动探针（2026-12-12）：绿灯判定看工具活动，不看 jsonl mtime，
// 纯聊天写文件不再点灯。opts 可注入（测试用），默认按 config 建。
this.toolActivity = opts.toolActivityProbe || createToolActivityProbe(config);
}

_memberSet(memberId) {
if (!this.byMember.has(memberId)) this.byMember.set(memberId, new Set());
return this.byMember.get(memberId);
}

_cancelPendingIdle(memberId) {
const p = this.pendingIdle.get(memberId);
if (p) { clearTimeout(p.timer); this.pendingIdle.delete(memberId); }
}

// 每 session 的结束水位：正常结束时先记 recentlyEnded（30 秒内修法 B 不建），
// 30 秒后采样水位（尾巴写入已落盘）再清除。按 session 走，与成员级 pendingIdle
// 脱钩——同一成员有多个并发租约时，结束其中一条也要给该 session 记水位。
_scheduleEndWatermark(sessionId) {
if (!sessionId) return;
this._cancelEndWatermark(sessionId);
this.recentlyEndedSessions.set(sessionId, this.now());
const timer = setTimeout(() => {
this.endWatermarkTimers.delete(sessionId);
this._recordEndWatermark(sessionId);
this.recentlyEndedSessions.delete(sessionId);
}, this.config.defaults.debounce_seconds * 1000);
timer.unref?.();
this.endWatermarkTimers.set(sessionId, timer);
}

_cancelEndWatermark(sessionId) {
if (!sessionId) return;
const t = this.endWatermarkTimers.get(sessionId);
if (t) { clearTimeout(t); this.endWatermarkTimers.delete(sessionId); }
this.recentlyEndedSessions.delete(sessionId);
}

startLease(ev) {
const id = ev.lease_id || randomUUID();
const ttl = hostHeld(ev)?180000:(ev.ttl?? (ev.source === "turn"
? this.config.defaults.turn_ttl_seconds
: this.config.defaults.ttl_seconds)) * 1000;
const now = this.now();
const lease = {
id,
memberId: ev.member,
parentId: ev.parent_lease_id || null,
parentMemberId: null,
source: ev.source || "cli",
title: ev.title || "",
command: ev.command || "",
argv: ev.argv || [],
model: ev.model || "",
channel: ["web","cli"].includes(ev.channel)?ev.channel:"",
role: ev.role || "",
cron: ev.cron || "",
url: ev.url || "",
pid: ev.pid?? null,
cwd: ev.cwd || "",
sessionId: ev.session_id || ev.sessionId || null,
autoRenewSince: null,
autoRenewDelegationSince: null,
promptSnippet: ev.prompt_snippet || "",
state: ev.source === "turn"? "PENDING": "ACTIVE",
createdAt: now,
updatedAt: now,
lastHeartbeatAt: now,
lastActivityAt: now,
expiresAt: now + ttl,
ttlMs: ttl,
...(hostHeld(ev)?{hardDeadline:now+(ev.source==="debate-speaker"?300000:3*3600000)}:{}),
...(ev.debateId?{debateId:ev.debateId,turnId:ev.turnId??null}:{}),
delegatedChildren: new Set(),
stalledAt: null,
promoteAt: ev.source === "turn"? now + 3000: null,
};
this.leases.set(id, lease);
this._memberSet(lease.memberId).add(id);
this._cancelPendingIdle(lease.memberId);
// 该 session 恢复活动：刚记的结束水位定时器作废（否则 30 秒后会给一个
// 活着的 session 记水位），recentlyEnded 也清掉，修法 B 不再挡它。
if (lease.sessionId) this._cancelEndWatermark(lease.sessionId);

// 父子委派：子租约归属不同于父租约 → 父租约标 DELEGATED
// 同时在子租约上记 parentMemberId：父租约过期被回收后，仍能凭它认出
// “这是某成员派出去的子线程”，蓝灯（只有子线程在跑）才不会因父租约
// 先死而灭掉。
if (lease.parentId && this.leases.has(lease.parentId)) {
const parent = this.leases.get(lease.parentId);
lease.parentMemberId = parent.memberId;
parent.delegatedChildren.add(id);
if (parent.memberId!== lease.memberId && parent.state === "ACTIVE") {
parent.state = "DELEGATED";
parent.updatedAt = now;
}
}
// turn 租约：同一成员 10 秒内第二条实质操作 → 立即提升
if (lease.state === "PENDING") {
const siblings = [...this._memberSet(lease.memberId)]
.map((x) => this.leases.get(x))
.filter((x) => x && x.id!== id && x.source === "turn" && x.state === "PENDING");
if (siblings.length > 0) {
lease.state = "ACTIVE"; lease.promoteAt = null;
for (const s of siblings) { s.state = "ACTIVE"; s.promoteAt = null;}
}
}
this.onChange("lease.start", lease);
return lease;
}

heartbeat(leaseId, ev = {}) {
const lease = this.leases.get(leaseId);
if (!lease) return null;
const now = this.now();
if(hostHeld(lease)&&(now>=lease.expiresAt||now>=lease.hardDeadline)){this.endLease(leaseId,"ttl-expired");return null;}
lease.lastHeartbeatAt = now;
lease.lastActivityAt = now;
lease.expiresAt = Math.min(now + lease.ttlMs,lease.hardDeadline??Infinity);
lease.updatedAt = now;
if (ev.title) lease.title = ev.title;
if (ev.prompt_snippet) lease.promptSnippet = ev.prompt_snippet;
if (lease.state === "STALLED") { lease.state = "ACTIVE"; lease.stalledAt = null;}
this.onChange("lease.heartbeat", lease);
return lease;
}

markWaitingUser(leaseId, waiting = true) {
const lease = this.leases.get(leaseId);
if (!lease) return null;
lease.state = waiting? "WAITING_USER": "ACTIVE";
lease.updatedAt = this.now();
this.onChange("lease.waiting", lease);
return lease;
}

endLease(leaseId, reason = "ended") {
const lease = this.leases.get(leaseId);
if (!lease) return null;
this.leases.delete(leaseId);
this._memberSet(lease.memberId).delete(leaseId);

// 子租约结束 → 父租约恢复 ACTIVE（若无其他委派中的子租约）
if (lease.parentId && this.leases.has(lease.parentId)) {
const parent = this.leases.get(lease.parentId);
parent.delegatedChildren.delete(leaseId);
if (parent.state === "DELEGATED" && parent.delegatedChildren.size === 0) {
parent.state = "ACTIVE";
parent.updatedAt = this.now();
}
}
this.lastFinished.set(lease.memberId, { title: lease.title || summarize(lease).text, at: this.now()});
// 崩溃类原因（pid-gone / ttl-expired / stall-force）：进程已死，立刻灭灯，不走 30 秒防抖。
// 正常结束（exit: / signal: / ended）：先挂“刚完成”30 秒防抖，再翻 idle，避免闪烁。
const immediateReasons = new Set(["pid-gone", "ttl-expired", "stall-force"]);
if (immediateReasons.has(reason)||hostHeld(lease)) {
// 崩溃/超时没有收尾回复的尾巴写入，水位直接在此时记。
if (lease.sessionId) this._recordEndWatermark(lease.sessionId);
this._cancelPendingIdle(lease.memberId);
this.onChange("lease.end", {...lease, endReason: reason});
return lease;
}
// 退出防抖：该成员无活跃租约 → 先挂 pendingIdle 再通知，
// 这样本次 onChange 的快照里已是“刚完成：xxx”working 态，发布出去；30 秒后 member.idle 再翻 idle。
// 结束水位按 session 单独记（_scheduleEndWatermark），不绑在这里——同一成员
// 有多个并发租约时，结束其中一条也要给该 session 记水位，不能等成员全部 idle。
if (lease.sessionId) this._scheduleEndWatermark(lease.sessionId);
if (this.activeLeaseCount(lease.memberId) === 0) {
const memberId = lease.memberId;
const title = this.lastFinished.get(memberId)?.title || "";
this._cancelPendingIdle(memberId);
const timer = setTimeout(() => {
this.pendingIdle.delete(memberId);
this.onChange("member.idle", { memberId, title});
}, this.config.defaults.debounce_seconds * 1000);
timer.unref?.();
this.pendingIdle.set(memberId, { timer, title});
}
this.onChange("lease.end", {...lease, endReason: reason});
return lease;
}

promotePendingTurns() {
const now = this.now();
let changed = false;
for (const lease of this.leases.values()) {
if (lease.state === "PENDING" && lease.promoteAt && now >= lease.promoteAt) {
lease.state = "ACTIVE"; lease.promoteAt = null; changed = true;
}
}
if (changed) this.onChange("lease.promoted", null);
return changed;
}

activeLeases(memberId) {
return [...(this._memberSet(memberId) || [])]
.map((id) => this.leases.get(id))
.filter((l) => l && (l.state === "ACTIVE" || l.state === "WAITING_USER" || l.state === "STALLED"));
}

activeLeaseCount(memberId) {
return this.activeLeases(memberId).length;
}

// 委派活动：该成员派出去的匿名子线程是否还在跑。只认自己名下的匿名
// 通用子线程（source=subagent、memberId=自己、带 parentId），父租约已
// 过期被回收也算（不依赖 parentMemberId / 父租约的 delegatedChildren，
// 父先死不断蓝）。跨成员委派（gemini/codex/grok 的 CLI 租约，parent
// 指向自己的主 lease）不算：算力归属对方成员，自己不亮蓝灯、不计入
// 「工作中 N」，否则同一件活会被算成 2 个人在干。
// 返回 { children, task } 或 null。task 取优先级最高的孩子的文案。
delegatedActivity(memberId) {
const children = [];
for (const lease of this.leases.values()) {
if (lease.memberId === memberId && lease.source === "subagent" && lease.parentId) {
children.push(lease);
}
}
const uniq = [...new Map(children.map((c) => [c.id, c])).values()];
if (uniq.length === 0) return null;
const sorted = [...uniq].sort((a, b) => {
const pa = a.state === "STALLED" ? PRIORITY.STALLED : a.state === "WAITING_USER" ? PRIORITY.WAITING_USER : (PRIORITY[a.source] ?? 0);
const pb = b.state === "STALLED" ? PRIORITY.STALLED : b.state === "WAITING_USER" ? PRIORITY.WAITING_USER : (PRIORITY[b.source] ?? 0);
return pb - pa || a.createdAt - b.createdAt;
});
const main = sorted[0];
const { text } = summarize(main, { parallel: uniq.length - 1 });
return { children: uniq, task: text };
}

// 该 session 的 jsonl 文件状态（mtime + 字节数），读失败 → null。
// 路径：`~/agents/agent-<sessionId>/sessions/<sessionId>.jsonl`。
_sessionStat(sessionId) {
const cfg = this.config.defaults || {};
const sessionsDir = cfg.main_agent_sessions_dir || join(process.env.HOME || "/home/hatch", "agents");
const file = join(sessionsDir, `agent-${sessionId}`, "sessions", `${sessionId}.jsonl`);
try {
const st = statSync(file);
return { mtimeMs: st.mtimeMs, size: st.size };
} catch {
return null;
}
}

// 记下某 session 显式结束时的 jsonl 水位（防抖结束、真正翻 idle 时采样）。
// 修法 B 重建前要拿当前文件状态跟它比：只有 mtime 或 size 涨了（结束之后
// 确实又有新写入），才算恢复活动；否则禁止重建，防止尾巴写入击穿诈尸。
_recordEndWatermark(sessionId) {
if (!sessionId) return;
const st = this._sessionStat(sessionId);
if (!st) return;
this.lastExplicitEndWatermark.set(sessionId, { mtimeMs: st.mtimeMs, size: st.size, at: this.now() });
}

// 该 session 最近是否有工具活动（主会话亲手出活的信号，2026-12-12 改）。
// 以前看 jsonl mtime，纯聊天/语音也写文件，会误点绿灯；现在只认
// function_call / function_call_output 的时间。窗口由调用方给：无委派时
// 用保活窗口（main_agent_keepalive_window_seconds），有活跃委派时用
// 绿转蓝静默阈值（delegated_silence_threshold_seconds）。
_sessionFresh(sessionId, windowMs) {
const t = this.toolActivity.latestToolActivityMs(sessionId);
if (t == null) return false;
return this.now() - t <= windowMs;
}

// 只延长租约过期时间，不碰 lastHeartbeatAt / lastActivityAt / state。
// 供 reconciler 给无 PID 的 subagent 子租约续命用：heartbeat 会刷新
// lastHeartbeatAt、冲掉 STALLED 检测，还会把 STALLED 翻回 ACTIVE。
// 这里只续过期时间，STALLED 判定（看 lastHeartbeatAt）不受影响。
renewExpiry(leaseId) {
const lease = this.leases.get(leaseId);
if (!lease) return null;
const now = this.now();
lease.expiresAt = now + lease.ttlMs;
lease.updatedAt = now;
return lease;
}

// 成员自己是否正在亲手出活（绿灯的判定）。入参是该成员的全部 live
// 租约（含 DELEGATED、不含 PENDING——派活后父租约会翻 DELEGATED，
// 若只看 activeLeases，“亲手在跑＋子线程也在跑”会被误判为没在跑）。
// - 有 sessionId 的租约（主会话）：任一 session 近期有工具活动即亲手在跑
//   （2026-12-12 改：只认 function_call/function_call_output，纯聊天不算）。
//   窗口按有无活跃委派拆开：无委派用保活窗口（默认 240 秒，防大模型
//   慢思考误灭）；有活跃委派用绿转蓝静默阈值（默认 75 秒，派完活
//   1 分多钟没新写入就切蓝灯）。600 秒一参两用已拆掉。
// - 无 sessionId 的租约（CLI 进程，如 gemini/grok/codex）：任一
//   ACTIVE/WAITING_USER/STALLED 租约即本人在跑（它们的租约就是进程
//   存活信号，没有 jsonl 可看）；只有 DELEGATED 租约说明本人在等下游。
// - 无 live 租约 → false。
_selfActive(leases, hasDelegation) {
const cfg = this.config.defaults || {};
const windowMs = hasDelegation
? (cfg.delegated_silence_threshold_seconds ?? 75) * 1000
: (cfg.main_agent_keepalive_window_seconds ?? 240) * 1000;
if(leases.some(l=>hostHeld(l)&&l.state==="ACTIVE"&&l.expiresAt>this.now()&&l.hardDeadline>this.now()))return true;
const withSession = leases.filter((l) => l.sessionId);
if (withSession.length === 0) {
return leases.some((l) => l.state === "ACTIVE" || l.state === "WAITING_USER" || l.state === "STALLED");
}
return withSession.some((l) => this._sessionFresh(l.sessionId, windowMs));
}

// 委派子租约是否还有活跃的：state ACTIVE/WAITING_USER，或 DELEGATED
//（按定义仍持有未结束的委派子租约，等价于活跃，覆盖嵌套委派链）。
// STALLED 的不算。与 reconciler._hasActiveDelegatedChildren 同口径。
_hasActiveDelegatedChildren(delegated) {
if (!delegated || !delegated.children) return false;
return delegated.children.some(
(c) => c.state === "ACTIVE" || c.state === "WAITING_USER" || c.state === "DELEGATED"
);
}

// 成员聚合状态（内部 4 态 → working/idle 投影）。
// activity（蓝绿灯）：self=成员自己正在亲手出活（绿灯）；delegated=
// 自己没出活、只有派出去的子线程在跑（蓝灯，在等人）；idle 时为 null。
// “亲手出活”见 _selfActive：有 session 的租约看 session jsonl 是否新鲜
// （无委派 240 秒保活窗口，有委派 75 秒绿转蓝静默阈值），无 session 的
// 租约活着即本人在跑。
// 判定顺序：自己亲手在跑 → self；否则有活跃子线程 → delegated；
// 否则刚完成防抖 → self；否则 idle。两个都有时优先 self（绿灯）。
// 注意：修法 A 会在有子线程时续租约，所以“租约在”≠“亲手在跑”——
// 只看租约会让等待中的主会话永远绿灯、蓝灯永远亮不起来（2026-12-10
// 晚 Jade 在截图里指出来了）。租约续期逻辑不动，只改显示判定。
memberState(memberId) {
const leases = [...(this._memberSet(memberId) || [])]
.map((id) => this.leases.get(id))
.filter((l) => l && (!hostHeld(l)||l.expiresAt>this.now()) && (l.state === "ACTIVE" || l.state === "WAITING_USER" || l.state === "STALLED" || l.state === "DELEGATED"));
const pendingIdle = this.pendingIdle.get(memberId);
// 先算委派：有活跃委派时亲手出活的判定用更短的静默阈值（绿转蓝），
// 无委派时用更长的保活窗口（防慢思考误灭）。
const delegated = this.delegatedActivity(memberId);
const hasDelegation = this._hasActiveDelegatedChildren(delegated);
if (this._selfActive(leases, hasDelegation)) {
// 主展示文案选举：STALLED > WAITING_USER > space > subagent/cli > turn
const sorted = [...leases].sort((a, b) => {
const pa = a.state === "STALLED"? PRIORITY.STALLED: a.state === "WAITING_USER"? PRIORITY.WAITING_USER: (PRIORITY[a.source]?? 0);
const pb = b.state === "STALLED"? PRIORITY.STALLED: b.state === "WAITING_USER"? PRIORITY.WAITING_USER: (PRIORITY[b.source]?? 0);
return pb - pa || a.createdAt - b.createdAt;
});
const main = sorted[0];
const parallel = leases.length - 1;
let prefix = "";
let internal = "ACTIVE";
let health = "active";
if (main.state === "STALLED") {
const mins = Math.max(1, Math.round((this.now() - (main.stalledAt || main.lastHeartbeatAt)) / 60000));
prefix = ``;
internal = "STALLED"; health = "stalled";
} else if (main.state === "WAITING_USER") {
prefix = "";
internal = "WAITING_USER"; health = "waiting_user";
}
const { text} = summarize(main, { prefix, parallel});
return { memberId, internal, status: "working", activity: "self", task: text, health, activeTaskCount: leases.length};
}
if (delegated && hasDelegation) {
return { memberId, internal: "DELEGATED", status: "working", activity: "delegated", task: delegated.task, health: "active", activeTaskCount: delegated.children.length };
}
if (pendingIdle) {
return { memberId, internal: "JUST_FINISHED", status: "working", activity: "self", task: `刚完成：${pendingIdle.title}`.slice(0, 120), health: "active", activeTaskCount: 0};
}
return { memberId, internal: "IDLE", status: "idle", activity: null, task: "", health: "idle", activeTaskCount: 0};
}

snapshot() {
const out = {};
for (const m of this.config.members) out[m] = this.memberState(m);
return out;
}

debugLeases() {
return [...this.leases.values()].map((l) => ({
id: l.id, memberId: l.memberId, parentId: l.parentId, parentMemberId: l.parentMemberId || null, source: l.source,
title: l.title, command: l.command, pid: l.pid, sessionId: l.sessionId || null,
autoRenewSince: l.autoRenewSince || null, state: l.state,
createdAt: l.createdAt, lastHeartbeatAt: l.lastHeartbeatAt, expiresAt: l.expiresAt,
delegatedChildren: [...l.delegatedChildren],
}));
}

// 快照持久化（原子写）。水位表一起存：桥重启后不丢结束水位，否则旧任务
// 会被修法 B 拉复活。
serialize() {
return {
savedAt: this.now(),
leases: [...this.leases.values()].map((l) => ({...l, delegatedChildren: [...l.delegatedChildren]})),
lastExplicitEndWatermark: [...this.lastExplicitEndWatermark.entries()],
};
}

restore(data) {
if (!data ||!Array.isArray(data.leases)) return 0;
let n = 0;
for (const raw of data.leases) {
if(hostHeld(raw))continue; // host must explicitly re-dispatch after bridge restart; never resurrect stale lease
if (this.now() - raw.createdAt > 3600 * 1000) continue; // 超过 1 小时的旧租约不恢复
const memberId=raw.memberId==="codex"?(raw.pid&&/(^|[\\/\s])codex(?:\s|$)/.test(raw.command||"")?"gpt-astra":null):raw.memberId;
if(!memberId||!this.config.members.includes(memberId))continue;
const lease = {...raw,memberId,parentMemberId:raw.parentMemberId==="codex"?"gpt-astra":raw.parentMemberId,delegatedChildren: new Set(raw.delegatedChildren || [])};
this.leases.set(lease.id, lease);
this._memberSet(lease.memberId).add(lease.id);
n++;
}
// 恢复结束水位表（旧快照没有该字段时跳过，不报错）。
if (Array.isArray(data.lastExplicitEndWatermark)) {
for (const entry of data.lastExplicitEndWatermark) {
if (!Array.isArray(entry) || typeof entry[0] !== "string" || !entry[1] || typeof entry[1].mtimeMs !== "number") continue;
this.lastExplicitEndWatermark.set(entry[0], entry[1]);
}
}
return n;
}
}
