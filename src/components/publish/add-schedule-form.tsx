"use client";

import { useActionState, useEffect, useId, useState } from "react";
import {
  createCalendarEntryAction,
  type PublishFormState,
} from "@/app/actions/publish";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PlatformBadge } from "@/components/shared/platform-badge";
import { PLATFORMS, type PlatformId } from "@/lib/content/platforms";
import { DateTimeFields } from "./date-time-fields";

const selectClassName =
  "h-10 w-full min-w-0 rounded-[4px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15";

export type ScheduleProjectOption = {
  id: string;
  title: string;
};

export function AddScheduleForm({
  projects,
  projectId,
  defaultPlatform = "xiaohongshu",
  defaultPlatforms,
  submitLabel = "新建排期",
  defaultDateKey,
  defaultTime = "09:00",
  defaultAutoPublish = true,
  onSaved,
}: {
  projects?: ScheduleProjectOption[];
  projectId?: string;
  defaultPlatform?: PlatformId;
  defaultPlatforms?: PlatformId[];
  submitLabel?: string;
  defaultDateKey?: string;
  defaultTime?: string;
  defaultAutoPublish?: boolean;
  onSaved?: () => void;
}) {
  const [state, action, pending] = useActionState<PublishFormState | undefined, FormData>(
    createCalendarEntryAction,
    undefined,
  );
  const idPrefix = useId();
  const initialPlatforms =
    defaultPlatforms && defaultPlatforms.length > 0 ? defaultPlatforms : [defaultPlatform];
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>(initialPlatforms);
  const [autoPublish, setAutoPublish] = useState(defaultAutoPublish);

  useEffect(() => {
    if (state?.saved && state.message) onSaved?.();
  }, [state?.saved, state?.message, onSaved]);

  const togglePlatform = (platform: PlatformId) => {
    setSelectedPlatforms((current) =>
      current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform],
    );
  };

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.message && !state.saved ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-4">
        {projects ? (
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={`${idPrefix}-project`}>作品</Label>
            <select
              id={`${idPrefix}-project`}
              name="projectId"
              defaultValue=""
              aria-invalid={state?.errors?.projectId ? true : undefined}
              className={selectClassName}
            >
              <option value="">选择作品</option>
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
          <div className="flex items-center justify-between gap-2">
            <Label>发布平台（可多选）</Label>
            <button
              type="button"
              onClick={() =>
                setSelectedPlatforms(
                  selectedPlatforms.length === PLATFORMS.length
                    ? []
                    : PLATFORMS.map((platform) => platform.id),
                )
              }
              className="text-xs font-medium text-[var(--color-brand-ink)] hover:underline"
            >
              {selectedPlatforms.length === PLATFORMS.length ? "取消全选" : "全选"}
            </button>
          </div>
          <div
            role="group"
            aria-label="发布平台"
            className="flex flex-wrap gap-2"
          >
            {PLATFORMS.map((platform) => {
              const checked = selectedPlatforms.includes(platform.id);
              return (
                <label
                  key={platform.id}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-[3px] border px-2.5 text-[13px] font-medium transition-colors ${
                    checked
                      ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-canvas)]"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="platforms"
                    value={platform.id}
                    checked={checked}
                    onChange={() => togglePlatform(platform.id)}
                    className="size-3.5 accent-[var(--color-brand)]"
                  />
                  <PlatformBadge platform={platform.id} size="sm" showName={false} />
                  {platform.name}
                </label>
              );
            })}
          </div>
          {state?.errors?.platforms || state?.errors?.platform ? (
            <p className="text-sm text-destructive">
              {state.errors.platforms ?? state.errors.platform}
            </p>
          ) : null}
        </div>

        <DateTimeFields
          name="scheduledAt"
          label="计划发布时间"
          idPrefix={`${idPrefix}-scheduled`}
          defaultDate={defaultDateKey}
          defaultTime={defaultTime}
          invalid={Boolean(state?.errors?.scheduledAt)}
          hint="北京时间"
        />
        {state?.errors?.scheduledAt ? (
          <p className="text-sm text-destructive">{state.errors.scheduledAt}</p>
        ) : null}

        <label className="flex items-start gap-2.5 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/45 p-3">
          <input
            type="checkbox"
            name="autoPublish"
            value="true"
            checked={autoPublish}
            onChange={(event) => setAutoPublish(event.target.checked)}
            className="mt-0.5 size-4 accent-[var(--color-brand)]"
          />
          <span>
            <span className="block text-[13px] font-medium">到点自动发布</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              到点且开启自动化时，将按排期写入本地发布结果并更新作品状态；不会自动点击平台发布。
            </span>
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : submitLabel}
        </Button>
        {state?.saved && state.message ? (
          <p
            role="status"
            className="rounded-[3px] border border-border bg-[var(--color-success-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-success)]"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
