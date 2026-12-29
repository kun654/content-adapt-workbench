import type { Metadata } from "next";
import Link from "next/link";
import { Activity, ArrowRight, FolderOpen, PenLine } from "lucide-react";
import { AgentSidebar } from "@/components/agent/agent-sidebar";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listProjects } from "@/lib/projects/service";
import { projectStatusLabel } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agent 对话 · 创作工作台",
};

export default async function AgentPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string | string[] }>;
}) {
  const query = await searchParams;
  const requestedId = typeof query.project === "string" ? query.project : "";
  const projects = await listProjects();
  const selected =
    projects.find((project) => project.id === requestedId) ?? projects[0] ?? null;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="Agent"
          title="Agent 对话"
          description="选择一个内容项目，与写作 Agent 一起完成写稿、改稿与平台适配。对话、工具调用、长期记忆与人工审批继续使用现有 Agent 运行时；未配置模型或未启动 Worker 时会显示降级提示。"
          actions={
            <>
              <Link
                href="/xray"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Activity className="size-4" aria-hidden="true" />
                运行观测
              </Link>
              <Link
                href="/projects/new"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <PenLine className="size-4" aria-hidden="true" />
                新建内容项目
              </Link>
            </>
          }
        />

        <div className="grid gap-5 xl:grid-cols-[270px_minmax(0,1fr)] xl:items-start">
          <aside
            aria-label="选择内容项目"
            className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">内容项目</h2>
              <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/60 px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                {projects.length} 个
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Agent 会读取当前项目的母稿、平台版本与记忆，再给出写作建议或调用受审批保护的工具。
            </p>

            {projects.length === 0 ? (
              <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-border/70 p-3 text-xs leading-relaxed text-muted-foreground">
                <p>还没有内容项目。先创建一个项目，再回来和 Agent 对话。</p>
                <Link
                  href="/projects/new"
                  className="font-medium text-[var(--color-brand-ink)] hover:underline"
                >
                  创建第一个内容项目 →
                </Link>
              </div>
            ) : (
              <ul className="flex max-h-[260px] flex-col gap-1 overflow-y-auto pr-0.5 xl:max-h-none xl:overflow-visible">
                {projects.map((project) => {
                  const isActive = selected?.id === project.id;
                  return (
                    <li key={project.id}>
                      <Link
                        href={`/agent?project=${project.id}`}
                        aria-current={isActive ? "page" : undefined}
                        className={`flex flex-col gap-1 rounded-[14px] border px-3 py-2.5 outline-none transition-colors duration-[var(--motion-duration-fast)] ${
                          isActive
                            ? "border-[color-mix(in_oklab,var(--color-brand)_35%,transparent)] bg-[var(--color-brand-soft)]/65"
                            : "border-transparent hover:border-border/60 hover:bg-[var(--color-surface-muted)]/45"
                        }`}
                      >
                        <span
                          className={`line-clamp-2 text-sm leading-snug font-medium ${
                            isActive ? "text-[var(--color-brand-ink)]" : "text-foreground"
                          }`}
                        >
                          {project.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {projectStatusLabel(project.status)} ·{" "}
                          {formatDateTime(project.updatedAt)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            {selected ? (
              <>
                <section
                  aria-label="当前对话项目"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-border/70 bg-card/95 px-4 py-3 shadow-[var(--shadow-card)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                    >
                      <FolderOpen className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        当前对话项目
                      </p>
                      <p className="truncate text-sm font-semibold">{selected.title}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${selected.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-card px-3 text-xs font-medium transition-colors hover:bg-[var(--color-surface-muted)]"
                    >
                      查看项目
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href={`/projects/${selected.id}/variants`}
                      className="inline-flex h-8 items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium transition-colors hover:bg-[var(--color-surface-muted)]"
                    >
                      平台版本
                    </Link>
                  </div>
                </section>

                <AgentSidebar projectId={selected.id} variant="page" />
              </>
            ) : (
              <Card className="border-border/70 bg-card/95">
                <CardHeader>
                  <CardTitle className="text-lg">
                    <h2>选择一个内容项目开始对话</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Agent 对话需要绑定具体内容项目，才能读取母稿与平台版本上下文。创建项目后返回本页即可开始。
                  </p>
                  <Link
                    href="/projects/new"
                    className={buttonVariants({ variant: "outline", className: "w-fit" })}
                  >
                    创建内容项目
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
