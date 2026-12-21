// 派活协议的纯判定：action 代码与主机文件层共用，不碰主机模块。
// 文件读写在 dispatch-files.mjs（只有 privileged 与状态桥能引）。

export const isDispatchId = id => typeof id === "string" && /^T-[a-zA-Z0-9-]{1,64}$/.test(id);
export const isV2Dispatch = id => isDispatchId(id) && id.startsWith("T-v2-");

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
