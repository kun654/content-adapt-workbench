"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import { updateProjectStatusAction } from "@/app/actions/publish";
import { StatusDot } from "@/components/shared/platform-badge";
import { PROJECT_STATUSES, type ProjectStatus } from "@/lib/publish/types";
import { STATUS_THEME, projectStatusToUnified } from "@/lib/shared/platform-theme";

export function ProjectStatusPill({
  projectId,
  status,
  testId,
}: {
  projectId: string;
  status: string;
  testId?: string;
}) {
  const [override, setOverride] = useState<{ base: string; value: string } | null>(null);
  const current = override && override.base === status ? override.value : status;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement | null>(null);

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
    setOverride({ base: status, value: next });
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
        setOverride({ base: status, value: previous });
        setError(
          result?.errors?.status ??
            result?.errors?.projectId ??
            result?.message ??
            "项目状态更新失败，请稍后重试。",
        );
      } catch {
        setOverride({ base: status, value: previous });
        setError("项目状态更新失败，请稍后重试。");
      }
    });
  };

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0" data-testid={testId}>
      <button
        type="button"
        aria-label={`项目状态：${STATUS_THEME[projectStatusToUnified(current)].label}，点击修改`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex min-h-7 items-center gap-1 rounded-[3px] border border-border bg-card px-2 py-1 text-xs font-medium transition-colors outline-none hover:border-[var(--color-separator-strong)] disabled:opacity-70",
        )}
      >
        <StatusDot status={projectStatusToUnified(current)} />
        <ChevronDown className="size-3 text-muted-foreground" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="选择项目状态"
          className="absolute right-0 top-full z-30 mt-1.5 w-32 rounded-[4px] border border-border bg-card p-1 shadow-[var(--shadow-float)]"
        >
          {PROJECT_STATUSES.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === current}
              onClick={() => save(option)}
              className={cn(
                "flex min-h-9 w-full items-center justify-between gap-2 rounded-[4px] px-2.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--color-fill-2)]",
                option === current ? "font-semibold" : "",
              )}
            >
              <StatusDot status={projectStatusToUnified(option)} />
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
          className="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[3px] border border-destructive/30 bg-card px-4 py-2 text-xs text-destructive shadow-[var(--shadow-float)]"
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
