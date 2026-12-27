"use client";

import { useActionState } from "react";
import {
  initializeVariantAction,
  type InitVariantState,
} from "@/app/actions/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function VariantInitializer({
  projectId,
  platform,
}: {
  projectId: string;
  platform: string;
}) {
  const [masterState, masterAction, masterPending] = useActionState<
    InitVariantState | undefined,
    FormData
  >(initializeVariantAction, undefined);
  const [blankState, blankAction, blankPending] = useActionState<
    InitVariantState | undefined,
    FormData
  >(initializeVariantAction, undefined);

  return (
    <div className="flex flex-col gap-4">
      {masterState?.message ? (
        <Alert variant="destructive">
          <AlertDescription>{masterState.message}</AlertDescription>
        </Alert>
      ) : null}
      {blankState?.message ? (
        <Alert variant="destructive">
          <AlertDescription>{blankState.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <form
          action={masterAction}
          className="motion-lift flex flex-col justify-between gap-4 rounded-[18px] border border-border/70 bg-[var(--color-surface-muted)]/60 p-5"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="mode" value="master" />
          <p className="text-sm leading-relaxed text-muted-foreground">
            以母稿标题作为第 1 个标题候选，母稿正文作为正文。
          </p>
          <div>
            <Button type="submit" disabled={masterPending || blankPending}>
              {masterPending ? "初始化中…" : "从母稿初始化"}
            </Button>
          </div>
        </form>
        <form
          action={blankAction}
          className="motion-lift flex flex-col justify-between gap-4 rounded-[18px] border border-border/70 bg-[var(--color-surface-muted)]/60 p-5"
        >
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="mode" value="blank" />
          <p className="text-sm leading-relaxed text-muted-foreground">
            从空白版本开始，自行填写标题、正文和发布信息。
          </p>
          <div>
            <Button type="submit" variant="outline" disabled={masterPending || blankPending}>
              {blankPending ? "初始化中…" : "新建空白版本"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
