ALTER TABLE workbench_commits ADD COLUMN project text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE workbench_commits ADD COLUMN repo text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE workbench_queue_export (
  id integer PRIMARY KEY,
  at integer NOT NULL DEFAULT 0,
  ok integer NOT NULL DEFAULT 0,
  detail text NOT NULL DEFAULT ''
);
