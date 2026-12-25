import type { Metadata } from "next";
import Link from "next/link";
import { ProjectForm } from "@/components/projects/project-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "新建内容项目 · 创作工作台",
};

export default async function NewProjectPage() {
  await requireUser();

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
              <h1>新建内容项目</h1>
            </CardTitle>
            <CardDescription>填入母稿标题和正文或口播稿，先保存为内容项目。</CardDescription>
          </CardHeader>
          <CardContent>
            <ProjectForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
