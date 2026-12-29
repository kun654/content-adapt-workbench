CREATE TABLE `inspiration_items` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source_url` text,
	`source_type` text NOT NULL,
	`kind` text DEFAULT 'topic' NOT NULL,
	`platform` text,
	`track_id` text,
	`source_name` text,
	`author` text,
	`published_at` integer,
	`cover_url` text,
	`tags_json` text NOT NULL,
	`status` text DEFAULT 'inbox' NOT NULL,
	`project_id` text,
	`metadata_json` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `research_tracks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inspiration_items_source_url_idx` ON `inspiration_items` (`source_url`);--> statement-breakpoint
CREATE INDEX `inspiration_items_status_idx` ON `inspiration_items` (`status`);--> statement-breakpoint
CREATE INDEX `inspiration_items_track_idx` ON `inspiration_items` (`track_id`);--> statement-breakpoint
CREATE INDEX `inspiration_items_created_at_idx` ON `inspiration_items` (`created_at`);--> statement-breakpoint
CREATE TABLE `research_tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`keywords_json` text NOT NULL,
	`platforms_json` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `research_tracks_name_idx` ON `research_tracks` (`name`);