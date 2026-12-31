import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { complianceRules, platformRuleProfiles } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { isPlatformId } from "../platforms";
import {
  ContentNotFoundError,
  ContentValidationError,
  getVariant,
  saveGeneratedVariant,
  saveVariant,
  type PlatformVariant,
} from "../service";
import {
  selectedTitleOf,
  toVariantFieldErrors,
  variantInputSchema,
} from "../validation";
import { evaluateCompliance } from "./compliance-check";
import {
  COMPLIANCE_RULES_SEED,
  PLATFORM_RULE_PROFILES_SEED,
} from "./seed";
import { evaluateSpecRules, getHardLimitViolations } from "./spec-check";
import type {
  ComplianceCheckReport,
  ComplianceRule,
  PlatformRuleProfile,
  SpecCheckReport,
  SpecCheckResult,
  SpecField,
  VariantCheckReport,
  VariantSpecFields,
} from "./types";

const projectIdSchema = z.uuid();

const SPEC_FIELD_ORDER: SpecField[] = ["title", "body", "tags", "tag", "intro", "coverText"];

export class ContentHardLimitError extends Error {
  readonly violations: SpecCheckResult[];

  constructor(violations: SpecCheckResult[]) {
    const reasons = violations
      .map((violation) => `${violation.label}当前 ${violation.current}、上限 ${violation.limit}`)
      .join("；");
    super(`存在硬性规格超限，无法保存：${reasons}`);
    this.violations = violations;
  }
}

function sortPlatformRules(rules: PlatformRuleProfile[]): PlatformRuleProfile[] {
  return [...rules].sort(
    (a, b) =>
      SPEC_FIELD_ORDER.indexOf(a.field) - SPEC_FIELD_ORDER.indexOf(b.field) ||
      a.metric.localeCompare(b.metric) ||
      a.id.localeCompare(b.id),
  );
}

export async function ensureRuleSeeds(): Promise<void> {
  const db = await getDb();
  await db.insert(platformRuleProfiles).values(PLATFORM_RULE_PROFILES_SEED).onConflictDoNothing();
  await db.insert(complianceRules).values(COMPLIANCE_RULES_SEED).onConflictDoNothing();
}

async function queryPlatformRules(platform: string): Promise<PlatformRuleProfile[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(platformRuleProfiles)
    .where(eq(platformRuleProfiles.platform, platform));
  return sortPlatformRules(rows);
}

async function queryComplianceRules(): Promise<ComplianceRule[]> {
  const db = await getDb();
  const rows = await db.select().from(complianceRules);
  return [...rows].sort((a, b) => a.id.localeCompare(b.id));
}

export async function listPlatformRules(platform: string): Promise<PlatformRuleProfile[]> {
  await ensureRuleSeeds();
  if (!isPlatformId(platform)) {
    return [];
  }
  return queryPlatformRules(platform);
}

export async function listComplianceRules(): Promise<ComplianceRule[]> {
  await ensureRuleSeeds();
  return queryComplianceRules();
}

export function specFieldsFromVariant(variant: {
  titleCandidates: string[];
  selectedTitleIndex: number;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
}): VariantSpecFields {
  return {
    title: selectedTitleOf(variant),
    body: variant.body,
    tags: variant.tags,
    intro: variant.intro,
    coverText: variant.coverText,
  };
}

async function loadVariantForCheck(projectId: string, platform: string): Promise<PlatformVariant> {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new ContentNotFoundError("项目不存在");
  }
  if (!isPlatformId(platform)) {
    throw new ContentValidationError({ platform: "不支持的平台" });
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new ContentNotFoundError("项目不存在");
  }
  const variant = await getVariant(projectId, platform);
  if (!variant) {
    throw new ContentNotFoundError("各平台内容不存在，请先初始化");
  }
  return variant;
}

export async function checkVariantSpec(
  projectId: string,
  platform: string,
): Promise<SpecCheckReport> {
  const variant = await loadVariantForCheck(projectId, platform);
  await ensureRuleSeeds();
  const rules = await queryPlatformRules(platform);
  return evaluateSpecRules(specFieldsFromVariant(variant), rules, platform);
}

export async function checkVariantCompliance(
  projectId: string,
  platform: string,
): Promise<ComplianceCheckReport> {
  const variant = await loadVariantForCheck(projectId, platform);
  await ensureRuleSeeds();
  const rules = await queryComplianceRules();
  return evaluateCompliance(specFieldsFromVariant(variant), rules, platform);
}

export async function checkVariant(
  projectId: string,
  platform: string,
): Promise<VariantCheckReport> {
  const variant = await loadVariantForCheck(projectId, platform);
  await ensureRuleSeeds();
  const [platformRules, rules] = await Promise.all([
    queryPlatformRules(platform),
    queryComplianceRules(),
  ]);
  const fields = specFieldsFromVariant(variant);
  return {
    spec: evaluateSpecRules(fields, platformRules, platform),
    compliance: evaluateCompliance(fields, rules, platform),
  };
}

export async function saveGeneratedVariantWithSpecCheck(
  projectId: string,
  platform: string,
  input: unknown,
): Promise<PlatformVariant> {
  if (!isPlatformId(platform)) {
    throw new ContentValidationError({ platform: "不支持的平台" });
  }
  const parsed = variantInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContentValidationError(toVariantFieldErrors(parsed.error));
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new ContentNotFoundError("项目不存在");
  }
  await ensureRuleSeeds();
  const rules = await queryPlatformRules(platform);
  const report = evaluateSpecRules(specFieldsFromVariant(parsed.data), rules, platform);
  const violations = getHardLimitViolations(report);
  if (violations.length > 0) {
    throw new ContentHardLimitError(violations);
  }
  return saveGeneratedVariant(projectId, platform, parsed.data);
}

// 保存前检查：存在硬上限超限时拦截保存并给出原因；软建议只提示不拦截。
export async function saveVariantWithSpecCheck(
  projectId: string,
  platform: string,
  input: unknown,
  rulesOverride?: PlatformRuleProfile[],
): Promise<PlatformVariant> {
  if (!isPlatformId(platform)) {
    throw new ContentValidationError({ platform: "不支持的平台" });
  }
  const parsed = variantInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContentValidationError(toVariantFieldErrors(parsed.error));
  }
  const existing = await getVariant(projectId, platform);
  if (!existing) {
    throw new ContentNotFoundError("各平台内容不存在，请先初始化");
  }
  let rules: PlatformRuleProfile[];
  if (rulesOverride) {
    rules = rulesOverride;
  } else {
    await ensureRuleSeeds();
    rules = await queryPlatformRules(platform);
  }
  const fields = specFieldsFromVariant(parsed.data);
  const report = evaluateSpecRules(fields, rules, platform);
  const violations = getHardLimitViolations(report);
  if (violations.length > 0) {
    throw new ContentHardLimitError(violations);
  }
  return saveVariant(projectId, platform, parsed.data);
}
