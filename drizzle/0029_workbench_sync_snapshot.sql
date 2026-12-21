CREATE TABLE `workbench_sync_snapshot` (
  `id` integer PRIMARY KEY NOT NULL CHECK (`id` = 1),
  `lease_token` text,
  `lease_until` integer DEFAULT 0 NOT NULL,
  `updated_at` integer DEFAULT 0 NOT NULL,
  `snapshot_json` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
INSERT INTO `workbench_sync_snapshot` (`id`) VALUES (1);
