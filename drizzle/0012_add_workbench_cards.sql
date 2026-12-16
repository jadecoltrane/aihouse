CREATE TABLE `workbench_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`changed_files` text DEFAULT '[]' NOT NULL,
	`review_by` text,
	`review_text` text,
	`next_step` text DEFAULT '' NOT NULL,
	`next_if_not` text,
	`commit_sha` text,
	`screenshot_key` text,
	`screenshot_caption` text,
	`status` text DEFAULT 'waiting' NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL,
	`direction_note` text,
	`created_at` integer NOT NULL,
	`decided_at` integer
);
