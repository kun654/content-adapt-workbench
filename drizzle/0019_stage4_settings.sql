CREATE TABLE `model_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text DEFAULT 'demo' NOT NULL,
	`model_name` text DEFAULT 'workbench-preview' NOT NULL,
	`base_url` text DEFAULT '' NOT NULL,
	`api_key` text DEFAULT '' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workbench_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`assistant_show_points` integer DEFAULT true NOT NULL,
	`assistant_attach_project` integer DEFAULT true NOT NULL,
	`assistant_confirm_publish` integer DEFAULT true NOT NULL,
	`sync_mode` text DEFAULT 'daily' NOT NULL,
	`sync_times_json` text NOT NULL,
	`sync_interval_hours` integer DEFAULT 4 NOT NULL,
	`sync_scope_content` integer DEFAULT true NOT NULL,
	`sync_scope_followers` integer DEFAULT true NOT NULL,
	`sync_scope_comments` integer DEFAULT false NOT NULL,
	`export_content` integer DEFAULT true NOT NULL,
	`export_schedule` integer DEFAULT true NOT NULL,
	`export_data` integer DEFAULT true NOT NULL,
	`export_prefs` integer DEFAULT false NOT NULL,
	`auto_backup` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `data_sources` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `skills` ADD `trigger_text` text DEFAULT '' NOT NULL;