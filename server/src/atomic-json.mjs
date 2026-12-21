// 原子写 JSON 唯一实现（2026-12-21 审计：此前 6 份细节各异）。
// 临时名带 pid+随机后缀防并发撞名，0600，rename 落盘。
import { renameSync, writeFileSync } from "node:fs";
export function atomicWriteJson(path, value) {
  const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, path);
}
