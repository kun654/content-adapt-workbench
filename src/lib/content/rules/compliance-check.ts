import type {
  ComplianceCheckReport,
  ComplianceFieldKey,
  ComplianceHit,
  ComplianceReminder,
  ComplianceRiskLevel,
  ComplianceRule,
  VariantSpecFields,
} from "./types";

export const COMPLIANCE_DISCLAIMER =
  "以上为规则预检结果，仅供参考，不是法律意见，也不承诺内容不会被处置。";

const RISK_RANK: Record<ComplianceRiskLevel, number> = { high: 0, medium: 1, low: 2 };

const FIELD_RANK: Record<ComplianceFieldKey, number> = {
  title: 0,
  body: 1,
  tags: 2,
  intro: 3,
  coverText: 4,
};

type ScanField = {
  field: ComplianceFieldKey;
  fieldLabel: string;
  text: string;
};

function buildScanFields(fields: VariantSpecFields): ScanField[] {
  return [
    { field: "title", fieldLabel: "选定标题", text: fields.title },
    { field: "body", fieldLabel: "正文/口播稿", text: fields.body },
    ...fields.tags.map((tag, index) => ({
      field: "tags" as const,
      fieldLabel: `标签 ${index + 1}`,
      text: tag,
    })),
    { field: "intro", fieldLabel: "简介", text: fields.intro },
    { field: "coverText", fieldLabel: "封面文案", text: fields.coverText },
  ];
}

function appliesToPlatform(rule: ComplianceRule, platform: string): boolean {
  return rule.platforms.length === 0 || rule.platforms.includes(platform);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectMatches(text: string, pattern: RegExp): RegExpExecArray[] {
  const matches: RegExpExecArray[] = [];
  pattern.lastIndex = 0;
  let match = pattern.exec(text);
  while (match !== null) {
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
    } else {
      matches.push(match);
    }
    match = pattern.exec(text);
  }
  return matches;
}

function createMatcher(rule: ComplianceRule): RegExp | null {
  if (rule.matchType === "terms") {
    const terms = rule.terms
      .map((term) => term.trim())
      .filter((term) => term.length > 0)
      .sort((a, b) => Array.from(b).length - Array.from(a).length);
    if (terms.length === 0) {
      return null;
    }
    return new RegExp(terms.map(escapeRegExp).join("|"), "gi");
  }
  if (rule.matchType === "regex") {
    if (!rule.pattern) {
      return null;
    }
    try {
      return new RegExp(rule.pattern, "gi");
    } catch {
      return null;
    }
  }
  return null;
}

function toHit(
  rule: ComplianceRule,
  scanField: ScanField,
  match: RegExpExecArray,
): ComplianceHit {
  return {
    ruleId: rule.id,
    ruleKey: rule.ruleKey,
    category: rule.category,
    ruleTitle: rule.title,
    riskLevel: rule.riskLevel,
    field: scanField.field,
    fieldLabel: scanField.fieldLabel,
    matchedText: match[0],
    position: match.index,
    end: match.index + match[0].length,
    suggestion: rule.suggestion,
    source: rule.source,
    verified: rule.verified,
    updatedAt: rule.updatedAt,
  };
}

function toReminder(rule: ComplianceRule): ComplianceReminder {
  return {
    ruleId: rule.id,
    ruleKey: rule.ruleKey,
    category: rule.category,
    title: rule.title,
    riskLevel: rule.riskLevel,
    message: rule.suggestion,
    source: rule.source,
    verified: rule.verified,
    updatedAt: rule.updatedAt,
  };
}

export function evaluateCompliance(
  fields: VariantSpecFields,
  rules: ComplianceRule[],
  platform: string,
): ComplianceCheckReport {
  const scanFields = buildScanFields(fields);
  const hits: ComplianceHit[] = [];
  const reminders: ComplianceReminder[] = [];

  for (const rule of rules) {
    if (!appliesToPlatform(rule, platform)) {
      continue;
    }
    if (rule.matchType === "reminder") {
      reminders.push(toReminder(rule));
      continue;
    }
    const matcher = createMatcher(rule);
    if (!matcher) {
      continue;
    }
    for (const scanField of scanFields) {
      for (const match of collectMatches(scanField.text, matcher)) {
        hits.push(toHit(rule, scanField, match));
      }
    }
  }

  hits.sort(
    (a, b) =>
      RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel] ||
      FIELD_RANK[a.field] - FIELD_RANK[b.field] ||
      a.fieldLabel.localeCompare(b.fieldLabel, "zh-CN") ||
      a.position - b.position ||
      a.ruleKey.localeCompare(b.ruleKey),
  );

  reminders.sort(
    (a, b) =>
      RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel] ||
      a.ruleKey.localeCompare(b.ruleKey),
  );

  return {
    platform,
    hits,
    reminders,
    highRiskCount: hits.filter((hit) => hit.riskLevel === "high").length,
    disclaimer: COMPLIANCE_DISCLAIMER,
  };
}
