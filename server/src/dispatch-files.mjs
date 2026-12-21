import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDispatchId, isV2Dispatch } from "./dispatch-state.mjs";

export { dispatchReceiptState, isDispatchId, isV2Dispatch } from "./dispatch-state.mjs";
export const deliveryQueue = "dispatch-queue-v2";
export const stopQueue = "dispatch-stops";
export const resultQueue = "dispatch-results";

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
