"use client";

import { useState } from "react";
import { deleteProjectAction } from "@/app/actions/projects";
import { Button } from "@/components/ui/button";

export function DeleteProjectButton({ projectId }: { projectId: string }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
        删除项目
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-label="确认删除"
      className="flex flex-col gap-3 rounded-[14px] border border-destructive/20 bg-[var(--color-danger-soft)] p-4"
    >
      <p className="text-sm text-destructive">确认删除？删除后不可恢复。</p>
      <div className="flex flex-wrap gap-2">
        <form action={deleteProjectAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <Button type="submit" variant="destructive">
            确认删除
          </Button>
        </form>
        <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
          取消
        </Button>
      </div>
    </div>
  );
}
