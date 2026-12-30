PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`input` text NOT NULL,
	`strategy` text DEFAULT 'grounded_agent_loop' NOT NULL,
	`permission_mode` text DEFAULT 'ask' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`prompt_plan_json` text,
	`checkpoint_json` text,
	`model` text,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cost_micros` integer DEFAULT 0 NOT NULL,
	`error_kind` text,
	`error_message` text,
	`lease_owner` text,
	`lease_expires_at` integer,
	`started_at` integer,
	`finished_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `content_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_agent_runs`("id", "project_id", "input", "strategy", "permission_mode", "status", "prompt_plan_json", "checkpoint_json", "model", "input_tokens", "output_tokens", "cost_micros", "error_kind", "error_message", "lease_owner", "lease_expires_at", "started_at", "finished_at", "created_at", "updated_at") SELECT "id", "project_id", "input", "strategy", "permission_mode", "status", "prompt_plan_json", "checkpoint_json", "model", "input_tokens", "output_tokens", "cost_micros", "error_kind", "error_message", "lease_owner", "lease_expires_at", "started_at", "finished_at", "created_at", "updated_at" FROM `agent_runs`;--> statement-breakpoint
DROP TABLE `agent_runs`;--> statement-breakpoint
ALTER TABLE `__new_agent_runs` RENAME TO `agent_runs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `agent_runs_project_idx` ON `agent_runs` (`project_id`);--> statement-breakpoint
CREATE INDEX `agent_runs_status_idx` ON `agent_runs` (`status`);--> statement-breakpoint
CREATE INDEX `agent_runs_created_idx` ON `agent_runs` (`created_at`);