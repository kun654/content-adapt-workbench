CREATE TABLE `project_review_advice` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`narrative` text NOT NULL,
	`suggestions_json` text NOT NULL,
	`model` text NOT NULL,
	`generated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_review_advice_project_idx` ON `project_review_advice` (`project_id`);