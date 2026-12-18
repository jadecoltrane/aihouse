CREATE INDEX daily_chat_arrived_idx ON daily_chat_turns(conversation_id, seq) WHERE unread_count > 0;
--> statement-breakpoint
CREATE INDEX daily_chat_inputs_recent_idx ON daily_chat_inputs(conversation_id, generation, created_at);
--> statement-breakpoint
CREATE TABLE daily_chat_schedule_status (id INTEGER PRIMARY KEY, last_success_ms INTEGER NOT NULL);
