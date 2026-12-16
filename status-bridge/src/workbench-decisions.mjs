// workbench-decisions.mjs — 工作台拍板唤醒轮询（2026-12-16）
//
// 空间里 Jade 点了继续/改方向/先停后，拍板事件被追加到 room-journal
// 分支的 room/workbench-decisions.json（seq 递增）。桥每 60 秒读一次：
//   • 新 seq → 落本地 state/workbench-decisions.json（全量事件＋
//     processedSeq 水位），并敲门铃 state/dispatch-doorbell.json，
//     现有 villa-host-queue Hook 被唤醒后从本地 state 读卡号/决定/备注。
//   • 首次运行（本地还没有水位文件）只把水位对齐到当前最大 seq，
//     不敲门铃——桥重启/首装不重放旧拍板。
//   • 没有新事件就什么都不写，门铃不动。
// 纯机械轮询：不发租约、不改成员状态、不调模型。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function createWorkbenchDecisionPoller({ room, stateDir, log }) {
  const stateFile = join(stateDir, "workbench-decisions.json");
  const doorbellFile = join(stateDir, "dispatch-doorbell.json");

  function loadLocal() {
    try {
      const v = JSON.parse(readFileSync(stateFile, "utf8"));
      if (v && Number.isInteger(v.processedSeq) && Array.isArray(v.events)) return v;
    } catch { /* missing or half-written: treat as first run */ }
    return null;
  }

  async function tick() {
    let remote;
    try {
      remote = await room.readWorkbenchDecisions();
    } catch (e) {
      log?.warn?.("[workbench-decisions] read failed:", e.message);
      return;
    }
    const events = Array.isArray(remote?.events) ? remote.events : [];
    const maxSeq = events.reduce((m, e) => Math.max(m, e?.seq ?? 0), 0);
    const local = loadLocal();
    if (!local) {
      // First run: align the watermark silently, never ring for history.
      writeFileSync(stateFile, JSON.stringify({ processedSeq: maxSeq, events }, null, 2) + "\n");
      if (maxSeq > 0) log?.info?.(`[workbench-decisions] baseline aligned at seq ${maxSeq} (no doorbell for old events)`);
      return;
    }
    const fresh = events.filter((e) => (e?.seq ?? 0) > local.processedSeq);
    if (!fresh.length) return;
    const merged = [...local.events];
    for (const e of fresh) if (!merged.some((x) => x.seq === e.seq)) merged.push(e);
    merged.sort((a, b) => a.seq - b.seq);
    writeFileSync(stateFile, JSON.stringify({ processedSeq: maxSeq, events: merged }, null, 2) + "\n");
    // Ring only after the local copy is durable, so the woken agent can
    // actually read the decision from state/workbench-decisions.json.
    writeFileSync(doorbellFile, JSON.stringify({ at: Date.now() }));
    log?.info?.(`[workbench-decisions] ${fresh.length} new decision(s), seq up to ${maxSeq}; doorbell rung`);
  }

  return { tick };
}
