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

export const metadata: Metadata = {
  title: "新建内容项目 · 创作工作台",
};

export default function NewProjectPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <Link
          href="/workspace"
          className="w-fit rounded-[3px] border border-border bg-card/70 px-3 py-1.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
        >
          ← 返回工作台
        </Link>
        <Card className="border-border bg-card">
          <CardHeader className="gap-2">
            <CardTitle className="text-2xl font-bold tracking-[-0.02em]">
              <h1>新建内容项目</h1>
            </CardTitle>
            <CardDescription>填入主稿标题和正文或口播稿，先保存为内容项目。</CardDescription>
          </CardHeader>
          <CardContent>
            <ProjectForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
