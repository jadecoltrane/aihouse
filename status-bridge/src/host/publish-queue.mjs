// pipeline-host 拆分（2026-12-21）：publish-queue 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { ringDoorbell } from "./appeals.mjs";
import { atomicJson, command, plain, repoRoot, runId, safeId } from "./io.mjs";
import { determineRunMode } from "./tiering.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 日常直通真实发布队列与回执（空间发布只能由小叽经 artifact 流程触发）：
 * - 本地代码只写耐久发布请求到 workbench-publish-queue/ 并敲门铃唤醒小叽；
 * - 绝不假装已发布：状态保持 queued，直到小叽真实发布并写 workbench-publish-receipts/ 回执。
 */
export function safePublishId(id) {
  if (typeof id !== "string" || !/^PUB-[a-zA-Z0-9-]{1,76}$/.test(id)) throw Error("invalid publish ID");
  return id;
}

function publishQueueDir(stateDir) {
  return join(stateDir, "workbench-publish-queue");
}

function publishReceiptsDir(stateDir) {
  return join(stateDir, "workbench-publish-receipts");
}

export function enqueuePublishRequest({
  stateDir,
  publishId,
  cardId = "W-direct",
  seq = 0,
  project = "粉色别墅",
  slug = "ai-xiao-tuan-dui",
  commitSha,
  baseSha = null,
  changedFiles = [],
  builder = "pipeline",
  title = "",
  summary = "",
  spec = "",
  runMode = "daily-direct",
  reviewTier = "L0",
  visual = false,
}) {
  if (!stateDir) throw Error("missing stateDir");
  if (typeof commitSha !== "string" || !commitSha.trim()) throw Error("missing commitSha for publish request");
  const files = Array.isArray(changedFiles) ? changedFiles.filter((f) => typeof f === "string" && f.trim()).slice(0, 60) : [];
  // 二次防绕过核验：即使直接调用入队命令，也禁止敏感项/超 3 文件/非 L0 走日常直通发布。
  const modeGate = determineRunMode({
    runMode,
    plannedFiles: files,
    changedFiles: files,
    spec: typeof spec === "string" ? spec : "",
    visual: visual === true,
  });
  if (runMode !== "daily-direct" || reviewTier !== "L0" || !modeGate.directPublishAllowed) {
    throw Error(`拒绝进入日常直通发布队列：${modeGate.reasons.join("；") || "不符合 L0 非敏感日常直通条件"}`);
  }
  const id = safePublishId(publishId || ("PUB-" + runId(safeId(cardId), seq)));
  const existingReceipt = join(publishReceiptsDir(stateDir), id + ".json");
  if (existsSync(existingReceipt)) {
    return JSON.parse(readFileSync(existingReceipt, "utf8"));
  }
  const qDir = publishQueueDir(stateDir);
  mkdirSync(qDir, { recursive: true, mode: 0o700 });
  const record = {
    id,
    cardId,
    seq,
    project: String(project || "粉色别墅").slice(0, 48),
    slug: String(slug || "ai-xiao-tuan-dui").slice(0, 64),
    commitSha: commitSha.trim().slice(0, 64),
    baseSha: typeof baseSha === "string" && baseSha.trim() ? baseSha.trim().slice(0, 64) : null,
    changedFiles: files,
    builder: String(builder || "pipeline").slice(0, 40),
    title: plain(title, "日常直通小改待发布", 120),
    summary: plain(summary, "已通过自动检查并推送，等待小叽触发空间发布。", 500),
    runMode: "daily-direct",
    reviewTier: "L0",
    status: "queued",
    requiresStationmasterPublish: true,
    requestedAt: new Date().toISOString(),
  };
  atomicJson(join(qDir, id + ".json"), record);
  ringDoorbell(stateDir, {
    kind: "daily-direct-publish",
    publishId: id,
    cardId,
    slug: record.slug,
    commitSha: record.commitSha,
  });
  return record;
}

export function listPublishRequests(stateDir) {
  const dir = publishQueueDir(stateDir);
  if (!stateDir || !existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => /^PUB-[a-zA-Z0-9-]{1,76}\.json$/.test(n)).sort()) {
    try {
      const parsed = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (parsed && parsed.id + ".json" === name) out.push(parsed);
    } catch { /* ignore half-written */ }
  }
  return out.sort((a, b) => String(a.requestedAt ?? "").localeCompare(String(b.requestedAt ?? "")));
}

export function listPublishReceipts(stateDir) {
  const dir = publishReceiptsDir(stateDir);
  if (!stateDir || !existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => /^PUB-[a-zA-Z0-9-]{1,76}\.json$/.test(n)).sort()) {
    try {
      const parsed = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (parsed && parsed.id + ".json" === name) out.push(parsed);
    } catch { /* ignore */ }
  }
  return out.sort((a, b) => String(b.ackedAt ?? "").localeCompare(String(a.ackedAt ?? ""))).slice(0, 50);
}

export function getPublishStatus(stateDir, publishId) {
  if (!stateDir) return { state: "missing", request: null, receipt: null };
  const id = safePublishId(publishId);
  const receiptFile = join(publishReceiptsDir(stateDir), id + ".json");
  if (existsSync(receiptFile)) {
    const receipt = JSON.parse(readFileSync(receiptFile, "utf8"));
    return { state: receipt.status === "published" ? "published" : "failed", request: null, receipt };
  }
  const queueFile = join(publishQueueDir(stateDir), id + ".json");
  if (existsSync(queueFile)) {
    const request = JSON.parse(readFileSync(queueFile, "utf8"));
    return { state: "queued", request, receipt: null };
  }
  return { state: "missing", request: null, receipt: null };
}

export function ackPublishRequest({
  stateDir,
  publishId,
  publisher = "chii",
  status = "published",
  artifactVersion = null,
  note = "",
}) {
  if (!stateDir) throw Error("missing stateDir");
  const id = safePublishId(publishId);
  const normPub = typeof publisher === "string" ? publisher.trim().toLowerCase() : "";
  if (normPub !== "chii" && normPub !== "jade") {
    throw Error("空间发布回执只能由小叽（chii）或 Jade 确认，其他成员不得假装已发布");
  }
  if (status !== "published" && status !== "failed") {
    throw Error("发布回执状态只能是 published 或 failed");
  }
  const rDir = publishReceiptsDir(stateDir);
  mkdirSync(rDir, { recursive: true, mode: 0o700 });
  const receiptFile = join(rDir, id + ".json");
  const queueFile = join(publishQueueDir(stateDir), id + ".json");
  let base;
  if (existsSync(queueFile)) {
    base = JSON.parse(readFileSync(queueFile, "utf8"));
  } else if (existsSync(receiptFile)) {
    base = JSON.parse(readFileSync(receiptFile, "utf8"));
  } else {
    throw Error(`找不到待发布请求 ${id}`);
  }
  const receipt = {
    ...base,
    status,
    publisher: normPub,
    artifactVersion: typeof artifactVersion === "string" && artifactVersion.trim() ? artifactVersion.trim().slice(0, 64) : null,
    note: typeof note === "string" ? note.trim().slice(0, 500) : "",
    ackedAt: new Date().toISOString(),
  };
  atomicJson(receiptFile, receipt);
  if (existsSync(queueFile)) unlinkSync(queueFile);
  return receipt;
}

export function buildDefaultPublishCmd({
  stateDir,
  publishId,
  cardId,
  seq = 0,
  project = "粉色别墅",
  slug = "ai-xiao-tuan-dui",
  commitSha,
  baseSha = null,
  changedFiles = [],
  builder = "pipeline",
  title = "",
  summary = "",
  spec = "",
}) {
  const scriptPath = fileURLToPath(new URL("../scripts/pipeline.mjs", import.meta.url));
  const argv = [
    process.execPath,
    scriptPath,
    "publish-enqueue",
    safePublishId(publishId),
    `--state-dir=${stateDir}`,
    `--card=${cardId}`,
    `--seq=${seq}`,
    `--project=${project}`,
    `--slug=${slug}`,
    `--sha=${commitSha}`,
    `--builder=${builder}`,
    `--files=${(changedFiles ?? []).join(",")}`,
  ];
  if (baseSha) argv.push(`--base=${baseSha}`);
  if (title) argv.push(`--title=${String(title).slice(0, 120)}`);
  if (summary) argv.push(`--summary=${String(summary).slice(0, 300)}`);
  if (spec) argv.push(`--spec=${String(spec).slice(0, 300)}`);
  return argv;
}

/**
 * 逐条暂缓自动拆分支（不整筐打回，不硬回滚）：
 * - 对每条暂缓条目创建独立 git 分支（git branch <name> <baseSha>，绝不动工作区也不改 HEAD），
 *   同时写入耐久待办状态 stateDir/workbench-deferred-branches.json；
 * - 放行条目继续推进。
 */

/**
 * 逐条暂缓自动拆分支（不整筐打回，不硬回滚）：
 * - 对每条暂缓条目创建独立 git 分支（git branch <name> <baseSha>，绝不动工作区也不改 HEAD），
 *   同时写入耐久待办状态 stateDir/workbench-deferred-branches.json；
 * - 放行条目继续推进。
 */
function deferredBranchesPath(stateDir) {
  return join(stateDir, "workbench-deferred-branches.json");
}

export function listDeferredBranches(stateDir) {
  if (!stateDir) return [];
  const p = deferredBranchesPath(stateDir);
  if (!existsSync(p)) return [];
  try {
    const parsed = JSON.parse(readFileSync(p, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function resolveDeferredBranch({ stateDir, itemId, ruler = "chii", status = "done", reason = "" }) {
  const norm = typeof ruler === "string" ? ruler.trim().toLowerCase() : "";
  if (norm !== "chii" && norm !== "jade") throw Error("待办分支只能由小叽（chii）或 Jade 结项");
  if (status !== "done" && status !== "dropped") throw Error("状态只能是 done 或 dropped");
  const list = listDeferredBranches(stateDir);
  const idx = list.findIndex((x) => x.id === itemId);
  if (idx < 0) throw Error(`找不到暂缓待办 ${itemId}`);
  list[idx] = {
    ...list[idx],
    status,
    resolution: {
      ruler: norm,
      status,
      reason: typeof reason === "string" ? reason.trim().slice(0, 500) : "",
      resolvedAt: new Date().toISOString(),
    },
  };
  atomicJson(deferredBranchesPath(stateDir), list);
  return list[idx];
}

function makeDeferredBranchName(cardId, seq, itemIndex, itemText) {
  const cardSlug = String(cardId || "card").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 18) || "card";
  const hash6 = createHash("sha256").update(`${cardId}:${seq}:${itemIndex}:${itemText}`).digest("hex").slice(0, 6);
  return `hold/${cardSlug}-s${seq}-i${itemIndex}-${hash6}`;
}

export async function splitItemizedDecision({
  stateDir,
  cwd = repoRoot,
  cardId,
  seq = 0,
  project = "粉色别墅",
  commitSha = null,
  parsedDecision,
  run = command,
}) {
  if (!stateDir) throw Error("missing stateDir");
  if (!parsedDecision || parsedDecision.kind !== "itemized") {
    throw Error("splitItemizedDecision requires a parsed itemized decision");
  }
  const splitId = "SP-" + runId(safeId(cardId), seq);
  const existing = listDeferredBranches(stateDir);
  const prev = existing.filter((x) => x.splitId === splitId);
  if (prev.length > 0 || parsedDecision.heldItems.length === 0) {
    return {
      splitId,
      alreadySplit: prev.length > 0,
      approvedItems: parsedDecision.approvedItems,
      heldItems: parsedDecision.heldItems,
      created: prev,
      baseSha: prev[0]?.baseSha ?? commitSha ?? null,
    };
  }
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });

  // 只读解析基准提交，绝不切换分支、绝不修改工作区、绝不硬回滚。
  let resolvedSha = typeof commitSha === "string" && commitSha.trim() ? commitSha.trim() : null;
  let gitReady = false;
  if (cwd && existsSync(cwd)) {
    if (resolvedSha) {
      const checkCommit = await run(["git", "rev-parse", "--verify", "--quiet", `${resolvedSha}^{commit}`], { cwd });
      if (checkCommit.passed && checkCommit.log.trim()) {
        resolvedSha = checkCommit.log.trim();
        gitReady = true;
      }
    }
    if (!gitReady) {
      const head = await run(["git", "rev-parse", "--verify", "--quiet", "HEAD"], { cwd });
      if (head.passed && head.log.trim()) {
        resolvedSha = head.log.trim();
        gitReady = true;
      }
    }
  }

  const created = [];
  for (let i = 0; i < parsedDecision.heldItems.length; i++) {
    const held = parsedDecision.heldItems[i];
    const itemIndex = i + 1;
    const branchName = makeDeferredBranchName(cardId, seq, itemIndex, held.item);
    let branchCreated = false;
    if (gitReady && resolvedSha) {
      const verifyRef = await run(["git", "rev-parse", "--verify", "--quiet", `refs/heads/${branchName}`], { cwd });
      if (verifyRef.passed) {
        branchCreated = true;
      } else {
        // 安全创建独立分支：git branch 不改变 HEAD、不动工作区、不强覆。
        const mk = await run(["git", "branch", branchName, resolvedSha], { cwd });
        branchCreated = mk.passed === true;
      }
    }
    const entry = {
      id: "HB-" + createHash("sha256").update(`${splitId}:${itemIndex}:${held.item}`).digest("hex").slice(0, 12),
      splitId,
      cardId,
      seq,
      project: String(project || "粉色别墅").slice(0, 48),
      itemIndex,
      item: held.item,
      note: held.note || "",
      branch: branchCreated ? branchName : null,
      plannedBranch: branchName,
      branchCreated,
      baseSha: resolvedSha,
      status: "deferred",
      createdAt: new Date().toISOString(),
      resolution: null,
    };
    created.push(entry);
    existing.push(entry);
  }
  atomicJson(deferredBranchesPath(stateDir), existing);
  return {
    splitId,
    alreadySplit: false,
    approvedItems: parsedDecision.approvedItems,
    heldItems: parsedDecision.heldItems,
    created,
    baseSha: resolvedSha,
  };
}

/** 锁死步骤地图 + 里程碑门禁 */
