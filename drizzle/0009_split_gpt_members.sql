-- Old mixed GPT history remains attributed to codex (unknown origin).
-- Do not invent a live web or CLI task on migration. Bridge re-publishes real work.
DELETE FROM members WHERE id = 'codex';
--> statement-breakpoint
INSERT OR IGNORE INTO members (id,name,role,animal,status,task,sort,updated_at,activity) VALUES
('gpt-chat','GPT Chat','网页日常 · 普通代码','codex','idle','',3,CAST(strftime('%s','now') AS INTEGER)*1000,NULL),
('gpt-astra','GPT Astra','CLI 攻坚 · 难代码','codex','idle','',4,CAST(strftime('%s','now') AS INTEGER)*1000,NULL);
