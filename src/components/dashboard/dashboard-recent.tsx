import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ContentProject } from "@/lib/projects/service";
import { projectStatusLabel } from "@/lib/publish/types";
import { formatDateTime, formatExcerpt } from "@/lib/shared/format";

export function DashboardRecent({ projects }: { projects: ContentProject[] }) {
  return (
    <section aria-label="最近内容" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">最近内容</h2>
        <Link
          href="/workspace"
          className="text-sm text-[var(--color-brand-ink)] hover:underline"
        >
          查看全部项目
        </Link>
      </div>
      <Card className="border-border/70 bg-card/95">
        <CardHeader className="sr-only">
          <CardTitle>最近内容</CardTitle>
          <CardDescription>按最近更新时间展示的内容项目。</CardDescription>
        </CardHeader>
        <CardContent>
          {projects.length === 0 ? (
            <div
              data-testid="recent-empty"
              className="flex flex-col gap-3 rounded-[16px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground"
            >
              <p>还没有内容项目。创建第一个项目，开始适配四个平台的版本。</p>
              <Link
                href="/projects/new"
                className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
              >
                创建第一个内容项目
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-border/60">
              {projects.map((project) => (
                <li
                  key={project.id}
                  data-testid={`recent-project-${project.id}`}
                  className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/projects/${project.id}`}
                      className="min-w-0 break-words text-sm font-semibold outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/25"
                    >
                      {project.title}
                    </Link>
                    <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {projectStatusLabel(project.status)}
                    </span>
                  </div>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {formatExcerpt(project.body, 80)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    更新于 {formatDateTime(project.updatedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
