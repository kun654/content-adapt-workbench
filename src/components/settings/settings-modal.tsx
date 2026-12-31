"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export function SettingsModal({
  open,
  title,
  onClose,
  children,
  footer,
  wide = true,
  testId = "settings-modal",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-[rgba(22,20,16,0.35)] p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        data-testid={testId}
        className={`max-h-[88vh] w-full overflow-auto rounded-[5px] border border-[var(--color-border-strong,var(--border))] bg-card p-5 shadow-[0_16px_44px_rgba(0,0,0,0.16)] sm:p-6 ${
          wide ? "max-w-[560px]" : "max-w-[420px]"
        }`}
      >
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <h3 id="settings-modal-title" className="text-[18px] font-bold tracking-[-0.01em]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="grid size-7 place-items-center rounded-[4px] text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
        {footer ? <div className="mt-4 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}
