import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { isSqliteUniqueError } from "@/lib/db/errors";
import {
  platformVariants,
  skillVersions,
  skills,
} from "@/lib/db/schema";
import {
  parseSkillImport,
  parseSkillMarkdown,
  SkillValidationError,
  validateSkillSnapshot,
} from "./parse";
import {
  SKILL_APPLIES_TO_VALUES,
  SKILL_PLATFORMS,
  SKILL_SCENARIOS,
  type ResolvedSkill,
  type Skill,
  type SkillSnapshot,
  type SkillVersion,
} from "./types";

export class SkillError extends Error {
  readonly code: "validation_error" | "conflict" | "not_found" | "forbidden";

  constructor(code: "validation_error" | "conflict" | "not_found" | "forbidden", message: string) {
    super(message);
    this.name = "SkillError";
    this.code = code;
  }
}

type SkillRow = typeof skills.$inferSelect;
type SkillVersionRow = typeof skillVersions.$inferSelect;

function toSkill(row: SkillRow): Skill {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    body: row.body,
    appliesTo: row.appliesToJson,
    tools: row.toolsJson ?? null,
    triggerText: row.triggerText,
    enabled: row.enabled,
    version: row.version,
    builtin: row.builtin,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toSkillVersion(row: SkillVersionRow): SkillVersion {
  return {
    id: row.id,
    skillId: row.skillId,
    version: row.version,
    snapshot: row.snapshotJson,
    createdAt: row.createdAt,
  };
}

function snapshotOf(row: Pick<SkillRow, "slug" | "name" | "description" | "body" | "appliesToJson" | "toolsJson">): SkillSnapshot {
  return {
    slug: row.slug,
    name: row.name,
    description: row.description,
    body: row.body,
    appliesTo: row.appliesToJson,
    tools: row.toolsJson ?? null,
  };
}

function defaultBuiltinDir(): string {
  return path.join(process.cwd(), "skills");
}

/**
 * 幂等同步内置技能：仅插入缺失的 slug，绝不覆盖已有技能（用户停用/自定义修改保留）。
 */
export function ensureBuiltinSkills(
  db: Database,
  options: { dir?: string; now?: Date } = {},
): Skill[] {
  const dir = options.dir ?? defaultBuiltinDir();
  const now = options.now ?? new Date();
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort();
  const inserted: Skill[] = [];
  for (const file of files) {
    const source = fs.readFileSync(path.join(dir, file), "utf8");
    const snapshot = parseSkillMarkdown(source);
    const existing = db.select().from(skills).where(eq(skills.slug, snapshot.slug)).get();
    if (existing) continue;
    const id = randomUUID();
    db.transaction(
      (tx) => {
        tx.insert(skills)
          .values({
            id,
            slug: snapshot.slug,
            name: snapshot.name,
            description: snapshot.description,
            body: snapshot.body,
            appliesToJson: snapshot.appliesTo,
            toolsJson: snapshot.tools,
            enabled: true,
            version: 1,
            builtin: true,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        tx.insert(skillVersions)
          .values({
            id: randomUUID(),
            skillId: id,
            version: 1,
            snapshotJson: snapshot,
            createdAt: now,
          })
          .run();
      },
      { behavior: "immediate" },
    );
    const row = db.select().from(skills).where(eq(skills.id, id)).get();
    if (row) inserted.push(toSkill(row));
  }
  return inserted;
}

export function listSkills(db: Database): Skill[] {
  ensureBuiltinSkills(db);
  return db
    .select()
    .from(skills)
    .orderBy(desc(skills.builtin), asc(skills.slug))
    .all()
    .map(toSkill);
}

export function getSkill(db: Database, skillId: string): Skill | null {
  const row = db.select().from(skills).where(eq(skills.id, skillId)).get();
  return row ? toSkill(row) : null;
}

export function listSkillVersions(db: Database, skillId: string, limit = 10): SkillVersion[] {
  return db
    .select()
    .from(skillVersions)
    .where(eq(skillVersions.skillId, skillId))
    .orderBy(desc(skillVersions.version))
    .limit(limit)
    .all()
    .map(toSkillVersion);
}

const customSkillSchema = z.object({
  slug: z
    .string()
    .trim()
    .optional()
    .or(z.literal("")),
  name: z
    .string({ error: "缺少技能名称" })
    .trim()
    .min(1, { error: "技能名称不能为空" })
    .max(80, { error: "技能名称不能超过 80 字" }),
  description: z.string().trim().max(300, { error: "技能描述不能超过 300 字" }).default(""),
  body: z
    .string({ error: "缺少技能正文" })
    .trim()
    .min(1, { error: "技能正文不能为空" })
    .max(8000, { error: "技能正文不能超过 8000 字" }),
  appliesTo: z
    .array(z.enum(SKILL_APPLIES_TO_VALUES, { error: "适用场景或平台不合法" }))
    .min(1, { error: "至少选择一个适用场景或平台" }),
  tools: z
    .array(z.string().trim().regex(/^[a-z0-9_]{1,80}$/, { error: "工具提示名称不合法" }))
    .max(20, { error: "工具提示不能超过 20 个" })
    .nullable()
    .optional(),
  triggerText: z.string().trim().max(120, { error: "触发条件不能超过 120 字" }).optional(),
});

export type CustomSkillInput = z.input<typeof customSkillSchema>;

function normalizeCustomSkillWithTrigger(raw: unknown): {
  snapshot: SkillSnapshot;
  triggerText: string;
} {
  const parsed = customSkillSchema.safeParse(raw);
  if (!parsed.success) {
    throw new SkillError(
      "validation_error",
      parsed.error.issues[0]?.message ?? "技能内容不合法。",
    );
  }
  const slug =
    parsed.data.slug && parsed.data.slug.length > 0
      ? parsed.data.slug
      : `custom-${randomUUID().slice(0, 8)}`;
  try {
    const snapshot = validateSkillSnapshot({
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      body: parsed.data.body,
      appliesTo: parsed.data.appliesTo,
      tools: parsed.data.tools ?? null,
    });
    return { snapshot, triggerText: parsed.data.triggerText ?? "" };
  } catch (error) {
    if (error instanceof SkillValidationError) {
      throw new SkillError("validation_error", error.message);
    }
    throw error;
  }
}

export function createCustomSkill(
  db: Database,
  rawInput: unknown,
  options: { now?: Date } = {},
): Skill {
  const { snapshot, triggerText } = normalizeCustomSkillWithTrigger(rawInput);
  const rawEnabled =
    rawInput && typeof rawInput === "object"
      ? (rawInput as Record<string, unknown>).enabled
      : undefined;
  const enabled = rawEnabled !== false;
  const now = options.now ?? new Date();
  const existing = db.select().from(skills).where(eq(skills.slug, snapshot.slug)).get();
  if (existing) {
    throw new SkillError("conflict", `技能标识「${snapshot.slug}」已存在，请使用其他标识。`);
  }
  const id = randomUUID();
  try {
    db.transaction(
      (tx) => {
        tx.insert(skills)
          .values({
            id,
            slug: snapshot.slug,
            name: snapshot.name,
            description: snapshot.description,
            body: snapshot.body,
            appliesToJson: snapshot.appliesTo,
            toolsJson: snapshot.tools,
            triggerText,
            enabled,
            version: 1,
            builtin: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        tx.insert(skillVersions)
          .values({
            id: randomUUID(),
            skillId: id,
            version: 1,
            snapshotJson: snapshot,
            createdAt: now,
          })
          .run();
      },
      { behavior: "immediate" },
    );
  } catch (error) {
    if (isSqliteUniqueError(error)) {
      throw new SkillError("conflict", `技能标识「${snapshot.slug}」已存在，请使用其他标识。`);
    }
    throw error;
  }
  const row = db.select().from(skills).where(eq(skills.id, id)).get();
  if (!row) throw new SkillError("not_found", "技能创建失败。");
  return toSkill(row);
}

export function updateCustomSkill(
  db: Database,
  input: {
    skillId: string;
    expectedVersion: number;
    name?: string;
    description?: string;
    body?: string;
    appliesTo?: string[];
    tools?: string[] | null;
    triggerText?: string;
    enabled?: boolean;
  },
  options: { now?: Date } = {},
): { skill: Skill; version: SkillVersion } {
  const row = db.select().from(skills).where(eq(skills.id, input.skillId)).get();
  if (!row) throw new SkillError("not_found", "技能不存在。");
  if (row.builtin) throw new SkillError("forbidden", "内置技能不可编辑，只能启用或停用。");
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1) {
    throw new SkillError("validation_error", "技能版本无效，请刷新页面后重试。");
  }
  const current = snapshotOf(row);
  const normalized = normalizeCustomSkillWithTrigger({
    slug: current.slug,
    name: input.name ?? current.name,
    description: input.description ?? current.description,
    body: input.body ?? current.body,
    appliesTo: input.appliesTo ?? current.appliesTo,
    tools: input.tools === undefined ? current.tools : input.tools,
    triggerText: input.triggerText === undefined ? row.triggerText : input.triggerText,
  });
  const next = normalized.snapshot;
  const nextTriggerText = normalized.triggerText;
  const nextEnabled = input.enabled === undefined ? row.enabled : input.enabled;
  const now = options.now ?? new Date();
  const nextVersion = row.version + 1;
  const result = db.transaction(
    (tx) => {
      const updated = tx
        .update(skills)
        .set({
          name: next.name,
          description: next.description,
          body: next.body,
          appliesToJson: next.appliesTo,
          toolsJson: next.tools,
          triggerText: nextTriggerText,
          enabled: nextEnabled,
          version: nextVersion,
          updatedAt: now,
        })
        .where(and(eq(skills.id, row.id), eq(skills.version, input.expectedVersion)))
        .run();
      if (updated.changes !== 1) return false;
      tx.insert(skillVersions)
        .values({
          id: randomUUID(),
          skillId: row.id,
          version: nextVersion,
          snapshotJson: next,
          createdAt: now,
        })
        .run();
      return true;
    },
    { behavior: "immediate" },
  );
  if (!result) {
    throw new SkillError("conflict", "技能已被其他操作更新，请刷新页面后重试。");
  }
  const updatedRow = db.select().from(skills).where(eq(skills.id, row.id)).get();
  const versionRow = db
    .select()
    .from(skillVersions)
    .where(and(eq(skillVersions.skillId, row.id), eq(skillVersions.version, nextVersion)))
    .get();
  if (!updatedRow || !versionRow) throw new SkillError("not_found", "技能更新失败。");
  return { skill: toSkill(updatedRow), version: toSkillVersion(versionRow) };
}

export function setSkillEnabled(
  db: Database,
  input: { skillId: string; enabled: boolean },
  options: { now?: Date } = {},
): Skill {
  const row = db.select().from(skills).where(eq(skills.id, input.skillId)).get();
  if (!row) throw new SkillError("not_found", "技能不存在。");
  const now = options.now ?? new Date();
  db.update(skills)
    .set({ enabled: input.enabled, updatedAt: now })
    .where(eq(skills.id, row.id))
    .run();
  const updated = db.select().from(skills).where(eq(skills.id, row.id)).get();
  if (!updated) throw new SkillError("not_found", "技能不存在。");
  return toSkill(updated);
}

export function duplicateSkill(
  db: Database,
  input: { skillId: string; name?: string },
  options: { now?: Date } = {},
): Skill {
  const row = db.select().from(skills).where(eq(skills.id, input.skillId)).get();
  if (!row) throw new SkillError("not_found", "技能不存在。");
  const baseName = (input.name ?? `${row.name} 副本`).trim();
  const name = (baseName || `${row.name} 副本`).slice(0, 80);
  const baseSlug = `${row.slug}-copy`.slice(0, 52);
  let slug = `${baseSlug}-${randomUUID().slice(0, 4)}`;
  while (db.select().from(skills).where(eq(skills.slug, slug)).get()) {
    slug = `${baseSlug}-${randomUUID().slice(0, 4)}`;
  }
  const snapshot: SkillSnapshot = {
    slug,
    name,
    description: row.description,
    body: row.body,
    appliesTo: [...row.appliesToJson],
    tools: row.toolsJson ? [...row.toolsJson] : null,
  };
  const now = options.now ?? new Date();
  const id = randomUUID();
  db.transaction(
    (tx) => {
      tx.insert(skills)
        .values({
          id,
          slug,
          name,
          description: row.description,
          body: row.body,
          appliesToJson: snapshot.appliesTo,
          toolsJson: snapshot.tools,
          triggerText: row.triggerText,
          enabled: true,
          version: 1,
          builtin: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(skillVersions)
        .values({
          id: randomUUID(),
          skillId: id,
          version: 1,
          snapshotJson: snapshot,
          createdAt: now,
        })
        .run();
    },
    { behavior: "immediate" },
  );
  const created = db.select().from(skills).where(eq(skills.id, id)).get();
  if (!created) throw new SkillError("not_found", "技能复制失败。");
  return toSkill(created);
}

export function deleteCustomSkill(db: Database, input: { skillId: string }): { id: string; name: string } {
  const row = db.select().from(skills).where(eq(skills.id, input.skillId)).get();
  if (!row) throw new SkillError("not_found", "技能不存在。");
  if (row.builtin) {
    throw new SkillError("forbidden", "内置技能不可删除，只能停用或复制为自定义技能。");
  }
  db.transaction(
    (tx) => {
      tx.delete(skillVersions).where(eq(skillVersions.skillId, row.id)).run();
      tx.delete(skills).where(eq(skills.id, row.id)).run();
    },
    { behavior: "immediate" },
  );
  return { id: row.id, name: row.name };
}

export const SKILL_IMPORT_MAX_BYTES = 64 * 1024;

export function importSkillMarkdown(
  db: Database,
  input: { fileName: string; content: string },
  options: { now?: Date } = {},
): Skill {
  const fileName = (input.fileName ?? "").trim();
  if (!/\.md$/i.test(fileName)) {
    throw new SkillError("validation_error", "仅支持导入 .md 格式的技能文件（内含 frontmatter）。");
  }
  const content = input.content ?? "";
  if (Buffer.byteLength(content, "utf8") > SKILL_IMPORT_MAX_BYTES) {
    throw new SkillError("validation_error", "技能文件不能超过 64 KB。");
  }
  const baseName = fileName.replace(/\.md$/i, "").trim() || "导入的技能";
  const slugCandidate = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const fallbackSlug = /^[a-z0-9][a-z0-9-]{1,63}$/.test(slugCandidate)
    ? slugCandidate
    : `imported-${randomUUID().slice(0, 6)}`;
  try {
    const imported = parseSkillImport(content, { slug: fallbackSlug, name: baseName.slice(0, 80) });
    return createCustomSkill(
      db,
      {
        ...imported.snapshot,
        triggerText: imported.triggerText,
        enabled: true,
      },
      options,
    );
  } catch (error) {
    if (error instanceof SkillValidationError) {
      throw new SkillError("validation_error", error.message);
    }
    throw error;
  }
}

export function detectRunScenarios(input: string): string[] {
  const scenarios: string[] = [];
  if (/周报|本周|上周|复盘|数据汇总/.test(input)) scenarios.push("report");
  if (/合规|检查|敏感词|违规|规格|预检/.test(input)) scenarios.push("check");
  if (/适配|平台版本|重生成|改写|生成.*(?:版本|笔记|文章)/.test(input)) scenarios.push("adapt");
  return scenarios.length > 0 ? scenarios : ["chat"];
}

export function detectPlatformsInInput(input: string): string[] {
  const platforms = new Set<string>();
  const mapping: Array<[string, string]> = [
    ["小红书", "xiaohongshu"],
    ["公众号", "wechat"],
    ["微信", "wechat"],
    ["抖音", "douyin"],
    ["视频号", "shipinhao"],
  ];
  for (const [keyword, platform] of mapping) {
    if (input.includes(keyword)) platforms.add(platform);
  }
  return [...platforms];
}

export function resolveSkillsForRun(
  input: {
    db: Database;
    projectId?: string;
    input: string;
  },
  options: { now?: Date; skillIds?: string[] } = {},
): ResolvedSkill[] {
  ensureBuiltinSkills(input.db, options);
  const scenarios = detectRunScenarios(input.input);
  const platforms = new Set<string>(detectPlatformsInInput(input.input));
  if (input.projectId) {
    const variantRows = input.db
      .select({ platform: platformVariants.platform })
      .from(platformVariants)
      .where(eq(platformVariants.projectId, input.projectId))
      .all();
    for (const row of variantRows) platforms.add(row.platform);
  }

  const allowedSkillIds =
    options.skillIds === undefined ? null : new Set(options.skillIds);
  const rows = input.db
    .select()
    .from(skills)
    .where(eq(skills.enabled, true))
    .orderBy(desc(skills.builtin), asc(skills.slug))
    .all();
  return rows
    .filter((row) => {
      if (allowedSkillIds && !allowedSkillIds.has(row.id)) return false;
      const applies = row.appliesToJson;
      if (applies.includes("all")) return true;
      const scenarioTokens = applies.filter((token) =>
        (SKILL_SCENARIOS as readonly string[]).includes(token),
      );
      const platformTokens = applies.filter((token) =>
        (SKILL_PLATFORMS as readonly string[]).includes(token),
      );
      const scenarioOk =
        scenarioTokens.length === 0 || scenarioTokens.some((token) => scenarios.includes(token));
      const platformOk =
        platformTokens.length === 0 || platformTokens.some((token) => platforms.has(token));
      return scenarioOk && platformOk;
    })
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      version: row.version,
      appliesTo: row.appliesToJson,
      tools: row.toolsJson ?? null,
      body: row.body,
    }));
}
