CREATE TABLE `comment_insights` (
	`id` text PRIMARY KEY NOT NULL,
	`algorithm_version` text NOT NULL,
	`comment_count` integer NOT NULL,
	`platforms_json` text NOT NULL,
	`latest_synced_at` integer,
	`insights_json` text NOT NULL,
	`generated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `comment_insights_generated_at_idx` ON `comment_insights` (`generated_at`);--> statement-breakpoint
CREATE TABLE `connector_comment_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`adapter_version` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`trigger` text DEFAULT 'manual' NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`comment_count` integer DEFAULT 0 NOT NULL,
	`error_kind` text,
	`error_message` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `connector_comment_batches_platform_started_idx` ON `connector_comment_batches` (`platform`,`started_at`);--> statement-breakpoint
CREATE INDEX `connector_comment_batches_started_idx` ON `connector_comment_batches` (`started_at`);--> statement-breakpoint
CREATE TABLE `connector_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`comment_key` text NOT NULL,
	`platform` text NOT NULL,
	`work_external_id` text NOT NULL,
	`work_title` text NOT NULL,
	`comment_id` text NOT NULL,
	`author_name` text NOT NULL,
	`content` text NOT NULL,
	`like_count` integer,
	`reply_count` integer,
	`commented_at` integer,
	`content_project_id` text,
	`batch_id` text,
	`raw_json` text,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`content_project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`batch_id`) REFERENCES `connector_comment_batches`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `connector_comments_comment_key_idx` ON `connector_comments` (`comment_key`);--> statement-breakpoint
CREATE INDEX `connector_comments_platform_synced_idx` ON `connector_comments` (`platform`,`synced_at`);--> statement-breakpoint
CREATE INDEX `connector_comments_project_idx` ON `connector_comments` (`content_project_id`);--> statement-breakpoint
CREATE INDEX `connector_comments_work_idx` ON `connector_comments` (`platform`,`work_external_id`);