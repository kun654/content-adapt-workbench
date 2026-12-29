"use client";

import { useActionState, useId } from "react";
import {
  createTrackAction,
  type ResearchFormActionState,
} from "@/app/actions/research";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PLATFORMS } from "@/lib/content/platforms";

export function TrackCreateForm() {
  const [state, action, pending] = useActionState<ResearchFormActionState | undefined, FormData>(
    createTrackAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <form data-testid="track-create-form" action={action} noValidate className="flex flex-col gap-4">
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-name`}>赛道名称</Label>
          <Input
            id={`${idPrefix}-name`}
            name="name"
            placeholder="例如：职场成长"
            maxLength={60}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-keywords`}>赛道关键词（逗号或换行分隔）</Label>
          <Input
            id={`${idPrefix}-keywords`}
            name="keywords"
            placeholder="例如：求职, 面试, 简历"
            maxLength={300}
          />
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">目标平台（至少选择一个）</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PLATFORMS.map((platform) => (
            <label
              key={platform.id}
              htmlFor={`${idPrefix}-platform-${platform.id}`}
              className="flex items-center gap-2 rounded-[10px] border border-border/70 bg-card/70 px-3 py-2 text-sm"
            >
              <input
                id={`${idPrefix}-platform-${platform.id}`}
                type="checkbox"
                name="platforms"
                value={platform.id}
                defaultChecked
                className="size-4 accent-[var(--color-brand-ink)]"
              />
              <span>平台：{platform.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>赛道描述（可选）</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          placeholder="例如：面向 0–5 年职场人的成长与求职内容"
          maxLength={200}
        />
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存赛道"}
        </Button>
      </div>
    </form>
  );
}
