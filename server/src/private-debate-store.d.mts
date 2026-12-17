import type { DebateRecord, DebateStore } from "./debates-core.mjs";
export function privateDebateDir(env?: Record<string,string|undefined>): string;
export function listPrivateDebateRecords(dir?: string): DebateRecord[];
export function syncPrivateDebateRecord(record: DebateRecord, dir?: string): DebateRecord;
export function createPrivateDebateStore(dir?: string): DebateStore;
