CREATE TABLE `connector_pairing_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `connector_pairing_codes_hash_idx` ON `connector_pairing_codes` (`code_hash`);--> statement-breakpoint
CREATE INDEX `connector_pairing_codes_expires_idx` ON `connector_pairing_codes` (`expires_at`);--> statement-breakpoint
CREATE TABLE `connector_sync_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`adapter_version` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`trigger` text DEFAULT 'manual' NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`record_count` integer DEFAULT 0 NOT NULL,
	`error_kind` text,
	`error_message` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `connector_sync_batches_platform_started_idx` ON `connector_sync_batches` (`platform`,`started_at`);--> statement-breakpoint
CREATE INDEX `connector_sync_batches_started_idx` ON `connector_sync_batches` (`started_at`);--> statement-breakpoint
CREATE TABLE `connector_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_used_at` integer,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `connector_tokens_hash_idx` ON `connector_tokens` (`token_hash`);--> statement-breakpoint
CREATE TABLE `traffic_records` (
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
	`follower_delta` integer DEFAULT 0 NOT NULL,
	`source` text NOT NULL,
	`batch_id` text,
	`raw_json` text,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`content_project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`batch_id`) REFERENCES `connector_sync_batches`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `traffic_records_record_key_idx` ON `traffic_records` (`record_key`);--> statement-breakpoint
CREATE INDEX `traffic_records_platform_date_idx` ON `traffic_records` (`platform`,`stat_date`);--> statement-breakpoint
CREATE INDEX `traffic_records_project_idx` ON `traffic_records` (`content_project_id`);--> statement-breakpoint
CREATE INDEX `traffic_records_batch_idx` ON `traffic_records` (`batch_id`);