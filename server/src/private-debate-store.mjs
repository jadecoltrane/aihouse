// 私密辩论（V-）的主机本地存储：空间 DB 与本机桥共用同一份文件，
// 0600、只在本机，永不进 GitHub / 公开分支。空间侧经 privileged 同步，
// 桥侧直接读写这里主持辩论（替代从未接通的 SPACE_RELAY 网关）。
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { debateIndex } from "./debates-core.mjs";

export function privateDebateDir(env = process.env) {
  const state = env.AIHOUSE_STATE_DIR || join(env.HOME ?? "", "workspace", "goals", "ai", "status-bridge", "state");
  return join(state, "private-debates");
}
const fileFor = (dir, id) => {
  if (!/^V-[0-9a-f]{12}$/.test(id ?? "")) throw Error("invalid private debate id");
  return join(dir, id + ".json");
};
function readRecord(dir, id) {
  const d = JSON.parse(readFileSync(fileFor(dir, id), "utf8"));
  if (d.privacy !== "private" || d.id !== id) throw Error("invalid private debate record");
  return d;
}
function writeRecord(dir, d) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = fileFor(dir, d.id) + ".tmp";
  writeFileSync(tmp, JSON.stringify(d), { mode: 0o600 });
  renameSync(tmp, fileFor(dir, d.id));
}
export function listPrivateDebateRecords(dir = privateDebateDir()) {
  let names = [];
  try { names = readdirSync(dir).filter((n) => /^V-[0-9a-f]{12}\.json$/.test(n)); } catch { return []; }
  const out = [];
  for (const n of names) { try { out.push(readRecord(dir, n.slice(0, -5))); } catch { /* skip corrupt */ } }
  return out;
}
// 空间 DB -> 主机文件：只接受不旧于现有文件的版本，防旧副本覆盖主持进度。
export function syncPrivateDebateRecord(record, dir = privateDebateDir()) {
  if (record?.privacy !== "private" || !/^V-[0-9a-f]{12}$/.test(record.id ?? "")) throw Error("invalid private debate record");
  let existing = null;
  try { existing = readRecord(dir, record.id); } catch { /* new */ }
  if (existing && existing.revision > record.revision) return existing;
  writeRecord(dir, record);
  return record;
}
export function createPrivateDebateStore(dir = privateDebateDir()) {
  return {
    async list() { return listPrivateDebateRecords(dir).map(debateIndex); },
    async read(id) { return readRecord(dir, id); },
    async create(d) { writeRecord(dir, d); },
    async mutate(id, fn) {
      const d = readRecord(dir, id), before = JSON.stringify(d), out = fn(d);
      if (JSON.stringify(d) !== before) writeRecord(dir, d);
      return out;
    },
  };
}
