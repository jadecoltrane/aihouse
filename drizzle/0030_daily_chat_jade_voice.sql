ALTER TABLE daily_chat_inputs ADD COLUMN voice_data text;
--> statement-breakpoint
ALTER TABLE daily_chat_inputs ADD COLUMN voice_mime text;
--> statement-breakpoint
ALTER TABLE daily_chat_inputs ADD COLUMN voice_duration integer;
