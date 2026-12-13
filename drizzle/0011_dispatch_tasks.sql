CREATE TABLE `dispatch_tasks` (
 `id` text PRIMARY KEY NOT NULL,
 `member_id` text NOT NULL,
 `task` text NOT NULL,
 `state` text NOT NULL,
 `risk` text NOT NULL,
 `brief` text NOT NULL,
 `result` text NOT NULL,
 `created_at` integer NOT NULL,
 `updated_at` integer NOT NULL,
 `revision` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dispatch_active_member` ON `dispatch_tasks` (`member_id`) WHERE `state` IN ('starting','running','web_sent','stopping');
