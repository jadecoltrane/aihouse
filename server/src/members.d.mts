export type Member = { id: string; label: string; family: string; chatSeat: string; note: string };
export const MEMBERS: readonly Member[];
export const MEMBER_IDS: readonly string[];
export const CHAT_SEATS: readonly string[];
export const MEMBER_ALIASES: Readonly<Record<string, string>>;
export function canonicalMember(id: string): string;
export function memberFamily(id: string): string;
export function memberLabel(id: string): string;
export function chatSeatOf(id: string): string | null;
