// 主机本地的项目角色表副本：空间保存角色时写入，状态桥登记施工单时读取。
// 只写主机私有状态目录（0600），不进 Git。
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkProjectRoles, normalizeProjectRoles } from "./project-roles.mjs";

const FILE = "workbench-project-roles.json";

function readAll(stateDir) {
  const path = join(stateDir, FILE);
  if (!existsSync(path)) return {};
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed.projects === "object" && parsed.projects ? parsed.projects : {};
  } catch {
    return {};
  }
}

export function writeProjectRoles(stateDir, project, roles, updatedAt = new Date().toISOString()) {
  if (typeof project !== "string" || !project.trim()) throw Error("project required");
  const normalized = normalizeProjectRoles(roles);
  const problems = checkProjectRoles(normalized);
  if (problems.length) throw Error(problems[0]);
  mkdirSync(stateDir, { recursive: true });
  const projects = readAll(stateDir);
  projects[project.trim()] = { roles: normalized, updatedAt };
  const path = join(stateDir, FILE);
  const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, JSON.stringify({ projects }, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, path);
  return { roles: normalized };
}

/** 没有保存过角色的项目返回默认角色，source 标为 default。 */
export function readProjectRoles(stateDir, project) {
  const entry = typeof project === "string" ? readAll(stateDir)[project.trim()] : undefined;
  return entry ? { roles: normalizeProjectRoles(entry.roles), source: "saved", updatedAt: entry.updatedAt ?? null }
    : { roles: normalizeProjectRoles({}), source: "default", updatedAt: null };
}
