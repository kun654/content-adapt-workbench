import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_UPLOAD_DIR = path.join("data", "uploads");

export class AssetStorageError extends Error {}

export function resolveUploadRoot(configured = process.env.UPLOAD_DIR): string {
  const raw = configured?.trim();
  if (!raw) {
    return path.resolve(process.cwd(), DEFAULT_UPLOAD_DIR);
  }
  return path.isAbsolute(raw)
    ? path.resolve(raw)
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), raw);
}

export function assertSafePathSegment(segment: string): string {
  if (
    !segment ||
    segment === "." ||
    segment === ".." ||
    segment.includes("/") ||
    segment.includes("\\") ||
    segment.includes("\0") ||
    path.basename(segment) !== segment
  ) {
    throw new AssetStorageError("非法的素材存储路径");
  }
  return segment;
}

export function resolveWithinRoot(root: string, ...segments: string[]): string {
  const resolvedRoot = path.resolve(root);
  const safeSegments = segments.map(assertSafePathSegment);
  const target = path.resolve(resolvedRoot, ...safeSegments);
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
    throw new AssetStorageError("非法的素材存储路径");
  }
  return target;
}

export function resolveStoredAssetPath(root: string, storagePath: string): string {
  const segments = storagePath.split("/");
  if (segments.length < 2) {
    throw new AssetStorageError("非法的素材存储路径");
  }
  return resolveWithinRoot(root, ...segments);
}

export function resolveProjectUploadDir(root: string, projectId: string): string {
  return resolveWithinRoot(root, projectId);
}

export async function writeAssetFile(root: string, storagePath: string, bytes: Uint8Array): Promise<void> {
  const target = resolveStoredAssetPath(root, storagePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);
}

export async function readAssetFile(root: string, storagePath: string): Promise<Uint8Array> {
  const target = resolveStoredAssetPath(root, storagePath);
  return fs.readFile(target);
}

export async function deleteAssetFile(root: string, storagePath: string): Promise<void> {
  const target = resolveStoredAssetPath(root, storagePath);
  try {
    await fs.unlink(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

export async function deleteProjectUploadDir(root: string, projectId: string): Promise<void> {
  const target = resolveProjectUploadDir(root, projectId);
  await fs.rm(target, { recursive: true, force: true });
}

export async function clearUploadRoot(root: string): Promise<void> {
  const target = path.resolve(root);
  const cwd = path.resolve(process.cwd());
  if (
    target === path.parse(target).root ||
    target === cwd ||
    cwd.startsWith(target + path.sep)
  ) {
    throw new AssetStorageError("非法的上传目录");
  }
  await fs.rm(target, { recursive: true, force: true });
  await fs.mkdir(target, { recursive: true });
}
