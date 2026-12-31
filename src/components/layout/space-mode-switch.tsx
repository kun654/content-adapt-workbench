"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, UserRound } from "lucide-react";
import { cn } from "cn";
import { SPACE_MODE_COOKIE, type SpaceMode } from "@/lib/shared/space-mode";

function writeSpaceMode(mode: SpaceMode): void {
  document.cookie = `${SPACE_MODE_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
}

export function SpaceModeSwitch({
  mode,
  demoEnabled,
  compact = false,
  className,
}: {
  mode: SpaceMode;
  demoEnabled: boolean;
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [override, setOverride] = useState<{ from: SpaceMode; value: SpaceMode } | null>(
    null,
  );
  const current = override && override.from === mode ? override.value : mode;

  if (!demoEnabled) return null;

  const select = (next: SpaceMode) => {
    if (next === current) return;
    setOverride({ from: mode, value: next });
    writeSpaceMode(next);
    router.refresh();
  };

  const options: Array<{ value: SpaceMode; label: string; compactLabel: string; icon: typeof FlaskConical }> = [
    { value: "demo", label: "演示空间", compactLabel: "演示", icon: FlaskConical },
    { value: "real", label: "我的数据", compactLabel: "我的", icon: UserRound },
  ];

  return (
    <div
      role="group"
      aria-label="数据空间"
      data-testid="space-mode-switch"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[10px] bg-[var(--segment-track)] p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const active = current === option.value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => select(option.value)}
            className={cn(
              "inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-[7px] px-2 text-xs font-medium transition-colors outline-none",
              active
                ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{compact ? option.compactLabel : option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
