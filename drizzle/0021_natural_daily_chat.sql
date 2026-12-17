-- Durable incoming messages, debounce batches, and per-bubble delivery times.
-- Preserve every existing turn; old replies were already delivered.
DROP TRIGGER IF EXISTS daily_chat_clear;
--> statement-breakpoint
DROP TRIGGER IF EXISTS daily_chat_generation_guard;
--> statement-breakpoint
CREATE TABLE daily_chat_turns_v21 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'jade' CHECK (kind IN ('jade','catchup_group','catchup_direct','scheduled_group','scheduled_direct','work_record')),
  unread_count INTEGER NOT NULL DEFAULT 0 CHECK (unread_count BETWEEN 0 AND 8),
  status TEXT NOT NULL CHECK (status IN ('queued','generating','failed','complete')),
  attempt_id TEXT NOT NULL,
  replies_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(replies_json) AND json_type(replies_json) = 'array'),
  reply_times_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(reply_times_json) AND json_type(reply_times_json) = 'array'),
  ready_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
  completed_at INTEGER CHECK (completed_at IS NULL OR completed_at >= created_at),
  CONSTRAINT daily_chat_message_check CHECK (
    (kind IN ('jade','work_record') AND length(trim(message)) BETWEEN 1 AND 2000) OR
    (kind IN ('catchup_group','scheduled_group') AND conversation_id = 'group' AND message = '') OR
    (kind IN ('catchup_direct','scheduled_direct') AND conversation_id <> 'group' AND message = '')
  ),
  CONSTRAINT daily_chat_unread_check CHECK (unread_count <= CASE WHEN kind = 'work_record' THEN 1 ELSE json_array_length(replies_json) END),
  CONSTRAINT daily_chat_queue_check CHECK (status <> 'queued' OR (kind = 'jade' AND ready_at IS NOT NULL)),
  CONSTRAINT daily_chat_round_check CHECK (
    (status = 'complete' AND completed_at IS NOT NULL AND (
      (kind = 'work_record' AND conversation_id = 'group' AND json_array_length(replies_json) = 0) OR
      (kind <> 'work_record' AND conversation_id = 'group' AND json_array_length(replies_json) BETWEEN 1 AND 8) OR
      (kind <> 'work_record' AND conversation_id <> 'group' AND json_array_length(replies_json) BETWEEN 1 AND 2)
    ) AND (json_array_length(reply_times_json) = 0 OR json_array_length(reply_times_json) = json_array_length(replies_json)))
    OR (kind <> 'work_record' AND status <> 'complete' AND completed_at IS NULL AND json_array_length(replies_json) = 0 AND json_array_length(reply_times_json) = 0)
  )
);
--> statement-breakpoint
INSERT INTO daily_chat_turns_v21 (seq, request_id, conversation_id, message, generation, kind, unread_count, status, attempt_id, replies_json, created_at, updated_at, completed_at)
SELECT seq, request_id, conversation_id, message, generation, kind, unread_count, status, attempt_id, replies_json, created_at, updated_at, completed_at FROM daily_chat_turns ORDER BY seq;
--> statement-breakpoint
DROP TABLE daily_chat_turns;
--> statement-breakpoint
ALTER TABLE daily_chat_turns_v21 RENAME TO daily_chat_turns;
--> statement-breakpoint
CREATE INDEX daily_chat_turns_conversation_seq_idx ON daily_chat_turns(conversation_id, seq);
--> statement-breakpoint
CREATE UNIQUE INDEX daily_chat_turns_generating_idx ON daily_chat_turns(conversation_id) WHERE status = 'generating';
--> statement-breakpoint
CREATE UNIQUE INDEX daily_chat_turns_queued_idx ON daily_chat_turns(conversation_id) WHERE status = 'queued';
--> statement-breakpoint
CREATE TABLE daily_chat_inputs (
  request_id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES daily_chat_conversations(id) ON DELETE CASCADE,
  generation INTEGER NOT NULL,
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  created_at INTEGER NOT NULL,
  turn_seq INTEGER REFERENCES daily_chat_turns(seq) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX daily_chat_inputs_turn_idx ON daily_chat_inputs(turn_seq, created_at);
--> statement-breakpoint
-- Populate old Jade messages, including failed/in-flight turns.
INSERT INTO daily_chat_inputs (request_id, conversation_id, generation, message, created_at, turn_seq)
SELECT request_id, conversation_id, generation, message, created_at, seq FROM daily_chat_turns WHERE kind = 'jade';
--> statement-breakpoint
CREATE TRIGGER daily_chat_generation_guard BEFORE INSERT ON daily_chat_turns
WHEN NEW.generation IS NOT (SELECT generation FROM daily_chat_conversations WHERE id = NEW.conversation_id)
BEGIN
  SELECT RAISE(ABORT, 'conversation was cleared');
END;
--> statement-breakpoint
CREATE TRIGGER daily_chat_input_generation_guard BEFORE INSERT ON daily_chat_inputs
WHEN NEW.generation IS NOT (SELECT generation FROM daily_chat_conversations WHERE id = NEW.conversation_id)
BEGIN
  SELECT RAISE(ABORT, 'conversation was cleared');
END;
--> statement-breakpoint
-- A single SQLite statement atomically persists an input and joins/creates its
-- batch. No tab timer owns the input. New arrivals extend the quiet period to
-- 6 seconds, but a long run of messages can wait at most 30 seconds in queue.
CREATE TRIGGER daily_chat_input_batch AFTER INSERT ON daily_chat_inputs
WHEN NEW.turn_seq IS NULL
BEGIN
  DELETE FROM daily_chat_turns WHERE conversation_id = NEW.conversation_id AND generation = NEW.generation AND kind <> 'jade' AND status = 'generating';
  INSERT INTO daily_chat_turns (request_id, conversation_id, generation, kind, message, status, attempt_id, created_at, updated_at, ready_at)
  SELECT NEW.request_id, NEW.conversation_id, NEW.generation, 'jade', NEW.message, 'queued', NEW.request_id, NEW.created_at, NEW.created_at, NEW.created_at + 6000
  WHERE NOT EXISTS (SELECT 1 FROM daily_chat_turns WHERE conversation_id = NEW.conversation_id AND generation = NEW.generation AND status = 'queued');
  UPDATE daily_chat_turns SET ready_at = min(created_at + 30000, max(ready_at, NEW.created_at + 6000)), updated_at = max(updated_at, NEW.created_at)
    WHERE conversation_id = NEW.conversation_id AND generation = NEW.generation AND status = 'queued';
  UPDATE daily_chat_inputs SET turn_seq = (SELECT seq FROM daily_chat_turns WHERE conversation_id = NEW.conversation_id AND generation = NEW.generation AND status = 'queued')
    WHERE request_id = NEW.request_id;
END;
--> statement-breakpoint
CREATE TRIGGER daily_chat_clear AFTER UPDATE OF generation ON daily_chat_conversations
WHEN NEW.generation <> OLD.generation
BEGIN
  DELETE FROM daily_chat_inputs WHERE conversation_id = NEW.id;
  DELETE FROM daily_chat_turns WHERE conversation_id = NEW.id;
END;
--> statement-breakpoint
-- A chat reply must belong to the channel, with no more than two bubbles per
-- resident. Old full four-person rounds still satisfy this rule.
CREATE TRIGGER daily_chat_reply_insert_guard BEFORE INSERT ON daily_chat_turns
WHEN NEW.status = 'complete' AND NEW.kind <> 'work_record' AND (
  EXISTS (SELECT 1 FROM json_each(NEW.replies_json) WHERE json_extract(value, '$.memberId') IS NULL OR json_extract(value, '$.memberId') NOT IN ('chii','gemini','grok','gpt')
    OR (NEW.conversation_id <> 'group' AND json_extract(value, '$.memberId') <> NEW.conversation_id)
    OR json_type(value, '$.content') IS NOT 'text' OR length(trim(json_extract(value, '$.content'))) = 0)
  OR EXISTS (SELECT 1 FROM json_each(NEW.replies_json) GROUP BY json_extract(value, '$.memberId') HAVING count(*) > 2)
)
BEGIN
  SELECT RAISE(ABORT, 'invalid chat speakers');
END;
--> statement-breakpoint
CREATE TRIGGER daily_chat_reply_update_guard BEFORE UPDATE OF status, replies_json ON daily_chat_turns
WHEN NEW.status = 'complete' AND NEW.kind <> 'work_record' AND (
  EXISTS (SELECT 1 FROM json_each(NEW.replies_json) WHERE json_extract(value, '$.memberId') IS NULL OR json_extract(value, '$.memberId') NOT IN ('chii','gemini','grok','gpt')
    OR (NEW.conversation_id <> 'group' AND json_extract(value, '$.memberId') <> NEW.conversation_id)
    OR json_type(value, '$.content') IS NOT 'text' OR length(trim(json_extract(value, '$.content'))) = 0)
  OR EXISTS (SELECT 1 FROM json_each(NEW.replies_json) GROUP BY json_extract(value, '$.memberId') HAVING count(*) > 2)
)
BEGIN
  SELECT RAISE(ABORT, 'invalid chat speakers');
END;
--> statement-breakpoint
-- Catch an enqueue racing with an autonomous slot claim. Already committed
-- delayed replies are not cancelled; only unsaved simulated generation yields.
CREATE TRIGGER daily_chat_auto_wait BEFORE INSERT ON daily_chat_turns
WHEN NEW.kind NOT IN ('jade','work_record') AND NEW.status = 'generating' AND EXISTS (
  SELECT 1 FROM daily_chat_turns WHERE conversation_id = NEW.conversation_id AND
    (status IN ('queued','generating') OR json_extract(reply_times_json, '$[#-1]') > NEW.created_at)
)
BEGIN
  SELECT RAISE(IGNORE);
END;
