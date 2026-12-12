#!/usr/bin/env node
// drain-queue.mjs — 中继助手：读 Bridge 的 publish outbox，打印待发布的 setmemberstatus 意图。
//   node scripts/drain-queue.mjs                    列出未确认的意图（不改 offset）
//   node scripts/drain-queue.mjs --ack <seq>         确认已发布到 seq（推进 offset，下次不再列出；
//                                                    服务端顺带把该 seq 对应的最新快照写入 lastRelayedByMember）
//   node scripts/drain-queue.mjs --coalesce [--json] [--auto-ack-noop]
//       按成员合并待发布项，滤掉与空间上次被告知状态无实质变化的项；
//       --json 输出 {"maxSeq","updates"}；--auto-ack-noop 在有效变更为 0 但
//       队列里还有噪声未确认时自动 ack 到 maxSeq、消化噪声。
// 中继（父 agent / Hook）流程：drain → 对每条调 artifact.invoke_action
// （slug=ai-xiao-tuan-dui, action=setmemberstatus, args={memberId,status,task,activity}）
// → --ack <最大 seq>。注意：task 为 "" 时表示 idle，调时仍要传 task 字段。
// activity 只在 working 时有意义：self=成员自己在跑（绿灯），delegated=
// 只有派出去的子线程在跑（蓝灯）；有就一起传，idle 时不用传。

const BASE = process.env.BRIDGE_URL || "http://127.0.0.1:18790";

async function fetchQueue() {
  const res = await fetch(`${BASE}/publish-queue`);
  if (!res.ok) throw new Error(`publish-queue HTTP ${res.status}`);
  return res.json();
}

async function postAck(seq) {
  const res = await fetch(`${BASE}/publish-queue/ack`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ seq }),
  });
  if (!res.ok) throw new Error(`ack HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--ack" && args[1]) {
    console.log(JSON.stringify(await postAck(Number(args[1]))));
    return;
  }
  if (args.includes("--coalesce")) {
    const data = await fetchQueue();
    const updates = data.updates || [];
    const maxSeq = data.maxSeq || 0;
    const relayOffset = data.relayOffset || 0;
    if (args.includes("--auto-ack-noop") && updates.length === 0 && maxSeq > relayOffset) {
      // 全是噪声：自动 ack 到 maxSeq 消化掉，下次不再列出。
      await postAck(maxSeq);
    }
    if (args.includes("--json")) {
      console.log(JSON.stringify({ maxSeq, updates }));
    } else {
      for (const u of updates) console.log(JSON.stringify(u));
      if (updates.length === 0) console.log("(no effective changes)");
    }
    return;
  }
  const data = await fetchQueue();
  for (const it of data.items || []) {
    console.log(JSON.stringify(it));
  }
  if (!data.items || data.items.length === 0) console.log("(no pending publishes)");
}

main().catch((e) => { console.error(e.message); process.exit(1); });
