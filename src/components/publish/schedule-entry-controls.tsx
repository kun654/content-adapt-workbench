"use client";

import { useActionState, useId } from "react";
import {
  deleteCalendarEntryAction,
  updateCalendarEntryAction,
  type PublishFormState,
} from "@/app/actions/publish";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DateTimeFields } from "./date-time-fields";

export function ScheduleEntryControls({
  entryId,
  scheduledAtValue,
}: {
  entryId: string;
  scheduledAtValue: string;
}) {
  const [updateState, updateAction, updatePending] = useActionState<
    PublishFormState | undefined,
    FormData
  >(updateCalendarEntryAction, undefined);
  const [deleteState, deleteAction, deletePending] = useActionState<
    PublishFormState | undefined,
    FormData
  >(deleteCalendarEntryAction, undefined);
  const idPrefix = useId();

  return (
    <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
      <form action={updateAction} noValidate className="flex flex-col gap-2">
        <input type="hidden" name="id" value={entryId} />
        <DateTimeFields
          name="scheduledAt"
          label="修改排期时间"
          idPrefix={`${idPrefix}-time`}
          defaultValue={scheduledAtValue}
          invalid={Boolean(updateState?.errors?.scheduledAt || updateState?.errors?.id)}
          hint="北京时间"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={updatePending}>
            {updatePending ? "保存中…" : "保存排期"}
          </Button>
          {updateState?.saved && updateState.message ? (
            <span role="status" className="text-xs font-medium text-[var(--color-success)]">
              {updateState.message}
            </span>
          ) : null}
        </div>
        {(updateState?.errors?.scheduledAt ||
          updateState?.errors?.id ||
          (updateState?.message && !updateState.saved)) && (
          <Alert variant="destructive">
            <AlertDescription className="text-xs">
              {updateState.errors?.scheduledAt ??
                updateState.errors?.id ??
                updateState.message}
            </AlertDescription>
          </Alert>
        )}
      </form>

      <form action={deleteAction} noValidate className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={entryId} />
        <Button type="submit" variant="destructive" size="sm" disabled={deletePending}>
          {deletePending ? "删除中…" : "删除排期"}
        </Button>
        {deleteState?.errors?.id || deleteState?.message ? (
          <span role="alert" className="text-xs text-destructive">
            {deleteState.errors?.id ?? deleteState.message}
          </span>
        ) : null}
      </form>
    </div>
  );
}
