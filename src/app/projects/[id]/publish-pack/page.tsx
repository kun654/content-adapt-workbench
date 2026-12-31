import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublishPlatformCard } from "@/components/publish/publish-platform-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { buildPublishPack } from "@/lib/content/publish-pack";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";

export const metadata: Metadata = {
  title: "发布包 · 创作工作台",
};

export default async function PublishPackPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }
  const project = await getProject(id);
  if (!project) {
    notFound();
  }
  const pack = await buildPublishPack(id);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="motion-rise-in flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/projects/${project.id}`}
            className="rounded-[3px] border border-border bg-card/70 px-3 py-1.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
          >
            ← 返回项目
          </Link>
          <Link
            href={`/projects/${project.id}/variants`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            编辑各平台内容与素材
          </Link>
        </div>

        <div className="motion-rise-in flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
              {project.title} · 发布包
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              按平台汇总选定标题、正文、标签、简介、封面文案与图片顺序；可逐字段复制，或导出下载。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/projects/${project.id}/publish-pack?format=markdown`}
              className={buttonVariants({ size: "sm" })}
            >
              导出 Markdown
            </a>
            <a
              href={`/api/projects/${project.id}/publish-pack?format=json`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              导出 JSON
            </a>
          </div>
        </div>

        <p className="motion-rise-in text-xs text-muted-foreground">
          每次导出都会保存一份发布包快照并生成版本号。
        </p>

        {pack.platforms.length === 0 ? (
          <Alert>
            <AlertDescription>
              还没有各平台内容。先到
              <Link
                href={`/projects/${project.id}/variants`}
                className="mx-1 font-medium underline underline-offset-4"
              >
                各平台内容与素材
              </Link>
              为至少一个平台创建版本。
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[150px_minmax(0,1fr)] lg:items-start">
            <nav
              aria-label="平台目录"
              className="glass-surface motion-fade-in sticky top-6 hidden rounded-[4px] p-2 lg:block"
            >
              <ul className="flex flex-col gap-0.5">
                {pack.platforms.map((platform) => (
                  <li key={platform.platform}>
                    <a
                      href={`#platform-${platform.platform}`}
                      className="block rounded-[3px] px-3 py-1.5 text-sm text-muted-foreground transition-colors duration-[var(--motion-duration-fast)] hover:bg-card hover:text-foreground"
                    >
                      {platform.platformName}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="motion-rise-in flex min-w-0 flex-col gap-5">
              {pack.platforms.map((platform) => (
                <div key={platform.platform} id={`platform-${platform.platform}`} className="scroll-mt-6">
                  <PublishPlatformCard projectId={project.id} platform={platform} />
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
