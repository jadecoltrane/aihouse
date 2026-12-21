-- 项目角色表与工作台派单请求号（2026-12-21）。只加列和索引，不动既有数据。
ALTER TABLE workbench_projects ADD COLUMN roles_json TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE dispatch_tasks ADD COLUMN request_id TEXT;
--> statement-breakpoint
ALTER TABLE dispatch_tasks ADD COLUMN project TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX dispatch_tasks_request_id ON dispatch_tasks (request_id) WHERE request_id IS NOT NULL;
