"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  generateProjectReviewAdviceAction,
  type ProjectReviewActionState,
} from "@/app/actions/review";
import { Button } from "@/components/ui/button";

export function ProjectReviewAiButton({
  projectId,
  availability,
  disabled = false,
}: {
  projectId: string;
  availability: {
    available: boolean;
    modelValid: boolean;
    message: string | null;
  };
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<
    ProjectReviewActionState | undefined,
    FormData
  >(generateProjectReviewAdviceAction, undefined);
  const unavailable = !availability.available;

  return (
    <div className="flex flex-col items-start gap-2">
      <form action={action}>
        <input type="hidden" name="projectId" value={projectId} />
        <Button type="submit" variant="outline" disabled={unavailable || disabled || pending}>
          {pending ? "AI 生成中…" : "AI 复盘建议"}
        </Button>
      </form>
      {unavailable && availability.message ? (
        <p
          role="status"
          data-testid="review-ai-unavailable-hint"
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
          data-testid="review-ai-message"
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
