ALTER TABLE `workbench_projects` ADD COLUMN `archive_state` text CHECK (`archive_state` IN ('ongoing', 'sealed'));
--> statement-breakpoint
CREATE TABLE `workbench_meetings` (
  `id` text PRIMARY KEY NOT NULL,
  `question` text NOT NULL,
  `created_at` integer NOT NULL,
  `opinions_json` text,
  `conclusion` text,
  `decided_at` integer,
  `project_draft_json` text,
  `todo_draft_json` text,
  CONSTRAINT `meeting_conclusion_requires_opinions` CHECK (`conclusion` IS NULL OR `opinions_json` IS NOT NULL),
  CONSTRAINT `meeting_drafts_require_conclusion` CHECK ((`project_draft_json` IS NULL AND `todo_draft_json` IS NULL) OR `conclusion` IS NOT NULL)
);
