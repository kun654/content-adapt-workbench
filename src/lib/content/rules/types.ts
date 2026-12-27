export type RuleLevel = "hard" | "soft";

export type SpecMetric = "max_length" | "max_count";

export type SpecField = "title" | "body" | "tags" | "tag" | "intro" | "coverText";

export type PlatformRuleProfile = {
  id: string;
  platform: string;
  field: SpecField;
  label: string;
  metric: SpecMetric;
  threshold: number;
  level: RuleLevel;
  source: string;
  note: string;
  verified: boolean;
  updatedAt: Date;
};

export type VariantSpecFields = {
  title: string;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
};

export type SpecCheckStatus = "pass" | "warning" | "exceeded";

export type SpecCheckResult = {
  ruleId: string;
  field: SpecField;
  label: string;
  metric: SpecMetric;
  current: number;
  limit: number;
  level: RuleLevel;
  status: SpecCheckStatus;
  message: string;
  verified: boolean;
  source: string;
  note: string;
  updatedAt: Date;
};

export type SpecCheckReport = {
  platform: string;
  results: SpecCheckResult[];
  hardCount: number;
  warningCount: number;
  passedCount: number;
  hasRules: boolean;
  advice: string;
};

export type ComplianceMatchType = "terms" | "regex" | "reminder";

export type ComplianceRiskLevel = "high" | "medium" | "low";

export type ComplianceCategory =
  | "prohibited"
  | "ad_law"
  | "contact"
  | "ai_label"
  | "copyright";

export type ComplianceRule = {
  id: string;
  ruleKey: string;
  category: ComplianceCategory;
  title: string;
  matchType: ComplianceMatchType;
  terms: string[];
  pattern: string | null;
  riskLevel: ComplianceRiskLevel;
  suggestion: string;
  source: string;
  verified: boolean;
  platforms: string[];
  updatedAt: Date;
};

export type ComplianceFieldKey = "title" | "body" | "tags" | "intro" | "coverText";

export type ComplianceHit = {
  ruleId: string;
  ruleKey: string;
  category: ComplianceCategory;
  ruleTitle: string;
  riskLevel: ComplianceRiskLevel;
  field: ComplianceFieldKey;
  fieldLabel: string;
  matchedText: string;
  position: number;
  end: number;
  suggestion: string;
  source: string;
  verified: boolean;
  updatedAt: Date;
};

export type ComplianceReminder = {
  ruleId: string;
  ruleKey: string;
  category: ComplianceCategory;
  title: string;
  riskLevel: ComplianceRiskLevel;
  message: string;
  source: string;
  verified: boolean;
  updatedAt: Date;
};

export type ComplianceCheckReport = {
  platform: string;
  hits: ComplianceHit[];
  reminders: ComplianceReminder[];
  highRiskCount: number;
  disclaimer: string;
};

export type VariantCheckReport = {
  spec: SpecCheckReport;
  compliance: ComplianceCheckReport;
};
