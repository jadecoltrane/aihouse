-- Keep all previous chat turns. Clear is a generation change + atomic deletion,
-- not an archive; only content-free daily frequency claims survive a reset.
ALTER TABLE daily_chat_conversations ADD COLUMN generation INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE daily_chat_conversations ADD COLUMN cleared_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE daily_chat_conversations SET cleared_at = unixepoch() * 1000;
--> statement-breakpoint
INSERT INTO daily_chat_conversations (id, created_at, cleared_at)
SELECT value, unixepoch() * 1000, unixepoch() * 1000 FROM json_each('["group","chii","gemini","grok","gpt"]')
WHERE true ON CONFLICT(id) DO NOTHING;
--> statement-breakpoint
CREATE TABLE daily_chat_turns_v19 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'jade' CHECK (kind IN ('jade','catchup_group','catchup_direct','work_record')),
  unread_count INTEGER NOT NULL DEFAULT 0 CHECK (unread_count >= 0 AND unread_count <= 4),
  status TEXT NOT NULL CONSTRAINT daily_chat_status_check CHECK (status IN ('generating','failed','complete')),
  attempt_id TEXT NOT NULL,
  replies_json TEXT NOT NULL DEFAULT '[]'
    CONSTRAINT daily_chat_replies_json_check CHECK (json_valid(replies_json) AND json_type(replies_json) = 'array'),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL CONSTRAINT daily_chat_updated_check CHECK (updated_at >= created_at),
  completed_at INTEGER CONSTRAINT daily_chat_completed_check CHECK (completed_at IS NULL OR completed_at >= created_at),
  CONSTRAINT daily_chat_message_check CHECK (
    (kind IN ('jade','work_record') AND length(trim(message)) BETWEEN 1 AND 2000) OR
    (kind = 'catchup_group' AND conversation_id = 'group' AND message = '') OR
    (kind = 'catchup_direct' AND conversation_id <> 'group' AND message = '')
  ),
  CONSTRAINT daily_chat_unread_check CHECK (unread_count <= CASE WHEN kind = 'work_record' THEN 1 ELSE json_array_length(replies_json) END),
  CONSTRAINT daily_chat_round_check CHECK (
    (status = 'complete' AND completed_at IS NOT NULL AND
      ((kind = 'work_record' AND conversation_id = 'group' AND json_array_length(replies_json) = 0) OR
       (kind <> 'work_record' AND conversation_id = 'group' AND json_array_length(replies_json) = 4 AND
        ((CASE json_extract(replies_json, '$[0].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[1].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[2].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END) |
         (CASE json_extract(replies_json, '$[3].memberId') WHEN 'chii' THEN 1 WHEN 'gemini' THEN 2 WHEN 'grok' THEN 4 WHEN 'gpt' THEN 8 ELSE 0 END)) = 15) OR
       (kind <> 'work_record' AND conversation_id <> 'group' AND json_array_length(replies_json) = 1 AND
         json_extract(replies_json, '$[0].memberId') IS conversation_id))) OR
    (kind <> 'work_record' AND status <> 'complete' AND completed_at IS NULL AND json_array_length(replies_json) = 0)
  )
);
--> statement-breakpoint
INSERT INTO daily_chat_turns_v19
  (seq,request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at)
SELECT seq,request_id,conversation_id,message,status,attempt_id,replies_json,created_at,updated_at,completed_at
FROM daily_chat_turns ORDER BY seq;
--> statement-breakpoint
DROP TABLE daily_chat_turns;
--> statement-breakpoint
ALTER TABLE daily_chat_turns_v19 RENAME TO daily_chat_turns;
--> statement-breakpoint
CREATE INDEX daily_chat_turns_conversation_seq_idx ON daily_chat_turns(conversation_id, seq);
--> statement-breakpoint
CREATE UNIQUE INDEX daily_chat_turns_generating_idx ON daily_chat_turns(conversation_id) WHERE status = 'generating';
--> statement-breakpoint
CREATE TRIGGER daily_chat_generation_guard BEFORE INSERT ON daily_chat_turns
WHEN NEW.generation IS NOT (SELECT generation FROM daily_chat_conversations WHERE id = NEW.conversation_id)
BEGIN
  SELECT RAISE(ABORT, 'conversation was cleared');
END;
--> statement-breakpoint
CREATE TRIGGER daily_chat_clear AFTER UPDATE OF generation ON daily_chat_conversations
WHEN NEW.generation <> OLD.generation
BEGIN
  DELETE FROM daily_chat_turns WHERE conversation_id = NEW.id;
END;
--> statement-breakpoint
CREATE TABLE daily_chat_frequency (
  claim_key TEXT PRIMARY KEY NOT NULL,
  channel TEXT NOT NULL CONSTRAINT daily_chat_frequency_channel_check CHECK (channel IN ('group','chii','gemini','grok','gpt')),
  claimed_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX daily_chat_frequency_channel_time_idx ON daily_chat_frequency(channel, claimed_at);
--> statement-breakpoint
-- Prevent two boundary-adjacent arrivals from causing a burst. The unique
-- claim key enforces the daily cap; this guard also spaces each family.
CREATE TRIGGER daily_chat_frequency_gap BEFORE INSERT ON daily_chat_frequency
WHEN EXISTS (
  SELECT 1 FROM daily_chat_frequency
  WHERE (channel = 'group') = (NEW.channel = 'group')
    AND claimed_at > NEW.claimed_at - 7200000
)
BEGIN
  SELECT RAISE(IGNORE);
END;
