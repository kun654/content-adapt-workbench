CREATE TABLE `compliance_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`rule_key` text NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`match_type` text NOT NULL,
	`terms_json` text NOT NULL,
	`pattern` text,
	`risk_level` text NOT NULL,
	`suggestion` text NOT NULL,
	`source` text NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`platforms_json` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `compliance_rules_rule_key_idx` ON `compliance_rules` (`rule_key`);--> statement-breakpoint
CREATE INDEX `compliance_rules_category_idx` ON `compliance_rules` (`category`);--> statement-breakpoint
CREATE TABLE `platform_rule_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`field` text NOT NULL,
	`label` text NOT NULL,
	`metric` text NOT NULL,
	`threshold` integer NOT NULL,
	`level` text NOT NULL,
	`source` text NOT NULL,
	`note` text NOT NULL,
	`verified` integer DEFAULT false NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_rule_profiles_platform_field_metric_idx` ON `platform_rule_profiles` (`platform`,`field`,`metric`);--> statement-breakpoint
CREATE INDEX `platform_rule_profiles_platform_idx` ON `platform_rule_profiles` (`platform`);