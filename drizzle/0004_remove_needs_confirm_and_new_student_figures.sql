UPDATE members SET animal = 'gemini' WHERE id = 'gemini';
--> statement-breakpoint
UPDATE members SET animal = 'grok' WHERE id = 'grok';
--> statement-breakpoint
UPDATE members SET animal = 'codex' WHERE id = 'codex';
--> statement-breakpoint
UPDATE members SET status = 'idle', task = '' WHERE status = 'needs_confirm';
--> statement-breakpoint
DELETE FROM activity WHERE text LIKE '等主人~确认%';
