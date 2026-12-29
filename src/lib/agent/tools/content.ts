import { z } from "zod";
import { listAssets } from "@/lib/assets/service";
import { createPublishPackSnapshot } from "@/lib/content/publish-pack";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import {
  checkVariantCompliance,
  checkVariantSpec,
} from "@/lib/content/rules/service";
import {
  generatePlatformVariants,
  regeneratePlatformVariant,
  selectVariantTitleWithLearning,
  suggestCompliance,
  updateVariantWithLearning,
} from "@/lib/workbench-ai";
import type { ToolDefinition } from "./registry";
import { assertProjectInScope, mapToolError } from "./helpers";

const projectIdSchema = z.string({ error: "缺少项目 ID" }).trim().min(1, { error: "项目 ID 不能为空" });
const platformSchema = z.enum(PLATFORM_IDS, { error: "不支持的平台" });

const generatePlatformVariantsSchema = z
  .object({
    projectId: projectIdSchema,
    platforms: z
      .array(platformSchema)
      .min(1, { error: "至少指定 1 个目标平台" })
      .max(PLATFORM_IDS.length, { error: "目标平台数量超出范围" })
      .refine((items) => new Set(items).size === items.length, { error: "目标平台不能重复" })
      .optional(),
  })
  .strict();

const regeneratePlatformVariantSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
  })
  .strict();

const updateVariantSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
    titleCandidates: z.array(z.string()).length(3, { error: "需要填写 3 个标题候选" }).optional(),
    selectedTitleIndex: z.number().int().min(0).max(2).optional(),
    body: z.string().optional(),
    tags: z.array(z.string()).max(30).optional(),
    intro: z.string().optional(),
    coverText: z.string().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.titleCandidates !== undefined ||
      value.selectedTitleIndex !== undefined ||
      value.body !== undefined ||
      value.tags !== undefined ||
      value.intro !== undefined ||
      value.coverText !== undefined,
    { error: "至少提供一个要修改的字段" },
  );

const selectTitleSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
    selectedTitleIndex: z
      .number({ error: "请选择 1 个选定标题" })
      .int({ error: "选定标题必须是 3 个标题候选之一" })
      .min(0, { error: "选定标题必须是 3 个标题候选之一" })
      .max(2, { error: "选定标题必须是 3 个标题候选之一" }),
  })
  .strict();

const projectOnlySchema = z.object({ projectId: projectIdSchema }).strict();

const checkPlatformSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
  })
  .strict();

const checkComplianceSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
    useAi: z.boolean().optional(),
  })
  .strict();

export const generatePlatformVariantsTool: ToolDefinition<typeof generatePlatformVariantsSchema> = {
  name: "generate_platform_variants",
  description:
    "以当前项目母稿为基础，按平台调性、显式风格偏好与相关长期记忆轻度改编生成平台版本（默认 4 个平台，也可指定平台列表）。每个平台生成 3 个标题候选、正文/口播稿、标签、简介与封面文案；写入新批次，失败不改旧版本。会修改项目数据，需要审批。",
  riskLevel: "write",
  schema: generatePlatformVariantsSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      return await generatePlatformVariants({
        projectId: context.projectId,
        platforms: input.platforms,
      });
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const regeneratePlatformVariantTool: ToolDefinition<typeof regeneratePlatformVariantSchema> = {
  name: "regenerate_platform_variant",
  description:
    "仅重新生成单个平台版本并写入新批次，其他平台保持不变；失败不改旧版本。会修改项目数据，需要审批。",
  riskLevel: "write",
  schema: regeneratePlatformVariantSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      return await regeneratePlatformVariant({
        projectId: context.projectId,
        platform: input.platform,
      });
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const updateVariantTool: ToolDefinition<typeof updateVariantSchema> = {
  name: "update_variant",
  description:
    "编辑当前项目某个平台版本的标题候选、选定标题、正文/口播稿、标签、简介或封面文案；复用平台版本保存校验与硬性规格拦截，并在保存成功后触发编辑学习（若已开启）。会修改项目数据，需要审批。",
  riskLevel: "write",
  schema: updateVariantSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      return await updateVariantWithLearning({
        projectId: context.projectId,
        platform: input.platform,
        patch: {
          ...(input.titleCandidates !== undefined ? { titleCandidates: input.titleCandidates } : {}),
          ...(input.selectedTitleIndex !== undefined
            ? { selectedTitleIndex: input.selectedTitleIndex }
            : {}),
          ...(input.body !== undefined ? { body: input.body } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.intro !== undefined ? { intro: input.intro } : {}),
          ...(input.coverText !== undefined ? { coverText: input.coverText } : {}),
        },
      });
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const selectTitleTool: ToolDefinition<typeof selectTitleSchema> = {
  name: "select_title",
  description:
    "切换当前项目某个平台版本的选定标题（3 个标题候选之一），复用平台版本保存校验；会修改项目数据，需要审批。",
  riskLevel: "write",
  schema: selectTitleSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      return await selectVariantTitleWithLearning({
        projectId: context.projectId,
        platform: input.platform,
        selectedTitleIndex: input.selectedTitleIndex,
      });
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const buildPublishPackTool: ToolDefinition<typeof projectOnlySchema> = {
  name: "build_publish_pack",
  description:
    "由当前项目已保存的平台版本与图片素材顺序生成发布包快照并保存新版本号；会写入数据，需要审批。",
  riskLevel: "write",
  schema: projectOnlySchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const snapshot = await createPublishPackSnapshot(context.projectId);
      return {
        id: snapshot.id,
        projectId: snapshot.projectId,
        version: snapshot.version,
        pack: snapshot.pack,
        createdAt: snapshot.createdAt.toISOString(),
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const listProjectAssetsTool: ToolDefinition<typeof projectOnlySchema> = {
  name: "list_project_assets",
  description: "只读列出当前项目的图片素材清单（按发布顺序，不含服务器存储路径）。",
  riskLevel: "read",
  schema: projectOnlySchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const assets = await listAssets(context.projectId);
      return {
        assets: assets.map((asset) => ({
          id: asset.id,
          filename: asset.filename,
          mimeType: asset.mimeType,
          size: asset.size,
          sortOrder: asset.sortOrder,
        })),
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const checkPlatformSpecTool: ToolDefinition<typeof checkPlatformSchema> = {
  name: "check_platform_spec",
  description:
    "只读检查当前项目某个平台版本是否符合平台规格（硬上限超限与软建议），基于最近保存的版本与规则库。",
  riskLevel: "read",
  schema: checkPlatformSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      return await checkVariantSpec(context.projectId, input.platform);
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const checkComplianceTool: ToolDefinition<typeof checkComplianceSchema> = {
  name: "check_compliance",
  description:
    "只读检查当前项目某个平台版本的合规风险：先返回确定性规则命中与固定提醒，默认再调用模型生成最多 8 条辅助风险建议；模型未配置或失败时自动降级为仅规则结果并在结果中提示。不是法律意见，不承诺内容不会被处置。",
  riskLevel: "read",
  schema: checkComplianceSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const rules = await checkVariantCompliance(context.projectId, input.platform);
      const useAi = input.useAi !== false;
      const ai = useAi
        ? await suggestCompliance({
            projectId: context.projectId,
            platform: input.platform,
            report: rules,
          })
        : null;
      return {
        platform: rules.platform,
        rules,
        ai:
          ai === null
            ? { status: "disabled" as const, suggestions: [] }
            : ai.status === "ok"
              ? { status: "ok" as const, suggestions: ai.suggestions }
              : { status: "fallback" as const, error: ai.error, suggestions: [] },
        disclaimer: rules.disclaimer,
        aiDisclaimer: ai?.disclaimer ?? null,
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};
