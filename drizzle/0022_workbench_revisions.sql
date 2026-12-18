ALTER TABLE workbench_cards ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
UPDATE workbench_cards SET seen = 0 WHERE status = 'waiting' AND seen = 1;
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN host_updated_ms INTEGER;
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN owner_override INTEGER NOT NULL DEFAULT 0;
