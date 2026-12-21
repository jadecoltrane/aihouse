CREATE TABLE `workbench_commits` (
	`sha` text PRIMARY KEY NOT NULL,
	`author` text NOT NULL,
	`subject` text NOT NULL,
	`area` text NOT NULL DEFAULT '',
	`committed_at` integer NOT NULL,
	`synced_at` integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX `workbench_commit_time` ON `workbench_commits` (`committed_at`);
