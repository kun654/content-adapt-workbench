"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <p className="text-sm font-medium text-muted-foreground">出错了</p>
      <h1 className="text-2xl font-semibold">操作没有完成</h1>
      <p className="text-sm text-muted-foreground">请重试；如果问题持续出现，请刷新页面或稍后再试。</p>
      <Button type="button" variant="outline" onClick={reset}>
        重试
      </Button>
    </main>
  );
}
