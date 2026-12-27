import type {
  PlatformRuleProfile,
  RuleLevel,
  SpecCheckReport,
  SpecCheckResult,
  SpecCheckStatus,
  VariantSpecFields,
} from "./types";

export const SPEC_CHECK_ADVICE =
  "未核实或来源缺失的限制一律按软建议处理；以平台发布页实际提示为准。";

function charLength(text: string): number {
  return Array.from(text).length;
}

function currentValue(fields: VariantSpecFields, rule: PlatformRuleProfile): number {
  if (rule.field === "tags") {
    if (rule.metric === "max_count") {
      return fields.tags.length;
    }
    return fields.tags.reduce((sum, tag) => sum + charLength(tag), 0);
  }
  if (rule.field === "tag") {
    return fields.tags.reduce((max, tag) => Math.max(max, charLength(tag)), 0);
  }
  const text = fields[rule.field];
  return rule.metric === "max_length" ? charLength(text) : 0;
}

function effectiveLevel(rule: PlatformRuleProfile): RuleLevel {
  // 未核实或来源缺失的规则即使配置为 hard，也必须降级为 soft。
  return rule.level === "hard" && rule.verified && rule.source.trim().length > 0 ? "hard" : "soft";
}

function unitOf(rule: PlatformRuleProfile): string {
  return rule.metric === "max_length" ? "字" : "个";
}

function buildResult(fields: VariantSpecFields, rule: PlatformRuleProfile): SpecCheckResult {
  const level = effectiveLevel(rule);
  const current = currentValue(fields, rule);
  const exceeded = current > rule.threshold;
  const status: SpecCheckStatus = exceeded ? (level === "hard" ? "exceeded" : "warning") : "pass";
  const unit = unitOf(rule);
  let message: string;
  if (status === "pass") {
    message = `符合${level === "hard" ? "硬性" : "软建议"}上限（当前 ${current} ${unit} / 上限 ${rule.threshold} ${unit}）。`;
  } else if (status === "warning") {
    message = `超出软建议上限（当前 ${current} ${unit} / 上限 ${rule.threshold} ${unit}），建议调整；以平台发布页实际提示为准。`;
  } else {
    message = `超出硬性上限（当前 ${current} ${unit} / 上限 ${rule.threshold} ${unit}），保存已被拦截，请精简后再保存。`;
  }
  return {
    ruleId: rule.id,
    field: rule.field,
    label: rule.label,
    metric: rule.metric,
    current,
    limit: rule.threshold,
    level,
    status,
    message,
    verified: rule.verified,
    source: rule.source,
    note: rule.note,
    updatedAt: rule.updatedAt,
  };
}

export function evaluateSpecRules(
  fields: VariantSpecFields,
  rules: PlatformRuleProfile[],
  platform: string,
): SpecCheckReport {
  const results = rules.map((rule) => buildResult(fields, rule));
  return {
    platform,
    results,
    hardCount: results.filter((result) => result.status === "exceeded").length,
    warningCount: results.filter((result) => result.status === "warning").length,
    passedCount: results.filter((result) => result.status === "pass").length,
    hasRules: results.length > 0,
    advice: SPEC_CHECK_ADVICE,
  };
}

export function getHardLimitViolations(report: SpecCheckReport): SpecCheckResult[] {
  return report.results.filter((result) => result.level === "hard" && result.status === "exceeded");
}
