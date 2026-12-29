"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  generateEnhancedWeeklyReportAction,
  type ReportActionState,
} from "@/app/actions/reports";
import { Button } from "@/components/ui/button";

export function EnhancedReportButton({
  availability,
}: {
  availability: {
    available: boolean;
    modelValid: boolean;
    message: string | null;
  };
}) {
  const [state, action, pending] = useActionState<ReportActionState | undefined, FormData>(
    generateEnhancedWeeklyReportAction,
    undefined,
  );
  const disabled = !availability.available;

  return (
    <div className="flex flex-col items-start gap-2">
      <form action={action}>
        <Button type="submit" variant="outline" disabled={disabled || pending}>
          {pending ? "AI 生成中…" : "AI 增强周报"}
        </Button>
      </form>
      {disabled && availability.message ? (
        <p
          role="status"
          data-testid="ai-report-unavailable-hint"
          className="max-w-xs rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/55 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          {availability.message}
          {!availability.modelValid ? (
            <>
              {" "}
              <Link href="/settings/model" className="text-[var(--color-brand-ink)] hover:underline">
                前往模型设置
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {state?.message ? (
        <span
          role={state.ok ? "status" : "alert"}
          data-testid="ai-report-message"
          className={
            state.ok
              ? "rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1 text-xs font-medium text-[var(--color-success)]"
              : "rounded-full border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1 text-xs font-medium text-destructive"
          }
        >
          {state.message}
        </span>
      ) : null}
    </div>
  );
}
