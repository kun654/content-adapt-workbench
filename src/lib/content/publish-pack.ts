import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishPacks } from "@/lib/db/schema";
import { listAssets, type AssetRecord } from "@/lib/assets/service";
import { getProject } from "@/lib/projects/service";
import { PLATFORMS } from "./platforms";
import { ContentNotFoundError, listVariants } from "./service";
import type { PublishPackAsset, PublishPackContent, PublishPackPlatform } from "./types";

export type PublishPackSnapshot = {
  id: string;
  projectId: string;
  version: number;
  pack: PublishPackContent;
  createdAt: Date;
};

function toManifest(asset: AssetRecord): PublishPackAsset {
  return {
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
    size: asset.size,
    sortOrder: asset.sortOrder,
  };
}

export async function buildPublishPack(
  projectId: string,
  generatedAt = new Date(),
): Promise<PublishPackContent> {
  const project = await getProject(projectId);
  if (!project) {
    throw new ContentNotFoundError("项目不存在");
  }
  const [variants, assetRows] = await Promise.all([listVariants(projectId), listAssets(projectId)]);
  const manifest = assetRows.map(toManifest);

  const platforms: PublishPackPlatform[] = PLATFORMS.flatMap((platform) => {
    const variant = variants.find((item) => item.platform === platform.id);
    if (!variant) {
      return [];
    }
    return [
      {
        platform: platform.id,
        platformName: platform.name,
        titleCandidates: variant.titleCandidates,
        selectedTitleIndex: variant.selectedTitleIndex,
        selectedTitle: variant.titleCandidates[variant.selectedTitleIndex] ?? "",
        body: variant.body,
        tags: variant.tags,
        intro: variant.intro,
        coverText: variant.coverText,
        assets: manifest,
      },
    ];
  });

  return {
    project: { id: project.id, title: project.title, status: project.status },
    generatedAt: generatedAt.toISOString(),
    platforms,
  };
}

export async function createPublishPackSnapshot(projectId: string): Promise<PublishPackSnapshot> {
  const now = new Date();
  const db = await getDb();
  const [latest] = await db
    .select({ version: publishPacks.version })
    .from(publishPacks)
    .where(eq(publishPacks.projectId, projectId))
    .orderBy(desc(publishPacks.version))
    .limit(1);
  const version = (latest?.version ?? 0) + 1;
  const pack: PublishPackContent = { ...(await buildPublishPack(projectId, now)), version };
  const id = randomUUID();
  const assetsJson = pack.platforms[0]?.assets ?? [];
  await db.insert(publishPacks).values({
    id,
    projectId,
    version,
    contentJson: pack,
    assetsJson,
    createdAt: now,
  });
  return { id, projectId, version, pack, createdAt: now };
}

export function formatPublishPackMarkdown(pack: PublishPackContent): string {
  const lines: string[] = [
    `# ${pack.project.title} 发布包`,
    "",
    `- 项目状态：${pack.project.status}`,
    ...(pack.version ? [`- 版本号：v${pack.version}`] : []),
    `- 生成时间：${pack.generatedAt}`,
    `- 平台数量：${pack.platforms.length}`,
    "",
  ];

  if (pack.platforms.length === 0) {
    lines.push("暂无平台版本。", "");
  }

  for (const platform of pack.platforms) {
    lines.push(`## ${platform.platformName}（${platform.platform}）`, "");
    lines.push("### 标题候选", "");
    platform.titleCandidates.forEach((title, index) => {
      const marker = index === platform.selectedTitleIndex ? "（选定）" : "";
      lines.push(`${index + 1}. ${title}${marker}`);
    });
    lines.push("", `### 选定标题`, "", platform.selectedTitle || "（空）", "");
    lines.push("### 正文/口播稿", "", platform.body || "（空）", "");
    lines.push("### 标签", "", platform.tags.length > 0 ? platform.tags.join("、") : "（无）", "");
    lines.push("### 简介", "", platform.intro || "（空）", "");
    lines.push("### 封面文案", "", platform.coverText || "（空）", "");
    lines.push("### 图片素材（按发布顺序）", "");
    if (platform.assets.length === 0) {
      lines.push("（无）");
    } else {
      platform.assets.forEach((asset, index) => {
        lines.push(`${index + 1}. ${asset.filename}`);
      });
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function formatPublishPackJson(pack: PublishPackContent): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}
