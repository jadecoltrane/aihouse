-- The existing clear trigger and turn cascade also remove the attachment.
ALTER TABLE daily_chat_inputs ADD COLUMN attachment_name TEXT;
--> statement-breakpoint
ALTER TABLE daily_chat_inputs ADD COLUMN attachment_data TEXT
  CHECK ((attachment_name IS NULL AND attachment_data IS NULL) OR
    (attachment_name IS NOT NULL AND attachment_data IS NOT NULL AND
     length(attachment_name) BETWEEN 1 AND 120 AND length(attachment_data) BETWEEN 4 AND 699052));
