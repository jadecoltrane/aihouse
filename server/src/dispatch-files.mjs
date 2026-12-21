import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const deliveryQueue = "dispatch-queue-v2";
export const stopQueue = "dispatch-stops";
export const resultQueue = "dispatch-results";
export const isDispatchId = id => typeof id === "string" && /^T-[a-zA-Z0-9-]{1,64}$/.test(id);
export const isV2Dispatch = id => isDispatchId(id) && id.startsWith("T-v2-");

export function readDispatchFile(file) {
  try { return JSON.parse(readFileSync(file, "utf8")); }
  catch (error) { if (error?.code === "ENOENT") return null; throw error; }
}

// Publish complete records atomically. An exclusive publish also serves as
// a cross-worker claim, not a check-then-write exception-prone lock.
export function publishDispatchFile(file, data, exclusive = false) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, JSON.stringify(data), { flag: "wx", mode: 0o600 });
    if (exclusive) {
      try { linkSync(temp, file); }
      catch (error) { if (error?.code === "EEXIST") return false; throw error; }
    } else renameSync(temp, file);
    return true;
  } finally { rmSync(temp, { force: true }); }
}

export function submitDispatchFile(dir, task) {
  if (!isDispatchId(task.id)) throw Error("invalid task id");
  // Old bridge builds do not watch this directory. They cannot execute a
  // new-protocol task without understanding its cancellation contract.
  const queue = isV2Dispatch(task.id) ? deliveryQueue : "dispatch-queue";
  if (readDispatchFile(join(dir, stopQueue, task.id + ".json")) ||
      readDispatchFile(join(dir, resultQueue, task.id + ".json"))) return;
  publishDispatchFile(join(dir, queue, task.id + ".json"), { ...task, at: Date.now() }, true);
}

export function stopDispatchFile(dir, id) {
  if (!isDispatchId(id)) throw Error("invalid task id");
  publishDispatchFile(join(dir, stopQueue, id + ".json"), { id, at: Date.now() }, true);
}

// The bridge only writes a terminal receipt after it knows the process is
// gone (or proved it never claimed the task). DB and host terminal races
// are resolved by the single durable receipt, not by an older running tick.
export function dispatchReceiptState(current, receipt) {
  if (["done", "failed", "timeout", "cancelled"].includes(current)) return null;
  if (receipt === "running") return ["ready", "starting"].includes(current) ? "running" : null;
  if (receipt === "cancelled") return ["ready", "starting", "running", "stopping"].includes(current) ? "cancelled" : null;
  if (["done", "failed"].includes(receipt) && ["ready", "starting", "running", "stopping"].includes(current)) return receipt;
  return null;
}
