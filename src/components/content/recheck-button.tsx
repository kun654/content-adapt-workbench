"use client";

import { useActionState } from "react";
import { recheckVariantAction, type RecheckVariantState } from "@/app/actions/content";
import { Button } from "@/components/ui/button";

export function RecheckButton({ projectId, platform }: { projectId: string; platform: string }) {
  const [state, action, pending] = useActionState<RecheckVariantState | undefined, FormData>(
    recheckVariantAction,
    undefined,
  );

  return (
    <form
      action={action}
      data-checked-at={state?.checkedAt ?? "initial"}
      className="flex shrink-0 flex-col items-end gap-1"
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="platform" value={platform} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "检查中…" : "重新检查"}
      </Button>
      {state?.message ? (
        <span role="status" className="text-[11px] text-muted-foreground">
          {state.message}
        </span>
      ) : null}
      {state?.error ? (
        <span role="alert" className="text-[11px] text-destructive">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
