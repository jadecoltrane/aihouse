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

// Jade 发语音转文字（2026-12-21 拍板）：录音→语音条保留→
// 主机本地转写回填→进成员推理；转失败明说不装懂。
// GPT 音色保持 Outgoing Postcard 定版，不换。
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
assert.equal(voiceProfile("gpt").voice, "avocado_v2:vd3_qvd_04055");
const store = read("server/src/daily-chat-store.ts");
assert.match(store, /VOICE_PENDING/);
assert.match(store, /VOICE_FAILED = "（Jade 发了一条语音，但转文字没成功/);
assert.match(store, /transcribe\(\{ data: voiceRow\.data/);
const privileged = read("server/src/privileged.ts");
assert.match(privileged, /chatTranscribe: \{/);
assert.match(privileged, /vosk-model-small-cn-0\.22/);
const actions = read("server/src/daily-chat.ts");
assert.match(actions, /readDailyVoice: defineAction/);
assert.match(actions, /voice:z\.object\(\{/);
const client = read("client/src/DailyChat.tsx");
assert.match(client, /录语音，成员能听懂/);
assert.match(client, /api\.readDailyVoice/);
assert.match(client, /没拿到麦克风权限/);
console.log("Jade voice transcription chain OK");
