"use client";

import { useActionState } from "react";
import { loadDemoDataAction, type DemoDataState } from "@/app/actions/traffic";
import { Button } from "@/components/ui/button";

export function DemoDataButton() {
  const [state, action, pending] = useActionState<DemoDataState | undefined, FormData>(
    loadDemoDataAction,
    undefined,
  );

  return (
    <div className="flex flex-col gap-2">
      <form action={action} className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "加载中…" : "加载演示数据"}
        </Button>
        <span className="text-xs leading-relaxed text-muted-foreground">
          4 个平台 × 近 7 天，共 28 条确定性记录（source=demo）。
        </span>
      </form>
      {state?.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          data-testid="demo-data-message"
          className={
            state.ok
              ? "w-fit rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-success)]"
              : "w-fit rounded-full border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1.5 text-xs font-medium text-destructive"
          }
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
