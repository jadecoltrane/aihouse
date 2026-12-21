export type ChatMember = "chii" | "gemini" | "grok" | "gpt";
export type ChatChannel = "group" | ChatMember;
export type ChatMedia =
  | { kind: "image"; prompt: string }
  | { kind: "image"; key: string }
  | { kind: "voice" }
  | { kind: "voice"; key: string; duration: number }
  | { kind: "file"; name: string; text: string };
export type ChatReply = { memberId: ChatMember; content: string; media?: ChatMedia };
export type ChatHistoryTurn = { message: string; replies: ChatReply[] };
export const CHAT_PERSONAS: Readonly<Record<ChatMember, { name: string; voice: string }>>;
export const CHAT_MEMBER_IDS: readonly ChatMember[];
export const CHAT_CHANNELS: readonly ChatChannel[];
export function membersFor(channel: ChatChannel): readonly ChatMember[];
export function conversationPrompt(channel: ChatChannel, autonomous?: boolean): string;
export function validateReplies(raw: unknown, channel: ChatChannel, options?: { stored?: boolean; autonomous?: boolean }): ChatReply[];
export function parseDailyChatResponse(text: string, channel: ChatChannel): ChatReply[];
export function chatWindow(now: number): { day: string; groupSlot: number; direct: ChatMember } | null;
export type ChatSelection = { count: number; preference: ChatMember[]; mentions?: ChatMember[] };
export function pickChatSpeakers(channel: ChatChannel, autonomous?: boolean, random?: () => number, mentions?: ChatMember[]): ChatSelection;
export function mentionedMembers(messages: string[]): ChatMember[];
export function voiceRequest(messages: string[]): "yes" | "no" | null;
export function naturalConversationPrompt(channel: ChatChannel, autonomous: boolean, selection: ChatSelection): string;
export function validateChatReplies(raw: unknown, channel: ChatChannel, options?: { speakerCount?: number; stored?: boolean }): ChatReply[];
export function planReplyTimes(replies: ChatReply[], channel: ChatChannel, now: number, random?: () => number, options?: { urgent?: boolean }): number[];
export function urgentMessage(text: string): boolean;
export function readDelayMs(random?: () => number, options?: { urgent?: boolean; night?: boolean }): number;
export function typingMsFor(reply: ChatReply): number;
export function stripFaceEmoji(text: string): string;
export const IDENTITY_LOCK: string;
export function fixChatIdentity(memberId: ChatMember, content: string): string;
export function voiceWorthy(content: string): boolean;
