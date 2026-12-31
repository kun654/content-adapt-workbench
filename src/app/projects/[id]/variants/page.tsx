import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { SerializedVariant } from "@/app/actions/content";
import { VariantsWorkspace } from "@/components/content/variants-workspace";
import { ProjectStepNav } from "@/components/projects/project-step-nav";
import { buttonVariants } from "@/components/ui/button";
import { assetFileUrl, listAssets } from "@/lib/assets/service";
import { PLATFORMS, isPlatformId } from "@/lib/content/platforms";
import { checkVariant } from "@/lib/content/rules/service";
import type { VariantCheckReport } from "@/lib/content/rules/types";
import { listVariants } from "@/lib/content/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { isVideoMime } from "@/lib/shared/media";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";

export const metadata: Metadata = {
  title: "各平台内容 · 创作工作台",
};

export default async function ProjectVariantsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ platform?: string | string[] }>;
}) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }
  const project = await getProject(id);
  if (!project) {
    notFound();
  }

  const query = await searchParams;
  const requestedPlatform = typeof query.platform === "string" ? query.platform : "";
  const activePlatform = isPlatformId(requestedPlatform) ? requestedPlatform : PLATFORMS[0].id;

  const [variants, assetRows, aiAvailability] = await Promise.all([
    listVariants(id),
    listAssets(id),
    getWorkbenchAiAvailability(),
  ]);

  const checks: Record<string, VariantCheckReport> = {};
  for (const variant of variants) {
    checks[variant.platform] = await checkVariant(id, variant.platform);
  }

  const initialVariants: SerializedVariant[] = variants.map((variant) => ({
    platform: variant.platform,
    title: variant.titleCandidates[variant.selectedTitleIndex] ?? variant.titleCandidates[0] ?? "",
    body: variant.body,
    tags: variant.tags,
    intro: variant.intro,
    coverText: variant.coverText,
  }));
  const firstAsset = assetRows[0];

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/projects/${project.id}`}
            className="rounded-[3px] border border-border bg-card/70 px-3 py-1.5 text-[13px] text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
          >
            ← 返回作品
          </Link>
          <Link
            href={`/projects/${project.id}/publish-pack`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            查看发布包
          </Link>
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em] break-words">
            {project.title}
          </h1>
          <p className="text-[13px] text-muted-foreground">
            选择平台批量生成内容，再逐个平台编辑并检查。
          </p>
        </div>

        <ProjectStepNav projectId={project.id} activeStep="variants" />

        <VariantsWorkspace
          projectId={project.id}
          title={project.title}
          initialVariants={initialVariants}
          initialActivePlatform={activePlatform}
          checks={checks}
          availability={aiAvailability}
          coverPreview={firstAsset ? assetFileUrl(project.id, firstAsset.id) : null}
          coverKind={firstAsset && isVideoMime(firstAsset.mimeType) ? "video" : "image"}
        />
      </main>
    </div>
  );
}
