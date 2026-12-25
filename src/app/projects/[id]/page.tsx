import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/shared/format";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";

export const metadata: Metadata = {
  title: "内容项目 · 创作工作台",
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }

  const project = await getProject(user.id, id);
  if (!project) {
    notFound();
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-muted/30">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
        <Link
          href="/workspace"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← 返回工作台
        </Link>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              <h1>{project.title}</h1>
            </CardTitle>
            <CardDescription>
              状态：{project.status === "draft" ? "草稿" : project.status} · 保存于{" "}
              {formatDateTime(project.updatedAt)} · 创建于 {formatDateTime(project.createdAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">母稿正文/口播稿</h2>
              <div className="rounded-lg border bg-background p-4">
                <p className="text-sm leading-7 whitespace-pre-wrap">{project.body}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <DeleteProjectButton projectId={project.id} />
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
