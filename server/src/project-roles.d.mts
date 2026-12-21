export type RoleMemberId = "chii" | "gpt-chat" | "gpt-astra" | "gemini" | "grok";
export type ProjectRoleId = "builder" | "architect" | "artist" | "reviewer" | "translator";
export type ProjectRoles = Record<ProjectRoleId, RoleMemberId>;

export const ROLE_MEMBERS: ReadonlyArray<{ id: RoleMemberId; label: string; family: string; note: string }>;
export const PROJECT_ROLES: ReadonlyArray<{ id: ProjectRoleId; label: string; note: string }>;
export const DEFAULT_PROJECT_ROLES: Readonly<ProjectRoles>;
export function memberFamily(id: string): string;
export function memberLabel(id: string): string;
export function normalizeProjectRoles(raw: unknown): ProjectRoles;
export function checkProjectRoles(roles: Partial<Record<ProjectRoleId, string>> | null | undefined): string[];
export function runMembersFromRoles(roles: unknown, opts?: { hard?: boolean }): { builder: RoleMemberId; reviewer: RoleMemberId; translator: RoleMemberId };
