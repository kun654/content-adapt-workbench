CREATE TABLE `calendar_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`platform` text NOT NULL,
	`scheduled_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `calendar_entries_scheduled_at_idx` ON `calendar_entries` (`scheduled_at`);--> statement-breakpoint
CREATE INDEX `calendar_entries_project_idx` ON `calendar_entries` (`project_id`);--> statement-breakpoint
CREATE INDEX `calendar_entries_project_platform_idx` ON `calendar_entries` (`project_id`,`platform`);--> statement-breakpoint
CREATE TABLE `publish_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`platform` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`published_at` integer,
	`link` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `publish_receipts_project_platform_idx` ON `publish_receipts` (`project_id`,`platform`);--> statement-breakpoint
CREATE INDEX `publish_receipts_project_idx` ON `publish_receipts` (`project_id`);