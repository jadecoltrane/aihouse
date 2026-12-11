CREATE TABLE `task_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`agent` text NOT NULL,
	`title` text NOT NULL DEFAULT '',
	`type` text NOT NULL DEFAULT 'workstation',
	`status` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `task_events_agent_id_idx` ON `task_events` (`agent`, `id`);
