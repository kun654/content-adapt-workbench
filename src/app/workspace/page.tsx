import type { Metadata } from "next";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "工作台 · 创作工作台",
};

export default async function WorkspacePage() {
  const user = await requireUser();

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

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              <h1>欢迎回来</h1>
            </CardTitle>
            <CardDescription>
              你的工作台已就绪。接下来会在这里管理内容项目、平台版本与发布计划。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">暂无内容项目。创建内容项目功能将在下一阶段上线。</p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
