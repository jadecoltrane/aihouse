-- 四位住户：将原聊天中的 GPT 网页/命令行身份合为 GPT。
-- 只改聊天表，保留消息、请求 ID、时间、轮次序号；不改任务/桥接身份。
CREATE TABLE IF NOT EXISTS daily_chat_conversations_v17 (
  id TEXT PRIMARY KEY NOT NULL CONSTRAINT daily_chat_conversation_id_check CHECK (id IN ('group','chii','gemini','grok','gpt')),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS daily_chat_turns_v17 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations_v17(id) ON DELETE CASCADE,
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
      ((conversation_id = 'group' AND json_array_length(replies_json) = 4 AND
        ((CASE json_extract(replies_json, '$[0].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[1].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[2].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[3].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END)) = 15) OR
       (conversation_id <> 'group' AND json_array_length(replies_json) = 1 AND
         json_extract(replies_json, '$[0].memberId') IS conversation_id))) OR
    (status <> 'complete' AND completed_at IS NULL AND json_array_length(replies_json) = 0)
  )
);
--> statement-breakpoint
-- Coalesce both prior GPT single-chat channels; oldest creation timestamp wins.
INSERT INTO daily_chat_conversations_v17 (id, created_at)
SELECT CASE WHEN id IN ('gpt-chat','gpt-astra') THEN 'gpt' ELSE id END, min(created_at)
FROM daily_chat_conversations
GROUP BY CASE WHEN id IN ('gpt-chat','gpt-astra') THEN 'gpt' ELSE id END;
--> statement-breakpoint
-- The historical two GPT group replies retain both texts in one speaker's
-- message (at the first GPT position). Other members and all turn IDs survive.
INSERT INTO daily_chat_turns_v17
  (seq, request_id, conversation_id, message, status, attempt_id, replies_json, created_at, updated_at, completed_at)
SELECT
  t.seq, t.request_id,
  CASE WHEN t.conversation_id IN ('gpt-chat','gpt-astra') THEN 'gpt' ELSE t.conversation_id END,
  t.message,
  CASE WHEN t.status = 'generating' AND t.conversation_id IN ('gpt-chat','gpt-astra') THEN 'failed' ELSE t.status END,
  t.attempt_id,
  CASE WHEN t.status = 'complete' THEN (
    SELECT json_group_array(json_object('memberId', member_id, 'content', body))
    FROM (
      SELECT member_id, group_concat(content, char(10) || char(10)) AS body, min(position) AS first_position
      FROM (
        SELECT CASE WHEN json_extract(j.value, '$.memberId') IN ('gpt-chat','gpt-astra')
                    THEN 'gpt' ELSE json_extract(j.value, '$.memberId') END AS member_id,
               json_extract(j.value, '$.content') AS content, CAST(j.key AS INTEGER) AS position
        FROM json_each(t.replies_json) AS j ORDER BY position
      )
      GROUP BY member_id ORDER BY first_position
    )
  ) ELSE '[]' END,
  t.created_at, t.updated_at, t.completed_at
FROM daily_chat_turns AS t ORDER BY t.seq;
--> statement-breakpoint
DROP TABLE daily_chat_turns;
--> statement-breakpoint
DROP TABLE daily_chat_conversations;
--> statement-breakpoint
ALTER TABLE daily_chat_conversations_v17 RENAME TO daily_chat_conversations;
--> statement-breakpoint
ALTER TABLE daily_chat_turns_v17 RENAME TO daily_chat_turns;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS daily_chat_turns_conversation_seq_idx ON daily_chat_turns(conversation_id, seq);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS daily_chat_turns_generating_idx ON daily_chat_turns(conversation_id) WHERE status = 'generating';
