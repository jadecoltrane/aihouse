-- 真定时闲聊：新增 scheduled_group / scheduled_direct 两种轮次。
-- 与回屋补聊共用同一张表、同一套频控声明与未读规则，仅 kind 区分来源：
-- 定时触发在真实生成时刻落 scheduled_*，不标「回屋时补聊」；
-- 打开别墅时补的仍是 catchup_*。其余约束与 0019 完全一致。
-- 清空触发器挂在会话表上并引用轮次表，换表前先摘下，换完原样装回。
DROP TRIGGER IF EXISTS daily_chat_clear;
--> statement-breakpoint
DROP TRIGGER IF EXISTS daily_chat_generation_guard;
--> statement-breakpoint
CREATE TABLE daily_chat_turns_v20 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'jade' CHECK (kind IN ('jade','catchup_group','catchup_direct','scheduled_group','scheduled_direct','work_record')),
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
    (kind IN ('catchup_group','scheduled_group') AND conversation_id = 'group' AND message = '') OR
    (kind IN ('catchup_direct','scheduled_direct') AND conversation_id <> 'group' AND message = '')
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
INSERT INTO daily_chat_turns_v20
  (seq,request_id,conversation_id,message,generation,kind,unread_count,status,attempt_id,replies_json,created_at,updated_at,completed_at)
SELECT seq,request_id,conversation_id,message,generation,kind,unread_count,status,attempt_id,replies_json,created_at,updated_at,completed_at
FROM daily_chat_turns ORDER BY seq;
--> statement-breakpoint
DROP TABLE daily_chat_turns;
--> statement-breakpoint
ALTER TABLE daily_chat_turns_v20 RENAME TO daily_chat_turns;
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
