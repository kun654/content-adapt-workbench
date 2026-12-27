PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_traffic_records` (
	`id` text PRIMARY KEY NOT NULL,
	`record_key` text NOT NULL,
	`stat_date` text NOT NULL,
	`platform` text NOT NULL,
	`content_project_id` text,
	`external_id` text,
	`title` text NOT NULL,
	`link` text,
	`published_at` integer,
	`views` integer DEFAULT 0 NOT NULL,
	`likes` integer DEFAULT 0 NOT NULL,
	`comments` integer DEFAULT 0 NOT NULL,
	`shares` integer DEFAULT 0 NOT NULL,
	`favorites` integer,
	`follower_delta` integer,
	`source` text NOT NULL,
	`batch_id` text,
	`raw_json` text,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`content_project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`batch_id`) REFERENCES `connector_sync_batches`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_traffic_records`("id", "record_key", "stat_date", "platform", "content_project_id", "external_id", "title", "link", "published_at", "views", "likes", "comments", "shares", "favorites", "follower_delta", "source", "batch_id", "raw_json", "synced_at") SELECT "id", "record_key", "stat_date", "platform", "content_project_id", "external_id", "title", "link", "published_at", "views", "likes", "comments", "shares", "favorites", "follower_delta", "source", "batch_id", "raw_json", "synced_at" FROM `traffic_records`;--> statement-breakpoint
DROP TABLE `traffic_records`;--> statement-breakpoint
ALTER TABLE `__new_traffic_records` RENAME TO `traffic_records`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `traffic_records_record_key_idx` ON `traffic_records` (`record_key`);--> statement-breakpoint
CREATE INDEX `traffic_records_platform_date_idx` ON `traffic_records` (`platform`,`stat_date`);--> statement-breakpoint
CREATE INDEX `traffic_records_project_idx` ON `traffic_records` (`content_project_id`);--> statement-breakpoint
CREATE INDEX `traffic_records_batch_idx` ON `traffic_records` (`batch_id`);