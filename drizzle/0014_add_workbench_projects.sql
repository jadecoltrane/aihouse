CREATE TABLE IF NOT EXISTS `workbench_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`repo` text DEFAULT '' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`origin` text DEFAULT 'new' NOT NULL,
	`run_mode` text DEFAULT 'major-project' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`current_step` integer DEFAULT 1 NOT NULL,
	`total_steps` integer DEFAULT 1 NOT NULL,
	`steps_json` text DEFAULT '[]' NOT NULL,
	`current_owner` text DEFAULT 'chii' NOT NULL,
	`milestone_interval` integer DEFAULT 3 NOT NULL,
	`completed_since_milestone` integer DEFAULT 0 NOT NULL,
	`milestone_pending_approval` integer DEFAULT 0 NOT NULL,
	`map_version` text DEFAULT 'v1' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `workbench_projects_name_unique` ON `workbench_projects` (`name`);
