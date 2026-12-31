"use client";

import { useRouter } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { SPACE_MODE_COOKIE } from "@/lib/shared/space-mode";

export function DemoModeNotice({ className = "" }: { className?: string }) {
  const router = useRouter();
  const switchToReal = () => {
    document.cookie = `${SPACE_MODE_COOKIE}=real; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div
      role="note"
      data-testid="demo-mode-notice"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-none border border-[color-mix(in_oklab,var(--color-warning)_32%,transparent)] border-l-[3px] border-l-[var(--color-warning)] bg-[var(--color-warning-soft)]/60 px-3.5 py-2.5 text-[13px] leading-5 text-foreground ${className}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <FlaskConical className="size-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
        <span>当前为演示数据，不代表真实平台表现。</span>
      </span>
      <button
        type="button"
        onClick={switchToReal}
        className="shrink-0 text-[13px] font-medium text-[var(--color-brand-ink)] hover:underline"
      >
        切换真实数据 →
      </button>
    </div>
  );
}
