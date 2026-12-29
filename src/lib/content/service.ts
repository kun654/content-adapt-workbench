import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { platformVariants } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { isPlatformId, PLATFORM_IDS, type PlatformId } from "./platforms";
import {
  initVariantSchema,
  variantInputSchema,
  toInitVariantFieldErrors,
  toVariantFieldErrors,
  type InitVariantFieldErrors,
  type InitVariantMode,
  type VariantFieldErrors,
  type VariantInput,
} from "./validation";

export type PlatformVariant = {
  id: string;
  projectId: string;
  platform: PlatformId;
  titleCandidates: string[];
  selectedTitleIndex: number;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
  status: string;
  batch: number;
  createdAt: Date;
  updatedAt: Date;
};

const variantColumns = {
  id: platformVariants.id,
  projectId: platformVariants.projectId,
  platform: platformVariants.platform,
  titleCandidates: platformVariants.titleCandidates,
  selectedTitleIndex: platformVariants.selectedTitleIndex,
  body: platformVariants.body,
  tags: platformVariants.tags,
  intro: platformVariants.intro,
  coverText: platformVariants.coverText,
  status: platformVariants.status,
  batch: platformVariants.batch,
  createdAt: platformVariants.createdAt,
  updatedAt: platformVariants.updatedAt,
};

export class ContentNotFoundError extends Error {}

export class ContentValidationError extends Error {
  readonly fieldErrors: VariantFieldErrors | InitVariantFieldErrors;

  constructor(fieldErrors: VariantFieldErrors | InitVariantFieldErrors) {
    super("内容校验失败");
    this.fieldErrors = fieldErrors;
  }
}

function toVariant(row: typeof platformVariants.$inferSelect): PlatformVariant {
  return { ...row, platform: row.platform as PlatformId };
}

export async function listPlatformVariantCounts(): Promise<Record<PlatformId, number>> {
  const db = await getDb();
  const rows = await db.select({ platform: platformVariants.platform }).from(platformVariants);
  const counts = Object.fromEntries(PLATFORM_IDS.map((id) => [id, 0])) as Record<
    PlatformId,
    number
  >;
  for (const row of rows) {
    if (isPlatformId(row.platform)) {
      counts[row.platform] += 1;
    }
  }
  return counts;
}

export async function listVariants(projectId: string): Promise<PlatformVariant[]> {
  const db = await getDb();
  const rows = await db
    .select(variantColumns)
    .from(platformVariants)
    .where(eq(platformVariants.projectId, projectId))
    .orderBy(asc(platformVariants.platform));
  return rows.map(toVariant);
}

export async function getVariant(projectId: string, platform: string): Promise<PlatformVariant | null> {
  if (!isPlatformId(platform)) {
    return null;
  }
  const db = await getDb();
  const [row] = await db
    .select(variantColumns)
    .from(platformVariants)
    .where(and(eq(platformVariants.projectId, projectId), eq(platformVariants.platform, platform)))
    .limit(1);
  return row ? toVariant(row) : null;
}

export async function initializeVariant(input: unknown): Promise<PlatformVariant> {
  const parsed = initVariantSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContentValidationError(toInitVariantFieldErrors(parsed.error));
  }
  const { projectId, platform, mode } = parsed.data;
  const project = await getProject(projectId);
  if (!project) {
    throw new ContentNotFoundError("项目不存在");
  }
  const existing = await getVariant(projectId, platform);
  if (existing) {
    return existing;
  }
  const payload = createInitialVariant(project, mode);
  const db = await getDb();
  const [row] = await db
    .insert(platformVariants)
    .values({
      id: randomUUID(),
      projectId,
      platform,
      ...payload,
    })
    .returning(variantColumns);
  return toVariant(row);
}

function createInitialVariant(
  project: { title: string; body: string },
  mode: InitVariantMode,
): Pick<
  VariantInput,
  "titleCandidates" | "selectedTitleIndex" | "body" | "tags" | "intro" | "coverText"
> {
  if (mode === "master") {
    return {
      titleCandidates: [project.title, "", ""],
      selectedTitleIndex: 0,
      body: project.body,
      tags: [],
      intro: "",
      coverText: "",
    };
  }
  return {
    titleCandidates: ["", "", ""],
    selectedTitleIndex: 0,
    body: "",
    tags: [],
    intro: "",
    coverText: "",
  };
}

export async function saveGeneratedVariant(
  projectId: string,
  platform: string,
  input: VariantInput,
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
  const existing = await getVariant(projectId, platform);
  const now = new Date();
  const fields = {
    titleCandidates: parsed.data.titleCandidates,
    selectedTitleIndex: parsed.data.selectedTitleIndex,
    body: parsed.data.body,
    tags: parsed.data.tags,
    intro: parsed.data.intro,
    coverText: parsed.data.coverText,
  };
  const db = await getDb();
  if (existing) {
    const [row] = await db
      .update(platformVariants)
      .set({
        ...fields,
        batch: existing.batch + 1,
        updatedAt: now,
      })
      .where(eq(platformVariants.id, existing.id))
      .returning(variantColumns);
    return toVariant(row);
  }
  const [row] = await db
    .insert(platformVariants)
    .values({
      id: randomUUID(),
      projectId,
      platform,
      ...fields,
      batch: 1,
      createdAt: now,
      updatedAt: now,
    })
    .returning(variantColumns);
  return toVariant(row);
}

export async function saveVariant(projectId: string, platform: string, input: unknown): Promise<PlatformVariant> {
  if (!isPlatformId(platform)) {
    throw new ContentValidationError({ platform: "不支持的平台" });
  }
  const parsed = variantInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContentValidationError(toVariantFieldErrors(parsed.error));
  }
  const existing = await getVariant(projectId, platform);
  if (!existing) {
    throw new ContentNotFoundError("平台版本不存在，请先初始化");
  }
  const db = await getDb();
  const [row] = await db
    .update(platformVariants)
    .set({
      titleCandidates: parsed.data.titleCandidates,
      selectedTitleIndex: parsed.data.selectedTitleIndex,
      body: parsed.data.body,
      tags: parsed.data.tags,
      intro: parsed.data.intro,
      coverText: parsed.data.coverText,
      updatedAt: new Date(),
    })
    .where(eq(platformVariants.id, existing.id))
    .returning(variantColumns);
  return toVariant(row);
}
