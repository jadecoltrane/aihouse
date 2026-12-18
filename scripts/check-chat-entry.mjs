import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DISPLAY_SEATS } from "../client/src/teamSeats.ts";
import { CHAT_MEMBER_IDS, membersFor } from "../server/src/daily-chat-core.mjs";
import { isMemberChatId, memberChatSheet, defaultSheetHeight } from "../client/src/villaInteraction.ts";

test("each of the four avatar seats opens only its own conversation; group is a separate choice", () => {
  assert.deepEqual(DISPLAY_SEATS.map(seat => seat.id), [...CHAT_MEMBER_IDS]);
  for (const { id } of DISPLAY_SEATS) {
    assert.ok(isMemberChatId(id));
    assert.deepEqual(memberChatSheet(id), { kind: "chat", channel: id, memberId: id });
    assert.deepEqual(membersFor(memberChatSheet(id).channel), [id]);
    assert.deepEqual(memberChatSheet(id, true), { kind: "chat", channel: "group", memberId: id });
    assert.deepEqual(memberChatSheet(id, false, { id: 7, text: "带着这步去聊" }), { kind: "chat", channel: id, memberId: id, draft: { id: 7, text: "带着这步去聊" } });
  }
  for (const id of ["gpt-chat", "gpt-astra", "codex", "group", "unknown"]) assert.equal(isMemberChatId(id), false);
  assert.equal(defaultSheetHeight("chat"), 70);
  assert.equal(defaultSheetHeight("chat", true), 78);
  assert.equal(defaultSheetHeight("drawer"), 70);
});

test("avatars open personal chat directly; group has a phone entrance; workbench owns neither (source wiring)", () => {
  const source = name => readFileSync(new URL("../client/src/" + name, import.meta.url), "utf8");
  const app = source("App.tsx");
  const phone = source("VillaPhone.tsx");
  assert.match(app, /<TeamBar hidden=\{pure \|\| !!page\}/);
  assert.match(app, /if \(isMemberChatId\(id\)\) setPage\(\{kind:"focus", member:id\}\)/);
  assert.match(app, /<ResidentVisit key=\{member\}/);
  assert.match(phone, /<TeamBar hidden=\{false\} onOpenCard=\{onMember\}/);
  assert.match(phone, /<DailyChat channel=\{member\} compact=\{!expanded\}/);
  assert.match(phone, /aria-label="返回原项目"/);
  assert.match(phone, /<DailyChat key=\{channel\} channel=\{channel\}/);
  assert.match(phone, /channelButton\("group","普通群聊"\)/);
  assert.match(phone, /channelButton\("agenda","会议群"\)/);
  assert.match(phone, /chat\("agenda",m.id\)/);
  assert.match(phone, /disabled title="暂未开放">朋友圈/);
  assert.doesNotMatch(source("Workbench.tsx"),/AgendaPanel|pendingMeetings|meetingCount/);
  const workbenchTab = phone.slice(phone.indexOf('visited.has("工作台")'), phone.indexOf('visited.has("聊天室")'));
  assert.doesNotMatch(workbenchTab, /DailyChat/);
  assert.doesNotMatch(workbenchTab, /<JournalView|<AgendaPanel/);
  assert.match(workbenchTab, /<WorkbenchPanel /);
  const chat = source("DailyChat.tsx");
  assert.match(chat, /<Conversation key=\{channel \+ ":" \+ query.data.generation \+ ":" \+ \(seedDraft\?\.id \?\? 0\)\} channel=\{channel\} generation=\{query.data.generation\} seedDraft=\{query.data.generation === seedGeneration.current \? seedDraft : undefined\}/);
  assert.match(chat, /useState\(seedDraft\?\.text \?\? ""\)/);
  assert.match(chat, /daily-chat-help-btn/);
  assert.match(chat, /showHelp && <div className="daily-chat-options">\s*<p className="daily-chat-source">/);
  assert.match(chat, /daily-chat-clear"[^>]*onClick=.*setConfirmClear\(true\)/);
  assert.match(chat, /confirmClear && <div className="daily-chat-confirm-backdrop".*role="alertdialog"/);
  assert.match(chat, /void clear\(\).*确认清空/);
  assert.doesNotMatch(chat.slice(chat.indexOf("daily-chat-compose")), /清空重开/);
  assert.doesNotMatch(chat, /setChannel|useState<Channel>/);
  assert.match(chat, /queryKey = \["dailyChat", channel\]/);
  assert.match(chat, /api\.listDailyChat\(\{ channel \}\)/);
  assert.match(chat, /api\.sendDailyChat\(\{ channel, generation, requestId: draft.requestId, message: draft.message, attachment:draft.attachment \}\)/);
  assert.equal((chat.match(/api\.sendDailyChat\(/g) ?? []).length, 1);
  assert.match(chat, /t\.replies\.forEach/);
  const bubbles = source("VillaChat.tsx");
  assert.match(bubbles, /villa-chat-row-own/);
  assert.match(bubbles, /villa-chat-member-"\+member/);
  assert.match(bubbles, /own&&<span className="villa-chat-initial villa-chat-initial-jade">J<\/span>/);
});
