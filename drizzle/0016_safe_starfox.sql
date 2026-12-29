PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_usage_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`prompt_tokens` integer DEFAULT 0 NOT NULL,
	`completion_tokens` integer DEFAULT 0 NOT NULL,
	`cost_micros` integer,
	`cost_status` text DEFAULT 'unpriced' NOT NULL,
	`admission_wait_ms` integer DEFAULT 0 NOT NULL,
	`provider_latency_ms` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `agent_runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_usage_ledger`("id", "run_id", "provider", "model", "prompt_tokens", "completion_tokens", "cost_micros", "cost_status", "admission_wait_ms", "provider_latency_ms", "created_at") SELECT "id", "run_id", "provider", "model", "prompt_tokens", "completion_tokens", NULL, 'unpriced', 0, 0, "created_at" FROM `usage_ledger`;--> statement-breakpoint
DROP TABLE `usage_ledger`;--> statement-breakpoint
ALTER TABLE `__new_usage_ledger` RENAME TO `usage_ledger`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `usage_ledger_run_idx` ON `usage_ledger` (`run_id`);--> statement-breakpoint
CREATE INDEX `usage_ledger_created_idx` ON `usage_ledger` (`created_at`);