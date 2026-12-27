import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishChecklists } from "@/lib/db/schema";
import type { AssetRecord } from "@/lib/assets/service";
import type { PlatformVariant } from "@/lib/content/service";
import { isPlatformId, type PlatformId } from "@/lib/content/platforms";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { PublishNotFoundError, PublishValidationError } from "./types";
import {
  copyChecklistKey,
  getPublishPlatformConfig,
  resolvePublishEntryUrl,
  type PlatformPublishConfig,
  type PublishAssistChecklistItem,
  type PublishAssistCopyItem,
  type PublishAssistFieldKey,
  type PublishAssistView,
} from "./platform-config";

export {
  copyChecklistKey,
  type PublishAssistChecklistItem,
  type PublishAssistCopyItem,
  type PublishAssistView,
};

export const PUBLISH_ASSIST_FIELD_LABELS: Record<PublishAssistFieldKey, string> = {
  title: "选定标题",
  body: "正文/口播稿",
  tags: "标签",
  intro: "简介",
  coverText: "封面文案",
  assets: "图片素材",
};

function allowedChecklistKeys(config: PlatformPublishConfig): Set<string> {
  return new Set([
    ...config.checklist.map((item) => item.key),
    ...config.fieldOrder.map((key) => copyChecklistKey(key)),
  ]);
}

function fieldValue(variant: PlatformVariant, assets: AssetRecord[], key: PublishAssistFieldKey): string {
  switch (key) {
    case "title":
      return variant.titleCandidates[variant.selectedTitleIndex] ?? "";
    case "body":
      return variant.body;
    case "tags":
      return variant.tags.join(", ");
    case "intro":
      return variant.intro;
    case "coverText":
      return variant.coverText;
    case "assets":
      return assets
        .map((asset, index) => `${index + 1}. ${asset.filename}`)
        .join("\n");
  }
}

export function buildPublishAssistView(
  config: PlatformPublishConfig,
  variant: PlatformVariant,
  assets: AssetRecord[],
  checkedKeys: string[],
): PublishAssistView {
  const entry = resolvePublishEntryUrl(config);
  const checked = new Set(checkedKeys);
  return {
    config,
    entryUrl: entry.url,
    entryFallbackUsed: entry.fallbackUsed,
    copyItems: config.fieldOrder.map((key) => ({
      key,
      label: PUBLISH_ASSIST_FIELD_LABELS[key],
      value: fieldValue(variant, assets, key),
      guide: config.copyGuides[key],
      checked: checked.has(copyChecklistKey(key)),
    })),
    checklist: config.checklist.map((item) => ({
      key: item.key,
      label: item.label,
      checked: checked.has(item.key),
    })),
  };
}

function assertProjectPlatform(projectId: string, platform: string): PlatformId {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new PublishValidationError({ projectId: "项目 ID 无效" });
  }
  if (!isPlatformId(platform)) {
    throw new PublishValidationError({ platform: "不支持的平台" });
  }
  return platform;
}

function validChecklistKeys(platform: PlatformId, keys: unknown): string[] {
  const config = getPublishPlatformConfig(platform);
  if (!config || !Array.isArray(keys)) {
    return [];
  }
  const allowed = allowedChecklistKeys(config);
  return Array.from(
    new Set(keys.filter((key): key is string => typeof key === "string" && allowed.has(key))),
  );
}

export async function getPublishChecklist(
  projectId: string,
  platform: string,
): Promise<string[]> {
  const validPlatform = assertProjectPlatform(projectId, platform);
  const db = await getDb();
  const [row] = await db
    .select({ checkedKeysJson: publishChecklists.checkedKeysJson })
    .from(publishChecklists)
    .where(
      and(
        eq(publishChecklists.projectId, projectId),
        eq(publishChecklists.platform, validPlatform),
      ),
    )
    .limit(1);
  return row ? validChecklistKeys(validPlatform, row.checkedKeysJson) : [];
}

export async function setPublishChecklistItem(
  input: { projectId: string; platform: string; itemKey: string; checked: boolean },
): Promise<string[]> {
  const platform = assertProjectPlatform(input.projectId, input.platform);
  const project = await getProject(input.projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }
  const config = getPublishPlatformConfig(platform);
  const allowed = config ? allowedChecklistKeys(config) : new Set<string>();
  if (!allowed.has(input.itemKey)) {
    throw new PublishValidationError({ status: "核对项无效" });
  }
  const current = await getPublishChecklist(input.projectId, platform);
  const next = input.checked
    ? Array.from(new Set([...current, input.itemKey]))
    : current.filter((key) => key !== input.itemKey);
  const db = await getDb();
  const now = new Date();
  await db
    .insert(publishChecklists)
    .values({
      id: randomUUID(),
      projectId: input.projectId,
      platform,
      checkedKeysJson: next,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [publishChecklists.projectId, publishChecklists.platform],
      set: { checkedKeysJson: next, updatedAt: now },
    });
  return next;
}

export async function resetPublishChecklist(
  projectId: string,
  platform: string,
): Promise<void> {
  const validPlatform = assertProjectPlatform(projectId, platform);
  const db = await getDb();
  await db
    .delete(publishChecklists)
    .where(
      and(
        eq(publishChecklists.projectId, projectId),
        eq(publishChecklists.platform, validPlatform),
      ),
    );
}
