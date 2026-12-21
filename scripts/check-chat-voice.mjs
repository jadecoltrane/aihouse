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
