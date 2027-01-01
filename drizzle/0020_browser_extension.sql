CREATE TABLE `extension_devices` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`extension_version` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_seen_at` integer,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `extension_devices_hash_idx` ON `extension_devices` (`token_hash`);--> statement-breakpoint
CREATE TABLE `extension_pairing_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `extension_pairing_codes_hash_idx` ON `extension_pairing_codes` (`code_hash`);--> statement-breakpoint
CREATE INDEX `extension_pairing_codes_expires_idx` ON `extension_pairing_codes` (`expires_at`);--> statement-breakpoint
CREATE TABLE `publish_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`platform` text NOT NULL,
	`media_kind` text NOT NULL,
	`mode` text NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`calendar_entry_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`error_kind` text,
	`error_message` text,
	`result_url` text,
	`external_id` text,
	`steps_json` text NOT NULL,
	`device_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`started_at` integer,
	`last_heartbeat_at` integer,
	`submitted_at` integer,
	`finished_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`calendar_entry_id`) REFERENCES `calendar_entries`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`device_id`) REFERENCES `extension_devices`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `publish_jobs_project_idx` ON `publish_jobs` (`project_id`);--> statement-breakpoint
CREATE INDEX `publish_jobs_status_created_idx` ON `publish_jobs` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `publish_jobs_calendar_entry_idx` ON `publish_jobs` (`calendar_entry_id`);--> statement-breakpoint
CREATE INDEX `publish_jobs_project_platform_idx` ON `publish_jobs` (`project_id`,`platform`);