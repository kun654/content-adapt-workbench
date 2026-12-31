import { z } from "zod";
import { PLATFORM_IDS, isPlatformId } from "@/lib/content/platforms";
import { getVariant } from "@/lib/content/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { updateProjectStatus } from "./inventory";
import { upsertPublishReceipt } from "./receipts";
import { PublishNotFoundError, PublishValidationError } from "./types";

const immediatePublishSchema = z.object({
  projectId: projectIdSchema,
  platforms: z
    .array(z.enum(PLATFORM_IDS, { error: "不支持的平台" }))
    .min(1, { error: "至少选择一个发布平台" }),
});

export class MissingVariantContentError extends Error {
  readonly platforms: string[];

  constructor(platforms: string[]) {
    super("所选平台还有未生成的内容");
    this.platforms = platforms;
  }
}

export async function publishProjectImmediately(
  input: unknown,
  now = new Date(),
): Promise<{ projectId: string; platforms: string[] }> {
  const parsed = immediatePublishSchema.safeParse(input);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "参数无效";
    throw new PublishValidationError({ platforms: message });
  }
  const project = await getProject(parsed.data.projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }
  const platforms = Array.from(new Set(parsed.data.platforms));
  const missing: string[] = [];
  for (const platform of platforms) {
    if (!isPlatformId(platform)) {
      throw new PublishValidationError({ platforms: "不支持的平台" });
    }
    const variant = await getVariant(parsed.data.projectId, platform);
    const hasTitle = variant?.titleCandidates.some((item) => item.trim().length > 0);
    const hasContent = Boolean(variant && (variant.body.trim().length > 0 || hasTitle));
    if (!variant || !hasContent) {
      missing.push(platform);
    }
  }
  if (missing.length > 0) {
    throw new MissingVariantContentError(missing);
  }
  for (const platform of platforms) {
    const existingVariant = await getVariant(parsed.data.projectId, platform);
    await upsertPublishReceipt({
      projectId: parsed.data.projectId,
      platform,
      status: "published",
      publishedAt: now.toISOString(),
      link: "",
      source: "manual",
    });
    void existingVariant;
  }
  await updateProjectStatus({ projectId: parsed.data.projectId, status: "published" });
  return { projectId: parsed.data.projectId, platforms };
}
