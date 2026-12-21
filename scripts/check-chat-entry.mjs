import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DISPLAY_SEATS } from "../client/src/teamSeats.ts";
import { CHAT_MEMBER_IDS, membersFor } from "../server/src/daily-chat-core.mjs";
import { isMemberChatId } from "../client/src/villaInteraction.ts";

test("each of the four avatar seats opens only its own conversation; group is a separate choice", () => {
  assert.deepEqual(DISPLAY_SEATS.map(seat => seat.id), [...CHAT_MEMBER_IDS]);
  for (const { id } of DISPLAY_SEATS) {
    assert.ok(isMemberChatId(id));
    assert.deepEqual(membersFor(id), [id]);
  }
  for (const id of ["gpt-chat", "gpt-astra", "codex", "group", "unknown"]) assert.equal(isMemberChatId(id), false);
});

test("avatars open personal chat directly; group has a phone entrance; workbench owns neither (source wiring)", () => {
  const source = name => readFileSync(new URL("../client/src/" + name, import.meta.url), "utf8");
  const app = source("App.tsx");
  const phone = source("VillaPhone.tsx");
  assert.match(app, /<TeamBar hidden=\{pure \|\| !!page\}/);
  assert.match(app, /if \(!isMemberChatId\(id\)\) return;[\s\S]*?setPage\(\{kind:"focus", member:id\}\)/);
  assert.match(app, /<ResidentVisit key=\{member\}/);
  assert.match(phone, /<TeamBar hidden=\{false\} onOpenCard=\{onMember\}/);
  assert.match(phone, /<DailyChat channel=\{member\} compact=\{!expanded\}/);
  assert.match(phone, /aria-label="返回原项目"/);
  assert.match(phone, /<Activity key=\{id\} mode=\{channel===id\?"visible":"hidden"\}/);
  assert.match(phone, /<DailyChat channel=\{id\} seedDraft=\{step\?\.member===id\?step:undefined\}/);
  // One avatar row (Jade 2026-12-20): residents, then group/meeting as
  // round avatars after GPT; no capsule row and
  // no big channel title above the thread. Group avatar is whoever is
  // speaking (Jade 2026-12-21), never a group collage.
  assert.match(phone, /channelButton\("group",<MemberHead figure=\{figures\[groupSpeaker\]\} size=\{31\} status="idle"\/>\)/);
  assert.doesNotMatch(phone, /GroupHead/);
  assert.doesNotMatch(source("VillaChat.tsx"), /"群聊"|"大家"/);
  assert.doesNotMatch(source("DailyChat.tsx"), /大家正在输入|正在回复|正在输入…/);
  assert.match(phone, /channelButton\("agenda",<ChannelIcon kind="meeting"\/>\)/);
  assert.match(phone, /chat\("agenda",m.id\)/);
  // 朋友圈先留着（Jade 2026-12-21 拍板，推翻审计删除）：
  // 禁用占位在频道行末尾，不开放、不点得动。
  assert.match(phone, /<button type="button" disabled title="暂未开放" aria-label="朋友圈，暂未开放"><ChannelIcon kind="moments"\/>\<\/button>/);
  const row = phone.slice(phone.indexOf('aria-label="聊天频道"'), phone.indexOf("phone-thread"));
  assert.ok(row.indexOf("RESIDENT_IDS.map") < row.indexOf('channelButton("group"')
    && row.indexOf('channelButton("group"') < row.indexOf('channelButton("agenda"')
,
    "avatar row order: residents, group, meeting");
  assert.doesNotMatch(phone, /phone-chat-groups|<h2>\{chatLabel/);
  assert.doesNotMatch(source("Workbench.tsx"),/AgendaPanel|pendingMeetings|meetingCount/);
  const workbenchTab = phone.slice(phone.indexOf('visited.has("工作台")'), phone.indexOf('visited.has("聊天室")'));
  assert.doesNotMatch(workbenchTab, /DailyChat/);
  assert.doesNotMatch(workbenchTab, /<JournalView|<AgendaPanel/);
  assert.match(workbenchTab, /<WorkbenchPanel /);
  const chat = source("DailyChat.tsx");
  assert.match(chat, /<Conversation key=\{channel \+ ":" \+ query.data.generation \+ ":" \+ \(seedDraft\?\.id \?\? 0\)\} channel=\{channel\} generation=\{query.data.generation\} seedDraft=\{query.data.generation === seedGeneration.current \? seedDraft : undefined\}/);
  assert.match(chat, /useState\(seedDraft\?\.text \?\? ""\)/);
  // Clear-and-restart is long-press on the avatar (Jade 2026-12-20):
  // no standalone clear row, confirmation retained.
  assert.doesNotMatch(chat, /daily-chat-help-btn|daily-chat-options|daily-chat-clear/);
  assert.match(phone, /onPointerDown=\{startPress\}/);
  assert.match(phone, /longPressed\.current=true;[\s\S]*?setClearReq/);
  assert.match(phone, /if\(longPressed\.current\)\{longPressed\.current=false;return;\}chat\(id\)/);
  assert.match(chat, /clearSignal!==clearSignalSeen\.current[\s\S]*?setConfirmClear\(true\)/);
  // Long-press must not count as switching: the previous channel is
  // restored when the clear confirmation closes.
  assert.match(phone, /clearReturn\.current=channel!==id\?channel:undefined/);
  assert.match(phone, /onClearClosed=\{restore=>\{[\s\S]*?setChannel\(back\)/);
  assert.match(chat, /onClearClosed\?\.\(true\)/);
  assert.doesNotMatch(chat, /daily-chat-source|屋内模拟|今天想聊点什么/);
  assert.match(chat, /role="alertdialog"[\s\S]*?确认清空/);
  assert.match(chat, /confirmClear && <div className="daily-chat-confirm-backdrop".*role="alertdialog"/);
  assert.match(chat, /void clear\(\).*确认清空/);
  assert.doesNotMatch(chat.slice(chat.indexOf("daily-chat-compose")), /清空重开/);
  assert.doesNotMatch(chat, /setChannel|useState<Channel>/);
  assert.match(chat, /queryKey = \["dailyChat", channel\]/);
  assert.match(chat, /api\.listDailyChat\(\{ channel \}\)/);
  assert.match(chat, /api\.sendDailyChat\(\{ channel, generation, requestId: draft.requestId, message: draft.message, attachment:draft.attachment, voice:draft.voice \}\)/);
  assert.equal((chat.match(/api\.sendDailyChat\(/g) ?? []).length, 1);
  assert.match(chat, /t\.replies\.forEach/);
  const bubbles = source("VillaChat.tsx");
  // Voice first tap (Jade 2026-12-21): prefetch on view, synchronous
  // play() in the gesture, internal retries before any error shows.
  assert.match(bubbles, /IntersectionObserver/);
  assert.match(bubbles, /first=Promise\.resolve\(el\.play\(\)\)/);
  assert.match(bubbles, /void first\.catch\(\(\)=>recover\(attempt\)\)/);
  assert.doesNotMatch(bubbles, /onError=\{\(\)=>\{if\(loaded/);
  assert.match(bubbles, /currentTime>0\.5\)setFailed\(true\)/);
  // Intermittent silence: empty blobs never cached, switching strips
  // supersedes old retries, bad cache re-synthesizes via repair.
  assert.match(bubbles, /blob\.size<=100/);
  assert.match(bubbles, /playingVoice===attempt/);
  assert.match(bubbles, /onRepair\(force\)/);
  assert.match(source("DailyChat.tsx"), /api\.repairDailyVoice/);
  assert.match(bubbles, /villa-chat-row-own/);
  assert.match(bubbles, /villa-chat-member-"\+member/);
  assert.match(bubbles, /own&&<span className="villa-chat-initial villa-chat-initial-jade">J<\/span>/);
});

test("long press and context menu use a shared clear request sequence that survives consumption", () => {
  const phone=readFileSync(new URL("../client/src/VillaPhone.tsx",import.meta.url),"utf8");
  assert.match(phone,/const clearSequence=useRef\(0\)/);
  assert.match(phone,/setClearReq\(\{channel:id,signal:\+\+clearSequence\.current\}\)/);
  assert.equal((phone.match(/requestClear\(id\);/g)??[]).length,2);
  assert.match(phone,/onClearSignalConsumed=\{\(\)=>setClearReq\(old=>old===clearReq\?undefined:old\)\}/);
});

test("voice switching releases the previous bubble without waiting for playback recovery", () => {
  const voices=readFileSync(new URL("../client/src/VillaChat.tsx",import.meta.url),"utf8");
  assert.match(voices,/interrupt:\(\)=>\{el\.pause\(\);setPlaying\(false\);setLoading\(false\);\}/);
  assert.match(voices,/playingVoice=attempt;\s+if\(previous&&previous\.el!==el\)previous\.interrupt\(\);/);
  assert.match(voices,/const alive=\(\)=>playingVoice===attempt&&audio\.current===el;\s+if\(!alive\(\)\)return;/);
  assert.match(voices,/const fixed=await onRepair\(force\);\s+if\(!alive\(\)\)return;/);
});
