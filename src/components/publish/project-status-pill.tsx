"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import { updateProjectStatusAction } from "@/app/actions/publish";
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
} from "@/lib/publish/types";

function pillClass(status: string): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "pending") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-[var(--color-surface-muted)]/70 text-muted-foreground";
}

export function ProjectStatusPill({
  projectId,
  status,
  testId,
}: {
  projectId: string;
  status: string;
  testId?: string;
}) {
  const [current, setCurrent] = useState(status);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCurrent(status);
  }, [status]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1800);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const save = (next: ProjectStatus) => {
    if (next === current || pending) {
      setOpen(false);
      return;
    }
    const previous = current;
    setCurrent(next);
    setOpen(false);
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("projectId", projectId);
      formData.set("status", next);
      try {
        const result = await updateProjectStatusAction(undefined, formData);
        if (result?.saved) {
          setSaved(true);
          return;
        }
        setCurrent(previous);
        setError(
          result?.errors?.status ??
            result?.errors?.projectId ??
            result?.message ??
            "项目状态更新失败，请稍后重试。",
        );
      } catch {
        setCurrent(previous);
        setError("项目状态更新失败，请稍后重试。");
      }
    });
  };

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0" data-testid={testId}>
      <button
        type="button"
        aria-label={`项目状态：${PROJECT_STATUS_LABELS[current as ProjectStatus] ?? current}，点击修改`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity outline-none disabled:opacity-70",
          pillClass(current),
        )}
      >
        {PROJECT_STATUS_LABELS[current as ProjectStatus] ?? current}
        <ChevronDown className="size-3" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="选择项目状态"
          className="absolute right-0 top-full z-30 mt-1.5 w-32 rounded-[14px] border border-border/70 bg-card p-1 shadow-[var(--shadow-float)]"
        >
          {PROJECT_STATUSES.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === current}
              onClick={() => save(option)}
              className={cn(
                "flex min-h-9 w-full items-center justify-between gap-2 rounded-[10px] px-2.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--color-fill-2)]",
                option === current ? "font-semibold" : "",
              )}
            >
              {PROJECT_STATUS_LABELS[option]}
              {option === current ? (
                <Check className="size-3.5 text-[var(--color-brand-ink)]" aria-hidden="true" />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-destructive/30 bg-card px-4 py-2 text-xs text-destructive shadow-[var(--shadow-float)]"
        >
          {error}
        </div>
      ) : saved ? (
        <span role="status" className="sr-only">
          项目状态已更新。
        </span>
      ) : null}
    </div>
  );
}
