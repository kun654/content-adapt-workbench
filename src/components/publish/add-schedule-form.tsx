"use client";

import { useActionState, useId } from "react";
import {
  createCalendarEntryAction,
  type PublishFormState,
} from "@/app/actions/publish";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PLATFORMS, type PlatformId } from "@/lib/content/platforms";

const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15";

export type ScheduleProjectOption = {
  id: string;
  title: string;
};

export function AddScheduleForm({
  projects,
  projectId,
  defaultPlatform = "xiaohongshu",
  submitLabel = "新建排期",
}: {
  projects?: ScheduleProjectOption[];
  projectId?: string;
  defaultPlatform?: PlatformId;
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState<PublishFormState | undefined, FormData>(
    createCalendarEntryAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.message && !state.saved ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {projects ? (
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={`${idPrefix}-project`}>内容项目</Label>
            <select
              id={`${idPrefix}-project`}
              name="projectId"
              defaultValue=""
              aria-invalid={state?.errors?.projectId ? true : undefined}
              className={selectClassName}
            >
              <option value="">选择内容项目</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
            {state?.errors?.projectId ? (
              <p className="text-sm text-destructive">{state.errors.projectId}</p>
            ) : null}
          </div>
        ) : (
          <input type="hidden" name="projectId" value={projectId ?? ""} />
        )}

        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={`${idPrefix}-platform`}>发布平台</Label>
          <select
            id={`${idPrefix}-platform`}
            name="platform"
            defaultValue={defaultPlatform}
            aria-invalid={state?.errors?.platform ? true : undefined}
            className={selectClassName}
          >
            {PLATFORMS.map((platform) => (
              <option key={platform.id} value={platform.id}>
                {platform.name}
              </option>
            ))}
          </select>
          {state?.errors?.platform ? (
            <p className="text-sm text-destructive">{state.errors.platform}</p>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
          <Label htmlFor={`${idPrefix}-scheduled-at`}>计划发布时间</Label>
          <Input
            id={`${idPrefix}-scheduled-at`}
            name="scheduledAt"
            type="datetime-local"
            aria-invalid={state?.errors?.scheduledAt ? true : undefined}
          />
          <p className="text-xs text-muted-foreground">
            按本地时区（Asia/Shanghai）填写与展示。
          </p>
          {state?.errors?.scheduledAt ? (
            <p className="text-sm text-destructive">{state.errors.scheduledAt}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : submitLabel}
        </Button>
        {state?.saved && state.message ? (
          <p
            role="status"
            className="rounded-full border border-border/70 bg-[var(--color-success-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-success)]"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
