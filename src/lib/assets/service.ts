import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { assets } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import {
  AssetStorageError,
  deleteAssetFile,
  deleteProjectUploadDir,
  readAssetFile,
  resolveUploadRoot,
  writeAssetFile,
} from "./storage";
import { AssetValidationError, MAX_PROJECT_ASSETS, validateAssetUpload } from "./validation";

export type AssetRecord = {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  size: number;
  storagePath: string;
  durationSeconds: number | null;
  sortOrder: number;
  createdAt: Date;
};

export class AssetNotFoundError extends Error {}

const assetColumns = {
  id: assets.id,
  projectId: assets.projectId,
  filename: assets.filename,
  mimeType: assets.mimeType,
  size: assets.size,
  storagePath: assets.storagePath,
  durationSeconds: assets.durationSeconds,
  sortOrder: assets.sortOrder,
  createdAt: assets.createdAt,
};

function assertValidProjectId(projectId: string): void {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new AssetValidationError("项目 ID 无效");
  }
}

async function getAssetRow(projectId: string, assetId: string): Promise<AssetRecord | null> {
  const db = await getDb();
  const [row] = await db
    .select(assetColumns)
    .from(assets)
    .where(and(eq(assets.projectId, projectId), eq(assets.id, assetId)))
    .limit(1);
  return row ?? null;
}

export async function listAssets(projectId: string): Promise<AssetRecord[]> {
  const db = await getDb();
  return db
    .select(assetColumns)
    .from(assets)
    .where(eq(assets.projectId, projectId))
    .orderBy(asc(assets.sortOrder), asc(assets.createdAt));
}

/** 每个项目按素材顺序取第一张图片作为封面缩略图（只读，不改素材顺序）。 */
export async function listProjectCoverAssets(): Promise<Map<string, AssetRecord>> {
  const db = await getDb();
  const rows = await db
    .select(assetColumns)
    .from(assets)
    .orderBy(asc(assets.sortOrder), asc(assets.createdAt));
  const covers = new Map<string, AssetRecord>();
  for (const row of rows) {
    if (covers.has(row.projectId)) continue;
    if (!row.mimeType.startsWith("image/")) continue;
    covers.set(row.projectId, row);
  }
  return covers;
}

export async function listAllAssetsByProject(): Promise<Map<string, AssetRecord[]>> {
  const db = await getDb();
  const rows = await db
    .select(assetColumns)
    .from(assets)
    .orderBy(asc(assets.sortOrder), asc(assets.createdAt));
  const grouped = new Map<string, AssetRecord[]>();
  for (const row of rows) {
    const list = grouped.get(row.projectId);
    if (list) list.push(row);
    else grouped.set(row.projectId, [row]);
  }
  return grouped;
}

export function assetFileUrl(projectId: string, assetId: string): string {
  return `/api/projects/${projectId}/assets/${assetId}/file?download=0`;
}

export async function uploadAsset(
  projectId: string,
  input: {
    filename: string;
    mimeType: string;
    bytes: Uint8Array;
    durationSeconds?: number | null;
  },
): Promise<AssetRecord> {
  assertValidProjectId(projectId);
  const validated = validateAssetUpload(input);
  const project = await getProject(projectId);
  if (!project) {
    throw new AssetNotFoundError("项目不存在");
  }

  const existing = await listAssets(projectId);
  if (existing.length >= MAX_PROJECT_ASSETS) {
    throw new AssetValidationError(`最多添加 ${MAX_PROJECT_ASSETS} 个素材`);
  }
  const nextSortOrder = existing.length > 0 ? existing[existing.length - 1].sortOrder + 1 : 0;
  const assetId = randomUUID();
  const storagePath = `${projectId}/${assetId}.${validated.extension}`;
  const root = resolveUploadRoot();

  await writeAssetFile(root, storagePath, validated.bytes);
  try {
    const db = await getDb();
    const [row] = await db
      .insert(assets)
      .values({
        id: assetId,
        projectId,
        filename: validated.filename,
        mimeType: validated.mimeType,
        size: validated.size,
        durationSeconds: validated.durationSeconds,
        storagePath,
        sortOrder: nextSortOrder,
      })
      .returning(assetColumns);
    return row;
  } catch (error) {
    await deleteAssetFile(root, storagePath);
    throw error;
  }
}

export async function moveAsset(
  projectId: string,
  assetId: string,
  direction: "up" | "down",
): Promise<void> {
  assertValidProjectId(projectId);
  const items = await listAssets(projectId);
  const index = items.findIndex((item) => item.id === assetId);
  if (index === -1) {
    throw new AssetNotFoundError("素材不存在");
  }
  const neighborIndex = direction === "up" ? index - 1 : index + 1;
  if (neighborIndex < 0 || neighborIndex >= items.length) {
    return;
  }
  const current = items[index];
  const neighbor = items[neighborIndex];
  const db = await getDb();
  await db.update(assets).set({ sortOrder: neighbor.sortOrder }).where(eq(assets.id, current.id));
  await db.update(assets).set({ sortOrder: current.sortOrder }).where(eq(assets.id, neighbor.id));
}

export async function deleteAsset(projectId: string, assetId: string): Promise<void> {
  assertValidProjectId(projectId);
  const existing = await getAssetRow(projectId, assetId);
  if (!existing) {
    throw new AssetNotFoundError("素材不存在");
  }
  const db = await getDb();
  await db.delete(assets).where(and(eq(assets.projectId, projectId), eq(assets.id, assetId)));
  await deleteAssetFile(resolveUploadRoot(), existing.storagePath);
}

export async function getAssetFile(
  projectId: string,
  assetId: string,
): Promise<{ asset: AssetRecord; bytes: Uint8Array } | null> {
  if (!projectIdSchema.safeParse(projectId).success || !projectIdSchema.safeParse(assetId).success) {
    return null;
  }
  const asset = await getAssetRow(projectId, assetId);
  if (!asset) {
    return null;
  }
  try {
    const bytes = await readAssetFile(resolveUploadRoot(), asset.storagePath);
    return { asset, bytes };
  } catch (error) {
    if (error instanceof AssetStorageError) {
      return null;
    }
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function deleteProjectAssets(projectId: string): Promise<void> {
  assertValidProjectId(projectId);
  await deleteProjectUploadDir(resolveUploadRoot(), projectId);
}
