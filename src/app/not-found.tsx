import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold">页面不存在或无权访问</h1>
      <p className="text-sm text-muted-foreground">你访问的内容不存在，或者你没有权限查看。</p>
      <Link href="/workspace" className={buttonVariants({ variant: "outline" })}>
        返回工作台
      </Link>
    </main>
  );
}
