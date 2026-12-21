export function isDispatchId(id: unknown): id is string;
export function isV2Dispatch(id: unknown): boolean;
export function dispatchReceiptState(current: string, receipt: string): "running" | "cancelled" | "done" | "failed" | null;
