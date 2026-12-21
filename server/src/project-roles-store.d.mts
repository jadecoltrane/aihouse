import type { ProjectRoles } from "./project-roles.mjs";
export function writeProjectRoles(stateDir: string, project: string, roles: unknown, updatedAt?: string): { roles: ProjectRoles };
export function readProjectRoles(stateDir: string, project: string): { roles: ProjectRoles; source: "saved" | "default"; updatedAt: string | null };
