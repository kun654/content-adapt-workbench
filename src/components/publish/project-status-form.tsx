"use client";

import { useActionState, useId } from "react";
import {
  updateProjectStatusAction,
  type PublishFormState,
} from "@/app/actions/publish";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
} from "@/lib/publish/types";

const selectClassName =
  "h-9 w-full min-w-0 rounded-full border border-input bg-card/75 px-3 py-1.5 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15";

export function ProjectStatusForm({
  projectId,
  status,
  compact = false,
}: {
  projectId: string;
  status: string;
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState<PublishFormState | undefined, FormData>(
    updateProjectStatusAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <form action={action} noValidate className="flex flex-col gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-36 flex-1 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-status`} className="text-xs">
            项目状态
          </Label>
          <select
            id={`${idPrefix}-status`}
            name="status"
            defaultValue={status}
            aria-invalid={state?.errors?.status ? true : undefined}
            className={`${selectClassName} ${compact ? "h-9" : ""}`}
          >
            {PROJECT_STATUSES.map((option: ProjectStatus) => (
              <option key={option} value={option}>
                {PROJECT_STATUS_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" size="sm" disabled={pending} className="h-9">
          {pending ? "更新中…" : "更新状态"}
        </Button>
      </div>
      {state?.errors?.status || state?.errors?.projectId || state?.message ? (
        <p
          role={state.saved ? "status" : "alert"}
          className={`text-xs ${
            state.saved ? "text-[var(--color-success)]" : "text-destructive"
          }`}
        >
          {state.errors?.status ?? state.errors?.projectId ?? state.message}
        </p>
      ) : null}
    </form>
  );
}
