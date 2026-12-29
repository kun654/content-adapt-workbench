CREATE TABLE `memory_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`scope` text NOT NULL,
	`kind` text NOT NULL,
	`content` text NOT NULL,
	`structured_json` text,
	`source` text NOT NULL,
	`source_ref` text NOT NULL,
	`confidence` real DEFAULT 0.5 NOT NULL,
	`importance` integer DEFAULT 3 NOT NULL,
	`expires_at` integer,
	`revision` integer DEFAULT 1 NOT NULL,
	`embedding_json` text,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `memory_entries_scope_idx` ON `memory_entries` (`scope`);--> statement-breakpoint
CREATE INDEX `memory_entries_kind_idx` ON `memory_entries` (`kind`);--> statement-breakpoint
CREATE INDEX `memory_entries_deleted_at_idx` ON `memory_entries` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `memory_entries_project_idx` ON `memory_entries` (`project_id`);--> statement-breakpoint
CREATE INDEX `memory_entries_source_idx` ON `memory_entries` (`source`);--> statement-breakpoint
CREATE TABLE `memory_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`memory_id` text NOT NULL,
	`revision` integer NOT NULL,
	`action` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`content_hash` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`changed_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`memory_id`) REFERENCES `memory_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memory_versions_idempotency_key_idx` ON `memory_versions` (`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `memory_versions_memory_revision_idx` ON `memory_versions` (`memory_id`,`revision`);--> statement-breakpoint
CREATE INDEX `memory_versions_memory_idx` ON `memory_versions` (`memory_id`);--> statement-breakpoint
CREATE TABLE `style_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`tone` text DEFAULT '' NOT NULL,
	`length_preference` text DEFAULT 'medium' NOT NULL,
	`emoji_usage` text DEFAULT 'sparing' NOT NULL,
	`tag_count` integer,
	`common_phrases_json` text DEFAULT '[]' NOT NULL,
	`banned_words_json` text DEFAULT '[]' NOT NULL,
	`learn_from_edits` integer DEFAULT false NOT NULL,
	`auto_memory_enabled` integer DEFAULT true NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE VIRTUAL TABLE `memory_fts` USING fts5(
	`memory_id` UNINDEXED,
	`content`,
	tokenize='trigram'
);
