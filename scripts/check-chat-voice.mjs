import assert from "node:assert/strict";
import { voiceKey, voiceProfile } from "../server/src/chatVoice.ts";
import { CHAT_MEMBER_IDS } from "../server/src/daily-chat-core.mjs";

for (const id of CHAT_MEMBER_IDS) {
  const profile = voiceProfile(id);
  assert(profile?.voice && profile.speed > 0);
  const key = await voiceKey(id, "早上好");
  assert.equal(key, await voiceKey(id, "早上好"));
  assert.notEqual(key, await voiceKey(id, "晚上好"));
  assert.notEqual(key, await voiceKey(id, "早上好", {...profile, speed: profile.speed + 1}));
  assert.notEqual(key, await voiceKey(id, "早上好", {...profile, voice: "test"}));
  assert(key.startsWith("chat-voice/" + id + "/profile1-"));
}
assert.equal(voiceProfile("constructor"), undefined);
await assert.rejects(voiceKey("unknown", "test"), /Unknown voice/);
console.log("Voice cache keys OK");

// Jade 自己发语音已撤（2026-12-21 晚拍板不需要）：录音
// 入口、转写链路与特权契约都不许回来；成员语音条照常，
// 已发历史语音条仍可播放（readDailyVoice 保留）。
// GPT 音色保持 Outgoing Postcard 定版，不换。
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
assert.equal(voiceProfile("gpt").voice, "avocado_v2:vd3_qvd_04055");
const client = read("client/src/DailyChat.tsx");
assert.doesNotMatch(client, /getUserMedia|MediaRecorder|chat-mic|录语音/);
assert.match(client, /api\.readDailyVoice/);
const actions = read("server/src/daily-chat.ts");
assert.doesNotMatch(actions, /chatTranscribe|transcriber/);
assert.match(actions, /readDailyVoice: defineAction/);
const privileged = read("server/src/privileged.ts");
assert.doesNotMatch(privileged, /chatTranscribe|vosk/i);
assert.match(privileged, /chatVoice: \{/);
console.log("Member voice kept, Jade voice input removed OK");
