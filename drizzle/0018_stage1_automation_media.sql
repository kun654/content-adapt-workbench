CREATE TABLE `automation_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`master_enabled` integer DEFAULT true NOT NULL,
	`auto_publish_enabled` integer DEFAULT true NOT NULL,
	`precheck_enabled` integer DEFAULT true NOT NULL,
	`backfill_enabled` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `assets` ADD `duration_seconds` integer;--> statement-breakpoint
ALTER TABLE `calendar_entries` ADD `auto_publish` integer DEFAULT false NOT NULL;