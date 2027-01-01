import { z } from "zod";
import { PLATFORM_IDS, isPlatformId } from "@/lib/content/platforms";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import {
  createPublishJob,
  validatePublishJobRequest,
  type ValidatedPublishJobRequest,
} from "@/lib/extension/jobs";
import {
  EXTENSION_PLATFORM_CAPABILITIES,
  ExtensionValidationError,
} from "@/lib/extension/types";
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

/**
 * 立即发布：为所选平台创建浏览器扩展发布任务（支持自动发布的平台用 publish，
 * 公众号等仅填写的平台用 fill），不再直接写本地发布回执。
 */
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
  const validated: ValidatedPublishJobRequest[] = [];
  for (const platform of platforms) {
    if (!isPlatformId(platform)) {
      throw new PublishValidationError({ platforms: "不支持的平台" });
    }
    const mode = EXTENSION_PLATFORM_CAPABILITIES[platform].autoPublish ? "publish" : "fill";
    try {
      validated.push(
        await validatePublishJobRequest({
          projectId: parsed.data.projectId,
          platform,
          mode,
        }),
      );
    } catch (error) {
      if (error instanceof ExtensionValidationError) {
        const missing = /尚未生成该平台内容/.test(error.message);
        if (missing) {
          throw new MissingVariantContentError([platform]);
        }
        throw new PublishValidationError({ platforms: error.message });
      }
      throw error;
    }
  }
  for (const request of validated) {
    await createPublishJob(
      {
        projectId: request.projectId,
        platform: request.platform,
        mode: request.mode,
        source: "manual",
      },
      now,
    );
  }
  return { projectId: parsed.data.projectId, platforms };
}
