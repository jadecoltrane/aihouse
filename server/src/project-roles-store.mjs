// 主机本地的项目角色表副本：空间保存角色时写入，状态桥登记施工单时读取。
// 只写主机私有状态目录（0600），不进 Git。
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { atomicWriteJson } from "./atomic-json.mjs";
import { join } from "node:path";
import { checkProjectRoles, normalizeProjectRoles } from "./project-roles.mjs";

const FILE = "workbench-project-roles.json";

function readAll(stateDir, { forWrite = false } = {}) {
  const path = join(stateDir, FILE);
  if (!existsSync(path)) return {};
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed.projects === "object" && parsed.projects ? parsed.projects : {};
  } catch {
    // 文件损坏时写入会覆盖其他项目的分工（审计 P2）：宁可
    // 报错保现场，也不按空表覆盖。读取仍降级默认角色。
    if (forWrite) throw Error("主机角色表文件损坏，已停下保现场，请小叽检查。");
    return {};
  }
}

export function writeProjectRoles(stateDir, project, roles, updatedAt = new Date().toISOString()) {
  if (typeof project !== "string" || !project.trim()) throw Error("project required");
  const normalized = normalizeProjectRoles(roles);
  const problems = checkProjectRoles(normalized);
  if (problems.length) throw Error(problems[0]);
  mkdirSync(stateDir, { recursive: true });
  const projects = readAll(stateDir, { forWrite: true });
  projects[project.trim()] = { roles: normalized, updatedAt };
  atomicWriteJson(join(stateDir, FILE), { projects });
  return { roles: normalized };
}

/** 没有保存过角色的项目返回默认角色，source 标为 default。 */
export function readProjectRoles(stateDir, project) {
  const entry = typeof project === "string" ? readAll(stateDir)[project.trim()] : undefined;
  return entry ? { roles: normalizeProjectRoles(entry.roles), source: "saved", updatedAt: entry.updatedAt ?? null }
    : { roles: normalizeProjectRoles({}), source: "default", updatedAt: null };
}
