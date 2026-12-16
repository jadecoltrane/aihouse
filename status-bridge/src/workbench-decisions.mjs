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
// 2026-12-16 第 2 步：新拍板落盘敲门铃后经 routeDecision 自动分发——
// continue 且该卡有 pipeline 上下文（state/workbench-cards-meta.json）
// 就拉起 pipeline-runner 下一阶段；redirect 只落盘待体感翻译（第 3 步）；
// pause 只记录。没有上下文的卡保持原行为（只敲门铃唤醒小叽）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function createDecisionRouter({ stateDir, launchPipeline, log }) {
  const metaFile = join(stateDir, "workbench-cards-meta.json");
  const redirectFile = join(stateDir, "workbench-redirects.json");
  function loadMeta() {
    try {
      const v = JSON.parse(readFileSync(metaFile, "utf8"));
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch { /* no pipeline context yet */ }
    return {};
  }
  async function routeDecision(event) {
    const { cardId, decision, note } = event ?? {};
    if (decision === "pause") return { action: "recorded", cardId };
    if (decision === "redirect") {
      let rows = [];
      try { rows = JSON.parse(readFileSync(redirectFile, "utf8")); } catch { rows = []; }
      if (!Array.isArray(rows)) rows = [];
      rows.push({ cardId, note: note ?? null, at: Date.now(), seq: event.seq ?? null });
      writeFileSync(redirectFile, JSON.stringify(rows, null, 2) + "\n");
      return { action: "redirect-queued", cardId };
    }
    if (decision === "continue") {
      const context = loadMeta()[cardId];
      if (!context) return { action: "doorbell-only", cardId };
      if (typeof launchPipeline !== "function") return { action: "doorbell-only", cardId };
      // 服务端已保证 continue 前 seen=1；门禁在 pipeline-runner 内再查一次。
      await launchPipeline({ card: { id: cardId, seen: true, decision: "continue" }, context, event });
      log?.info?.(`[workbench-decisions] pipeline launched for card ${cardId}`);
      return { action: "pipeline-launched", cardId };
    }
    return { action: "ignored", cardId };
  }
  return { routeDecision };
}

export function createWorkbenchDecisionPoller({ room, stateDir, log, onDecision }) {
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
    if (typeof onDecision === "function") {
      for (const e of fresh) {
        try { await onDecision(e); }
        catch (err) { log?.warn?.("[workbench-decisions] route failed:", err.message); }
      }
    }
  }

  return { tick };
}
