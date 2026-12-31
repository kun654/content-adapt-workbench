import { z } from "zod";
import { SKILL_APPLIES_TO_VALUES, type SkillSnapshot } from "./types";

export class SkillValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SkillValidationError";
  }
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;
const TOOL_NAME_PATTERN = /^[a-z0-9_]{1,80}$/;

const skillSnapshotSchema = z.object({
  slug: z
    .string({ error: "缺少技能标识（slug）" })
    .trim()
    .regex(SLUG_PATTERN, { error: "技能标识只能包含小写字母、数字和连字符，长度 2–64" }),
  name: z
    .string({ error: "缺少技能名称" })
    .trim()
    .min(1, { error: "技能名称不能为空" })
    .max(80, { error: "技能名称不能超过 80 字" }),
  description: z
    .string()
    .trim()
    .max(300, { error: "技能描述不能超过 300 字" })
    .default(""),
  body: z
    .string({ error: "缺少技能正文" })
    .trim()
    .min(1, { error: "技能正文不能为空" })
    .max(8000, { error: "技能正文不能超过 8000 字" }),
  appliesTo: z
    .array(z.enum(SKILL_APPLIES_TO_VALUES, { error: "适用场景或平台不合法" }))
    .min(1, { error: "至少选择一个适用场景或平台" })
    .max(20, { error: "适用场景或平台过多" }),
  tools: z
    .array(z.string().regex(TOOL_NAME_PATTERN, { error: "工具提示名称不合法" }))
    .max(20, { error: "工具提示不能超过 20 个" })
    .nullable(),
});

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseListValue(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((item) => unquote(item)).filter(Boolean);
  }
  return [unquote(trimmed)];
}

function parseFrontmatter(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colon = trimmed.indexOf(":");
    if (colon <= 0) {
      throw new SkillValidationError(`技能 frontmatter 行格式无效：${trimmed}`);
    }
    const key = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    result[key] = value;
  }
  return result;
}

export function validateSkillSnapshot(input: unknown): SkillSnapshot {
  const parsed = skillSnapshotSchema.safeParse(input);
  if (!parsed.success) {
    throw new SkillValidationError(
      parsed.error.issues[0]?.message ?? "技能内容不合法。",
    );
  }
  return {
    ...parsed.data,
    appliesTo: [...new Set(parsed.data.appliesTo)],
    tools: parsed.data.tools && parsed.data.tools.length > 0 ? [...new Set(parsed.data.tools)] : null,
  };
}

export function parseSkillMarkdown(source: string): SkillSnapshot {
  const normalized = source.replace(/^\uFEFF/, "");
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    throw new SkillValidationError("技能文件缺少 frontmatter（--- ... ---）。");
  }
  const fields = parseFrontmatter(match[1]);
  const toolsRaw = fields.tools;
  return validateSkillSnapshot({
    slug: fields.slug ?? "",
    name: fields.name ?? "",
    description: fields.description ?? "",
    body: match[2],
    appliesTo: fields.applies_to ? parseListValue(fields.applies_to) : [],
    tools: toolsRaw === undefined ? null : parseListValue(toolsRaw),
  });
}

export type ImportedSkill = {
  snapshot: SkillSnapshot;
  triggerText: string;
};

/** 解析导入的 .md 技能文件：frontmatter 至少含 name，其余给出安全默认值。 */
export function parseSkillImport(
  source: string,
  fallback: { slug: string; name: string },
): ImportedSkill {
  const normalized = source.replace(/^﻿/, "");
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    throw new SkillValidationError("技能文件缺少 frontmatter（--- ... ---）。");
  }
  const fields = parseFrontmatter(match[1]);
  const toolsRaw = fields.tools;
  const snapshot = validateSkillSnapshot({
    slug: fields.slug || fallback.slug,
    name: fields.name || fallback.name,
    description: fields.description ?? "",
    body: match[2],
    appliesTo: fields.applies_to ? parseListValue(fields.applies_to) : ["chat"],
    tools: toolsRaw === undefined ? null : parseListValue(toolsRaw),
  });
  const triggerText = (fields.trigger ?? fields.trigger_text ?? "").trim().slice(0, 120);
  return { snapshot, triggerText };
}
