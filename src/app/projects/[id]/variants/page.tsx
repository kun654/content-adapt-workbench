import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetManager } from "@/components/content/asset-manager";
import { AiVariantActions } from "@/components/content/ai-variant-actions";
import { PlatformTabs } from "@/components/content/platform-tabs";
import { VariantCheckPanel } from "@/components/content/variant-check-panel";
import { VariantForm } from "@/components/content/variant-form";
import { VariantInitializer } from "@/components/content/variant-initializer";
import { ProjectStepNav } from "@/components/projects/project-step-nav";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAssets } from "@/lib/assets/service";
import { PLATFORMS, getPlatformConfig, isPlatformId } from "@/lib/content/platforms";
import { checkVariant } from "@/lib/content/rules/service";
import { listVariants } from "@/lib/content/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { formatDateTime } from "@/lib/shared/format";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";

export const metadata: Metadata = {
  title: "平台版本与素材 · 创作工作台",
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
  const activeConfig = getPlatformConfig(activePlatform)!;

  const [variants, assetRows, aiAvailability] = await Promise.all([
    listVariants(id),
    listAssets(id),
    getWorkbenchAiAvailability(),
  ]);
  const activeVariant = variants.find((variant) => variant.platform === activePlatform) ?? null;
  const checks = activeVariant ? await checkVariant(id, activePlatform) : null;
  const assets = assetRows.map((asset) => ({
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
    size: asset.size,
    sortOrder: asset.sortOrder,
  }));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="motion-rise-in flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/projects/${project.id}`}
            className="rounded-full border border-border/70 bg-card/70 px-3 py-1.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
          >
            ← 返回项目
          </Link>
          <Link
            href={`/projects/${project.id}/publish-pack`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            查看发布包
          </Link>
        </div>

        <div className="motion-rise-in flex flex-col gap-1.5">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] break-words">
            {project.title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            为每个平台维护独立版本，保存后可查看规格与合规检查。
          </p>
        </div>

        <div className="motion-rise-in">
          <ProjectStepNav projectId={project.id} activeStep="variants" />
        </div>

        <div className="motion-rise-in">
          <PlatformTabs
            projectId={project.id}
            activePlatform={activePlatform}
            variantPlatforms={variants.map((variant) => variant.platform)}
          />
        </div>

        <Card className="motion-rise-in border-border/70 bg-card/95">
          <CardHeader className="gap-2">
            <CardTitle className="text-lg">
              <h2>AI 生成平台版本与合规建议</h2>
            </CardTitle>
            <CardDescription>
              由模型生成或重写当前平台版本并给出辅助合规建议；失败不会改动已有版本与手动编辑内容，规则检查与手动编辑始终可用。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AiVariantActions
              projectId={project.id}
              platform={activePlatform}
              platformName={activeConfig.name}
              hasActiveVariant={Boolean(activeVariant)}
              availability={aiAvailability}
            />
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div key={activePlatform} className="motion-rise-in min-w-0">
            <Card className="border-border/70 bg-card/95">
              <CardHeader className="gap-2">
                <CardTitle className="text-xl">
                  <h2>{activeConfig.name}版本</h2>
                </CardTitle>
                <CardDescription>
                  {activeConfig.fieldHint}
                  {activeVariant ? ` · 上次保存于 ${formatDateTime(activeVariant.updatedAt)}` : null}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {activeVariant ? (
                  <VariantForm
                    key={`${activePlatform}-${activeVariant.id}-${activeVariant.batch}`}
                    variant={activeVariant}
                  />
                ) : (
                  <VariantInitializer projectId={project.id} platform={activePlatform} />
                )}
              </CardContent>
            </Card>
          </div>

          {checks && activeVariant ? (
            <aside
              key={`${activePlatform}-check`}
              aria-label="发布前检查面板"
              className="motion-rise-in min-w-0 lg:sticky lg:top-6"
            >
              <VariantCheckPanel
                projectId={project.id}
                platform={activePlatform}
                report={checks}
              />
            </aside>
          ) : (
            <aside className="rounded-xl border border-dashed border-border/70 bg-card/50 p-5 text-sm leading-relaxed text-muted-foreground lg:sticky lg:top-6">
              初始化并保存该平台版本后，这里会显示规格与合规检查结果。
            </aside>
          )}
        </div>

        <Card className="motion-rise-in border-border/70 bg-card/95">
          <CardHeader className="gap-2">
            <CardTitle className="text-xl">
              <h2>图片素材</h2>
            </CardTitle>
            <CardDescription>上传后可以调整顺序或删除；发布包会按这里的顺序列出素材。</CardDescription>
          </CardHeader>
          <CardContent>
            <AssetManager projectId={project.id} assets={assets} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
