-- 私密日常聊天：只新建聊天会话和聊天轮次，不触碰旧派活、手账或项目表。
CREATE TABLE IF NOT EXISTS daily_chat_conversations (
  id TEXT PRIMARY KEY NOT NULL CONSTRAINT daily_chat_conversation_id_check CHECK (id IN ('group','chii','gemini','grok','gpt-chat','gpt-astra')),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS daily_chat_turns (
  seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations(id) ON DELETE CASCADE,
  message TEXT NOT NULL CONSTRAINT daily_chat_message_check CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  status TEXT NOT NULL CONSTRAINT daily_chat_status_check CHECK (status IN ('generating','failed','complete')),
  attempt_id TEXT NOT NULL,
  replies_json TEXT NOT NULL DEFAULT '[]'
    CONSTRAINT daily_chat_replies_json_check CHECK (json_valid(replies_json) AND json_type(replies_json) = 'array'),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL CONSTRAINT daily_chat_updated_check CHECK (updated_at >= created_at),
  completed_at INTEGER CONSTRAINT daily_chat_completed_check CHECK (completed_at IS NULL OR completed_at >= created_at),
  CONSTRAINT daily_chat_round_check CHECK (
    (status = 'complete' AND completed_at IS NOT NULL AND
      ((conversation_id = 'group' AND json_array_length(replies_json) = 5 AND
        ((CASE json_extract(replies_json, '$[0].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt-chat' THEN 8 WHEN 'gpt-astra' THEN 16 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[1].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt-chat' THEN 8 WHEN 'gpt-astra' THEN 16 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[2].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt-chat' THEN 8 WHEN 'gpt-astra' THEN 16 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[3].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt-chat' THEN 8 WHEN 'gpt-astra' THEN 16 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[4].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt-chat' THEN 8 WHEN 'gpt-astra' THEN 16 ELSE 0 END)) = 31) OR
       (conversation_id <> 'group' AND json_array_length(replies_json) = 1 AND
         json_extract(replies_json, '$[0].memberId') IS conversation_id))) OR
    (status <> 'complete' AND completed_at IS NULL AND json_array_length(replies_json) = 0)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS daily_chat_turns_conversation_seq_idx ON daily_chat_turns(conversation_id, seq);
--> statement-breakpoint
-- Prevent overlapping generations in the same conversation, including other tabs.
CREATE UNIQUE INDEX IF NOT EXISTS daily_chat_turns_generating_idx ON daily_chat_turns(conversation_id) WHERE status = 'generating';
