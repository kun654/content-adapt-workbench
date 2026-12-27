"use client";

import { useActionState } from "react";
import { markPublishedAction, type PublishFormState } from "@/app/actions/publish";
import { Button } from "@/components/ui/button";

export function MarkPublishedForm({
  projectId,
  platform,
}: {
  projectId: string;
  platform: string;
}) {
  const [state, action, pending] = useActionState<PublishFormState | undefined, FormData>(
    markPublishedAction,
    undefined,
  );

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="platform" value={platform} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "标记中…" : "标记已发布"}
      </Button>
      {state?.message && !state.saved ? (
        <span role="alert" className="text-xs text-destructive">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
