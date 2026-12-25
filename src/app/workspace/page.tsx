import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { listProjects } from "@/lib/projects/service";

export const metadata: Metadata = {
  title: "工作台 · 创作工作台",
};

function excerpt(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > 120 ? `${trimmed.slice(0, 120)}…` : trimmed;
}

export default async function WorkspacePage() {
  const user = await requireUser();
  const projects = await listProjects(user.id);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-sm font-semibold">创作工作台</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              退出登录
            </Button>
          </form>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">我的内容项目</h1>
            <p className="text-sm text-muted-foreground">粘贴一份母稿，后续可适配到小红书、公众号、抖音、视频号。</p>
          </div>
          <Link href="/projects/new" className={buttonVariants()}>
            新建内容项目
          </Link>
        </div>

        {projects.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">还没有内容项目</CardTitle>
              <CardDescription>新建一个内容项目，把母稿标题和正文或口播稿存进来。</CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}>
                创建第一个内容项目
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {projects.map((project) => (
              <li key={project.id}>
                <Link
                  href={`/projects/${project.id}`}
                  className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Card className="transition-colors hover:bg-muted/40">
                    <CardHeader>
                      <CardTitle className="text-base">
                        <h2>{project.title}</h2>
                      </CardTitle>
                      <CardDescription>保存于 {formatDateTime(project.updatedAt)}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="line-clamp-2 text-sm whitespace-pre-line text-muted-foreground">
                        {excerpt(project.body)}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
