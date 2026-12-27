CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`size` integer NOT NULL,
	`storage_path` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `assets_project_order_idx` ON `assets` (`project_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `platform_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`platform` text NOT NULL,
	`title_candidates` text NOT NULL,
	`selected_title_index` integer DEFAULT 0 NOT NULL,
	`body` text NOT NULL,
	`tags` text NOT NULL,
	`intro` text NOT NULL,
	`cover_text` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`batch` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_variants_project_platform_idx` ON `platform_variants` (`project_id`,`platform`);--> statement-breakpoint
CREATE INDEX `platform_variants_project_idx` ON `platform_variants` (`project_id`);--> statement-breakpoint
CREATE TABLE `publish_packs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`version` integer NOT NULL,
	`content_json` text NOT NULL,
	`assets_json` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `publish_packs_project_version_idx` ON `publish_packs` (`project_id`,`version`);--> statement-breakpoint
CREATE INDEX `publish_packs_project_created_idx` ON `publish_packs` (`project_id`,`created_at`);