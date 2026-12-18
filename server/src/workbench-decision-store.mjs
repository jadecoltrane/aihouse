// Private local workbench decision store shared by space privileged handlers
// and the local status-bridge poller.
//
// Decisions and Jade's notes live ONLY in:
//   1. Space app.db (workbench_cards primary record)
//   2. Host-local private stateDir/workbench-decision-outbox.json (mode 0600)
//
// Never written to GitHub or the public room-journal branch.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const VALID_DECISIONS = new Set(["continue", "redirect", "pause", "harvest-keep"]);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

function boundedText(value, max, field) {
  if (typeof value !== "string" || !value.trim() || Array.from(value.trim()).length > max) {
    fail(`${field} exceeds limit or is empty`);
  }
  return value.trim();
}

export function resolveWorkbenchStateDir(env = process.env) {
  return env.AIHOUSE_STATE_DIR || join(env.HOME ?? "", "workspace", "goals", "ai", "status-bridge", "state");
}

function outboxPath(stateDir) {
  return join(stateDir, "workbench-decision-outbox.json");
}

function consumerStatePath(stateDir) {
  return join(stateDir, "workbench-decisions.json");
}

function readJsonOrNull(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function atomicWriteJson(path, value) {
  const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, path);
}

export function decisionEventKey(ev) {
  return `${ev?.cardId ?? ""}|${ev?.decision ?? ""}|${ev?.decidedAt ?? ""}`;
}

export function readPrivateWorkbenchDecisions(stateDir = resolveWorkbenchStateDir()) {
  const parsed = readJsonOrNull(outboxPath(stateDir));
  const events = Array.isArray(parsed?.events) ? parsed.events : [];
  return { events };
}

export function appendPrivateWorkbenchDecision(stateDir, ev) {
  const dir = stateDir || resolveWorkbenchStateDir();
  const cardId = boundedText(ev?.cardId, 80, "cardId");
  if (!VALID_DECISIONS.has(ev?.decision)) fail("invalid workbench decision");
  if (ev.decision !== "pause" && ev.seen !== true) fail("workbench card not seen");
  const note = ev.note == null || (typeof ev.note === "string" && !ev.note.trim())
    ? null
    : boundedText(ev.note, typeof ev.note === "string" && ev.note.startsWith("逐条确认：") ? 32000 : 1000, "note");
  const decidedAt = boundedText(ev?.decidedAt, 40, "decidedAt");

  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = outboxPath(dir);
  const existing = readJsonOrNull(file);
  const events = Array.isArray(existing?.events) ? [...existing.events] : [];

  const key = decisionEventKey({ cardId, decision: ev.decision, decidedAt });
  const dup = events.find((e) => decisionEventKey(e) === key);
  if (dup) return { seq: dup.seq, duplicate: true };

  // Seed monotonic seq above both this outbox and any previously consumed
  // legacy consumer watermark so migrating off room-journal never skips events.
  let maxSeq = events.reduce((m, e) => Math.max(m, Number.isSafeInteger(e?.seq) ? e.seq : 0), 0);
  const consumer = readJsonOrNull(consumerStatePath(dir));
  if (consumer) {
    if (Number.isSafeInteger(consumer.processedSeq)) maxSeq = Math.max(maxSeq, consumer.processedSeq);
    if (Array.isArray(consumer.events)) {
      for (const e of consumer.events) {
        if (Number.isSafeInteger(e?.seq)) maxSeq = Math.max(maxSeq, e.seq);
      }
    }
  }

  const seq = maxSeq + 1;
  const record = { seq, cardId, decision: ev.decision, note, decidedAt, seen: ev.seen === true };
  events.push(record);
  // Never evict an unsynced decision, even after a long offline period.
  const through = Number.isSafeInteger(consumer?.processedSeq) ? consumer.processedSeq : 0;
  const trimmed = events.filter((e, i) => i >= events.length - 500 || e.seq > through);
  atomicWriteJson(file, { version: 1, storage: "private-local", events: trimmed });
  return { seq };
}
