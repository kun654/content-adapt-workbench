"use client";

import { useActionState } from "react";
import {
  generateWeeklyReportAction,
  type ReportActionState,
} from "@/app/actions/reports";
import { Button } from "@/components/ui/button";

export function GenerateReportButton() {
  const [state, action, pending] = useActionState<ReportActionState | undefined, FormData>(
    generateWeeklyReportAction,
    undefined,
  );

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? "生成中…" : "生成本周周报"}
      </Button>
      {state?.message ? (
        <span
          role={state.ok ? "status" : "alert"}
          data-testid="report-generate-message"
          className={
            state.ok
              ? "rounded-[3px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1 text-xs font-medium text-[var(--color-success)]"
              : "rounded-[3px] border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1 text-xs font-medium text-destructive"
          }
        >
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
