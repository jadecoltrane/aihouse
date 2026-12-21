// Shared by the portable action and the privileged TTS adapter. No host APIs.
export const chatVoices = {
  chii: { voice: "avocado_v2:Lily", speed: 100 },
  gemini: { voice: "avocado_v2:vd2_r8_rep500_0140_v068_28k_g5k", speed: 108 },
  grok: { voice: "avocado_v2:qvd_01408", speed: 100 },
  gpt: { voice: "avocado_v2:vd3_qvd_04055", speed: 100 },
} as const;
type Voice = { voice: string; speed: number };
export function voiceProfile(memberId: string): Voice | undefined {
  return Object.hasOwn(chatVoices, memberId)
    ? chatVoices[memberId as keyof typeof chatVoices] : undefined;
}

export async function voiceKey(memberId: string, text: string, profile = voiceProfile(memberId)) {
  if (!profile) throw new Error("Unknown voice member");
  // Stored replies still point at their original blob. Only new lookups use this namespace.
  const data = JSON.stringify([memberId, profile.voice, profile.speed, text]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  return `chat-voice/${memberId}/profile1-${hash}`;
}
