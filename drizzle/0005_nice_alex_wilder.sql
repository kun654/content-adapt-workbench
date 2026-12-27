CREATE TABLE `weekly_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`week_start` text NOT NULL,
	`week_end` text NOT NULL,
	`content_markdown` text NOT NULL,
	`summary_json` text NOT NULL,
	`generation_method` text DEFAULT 'manual' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `weekly_reports_week_idx` ON `weekly_reports` (`week_start`,`week_end`);--> statement-breakpoint
CREATE INDEX `weekly_reports_created_idx` ON `weekly_reports` (`created_at`);