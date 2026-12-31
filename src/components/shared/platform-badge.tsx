import {
  AtSign,
  BookOpen,
  GraduationCap,
  MessageCircle,
  Music2,
  Play,
  Tv,
  Video,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import {
  STATUS_THEME,
  getPlatformTheme,
  type PlatformThemeIcon,
  type UnifiedStatus,
} from "@/lib/shared/platform-theme";

const PLATFORM_ICONS: Record<PlatformThemeIcon, LucideIcon> = {
  notebook: BookOpen,
  music: Music2,
  tv: Tv,
  video: Video,
  message: MessageCircle,
  play: Play,
  at: AtSign,
  graduation: GraduationCap,
};

export function PlatformDot({
  platform,
  size = "md",
  className,
}: {
  platform: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const theme = getPlatformTheme(platform);
  const sizeClass = size === "sm" ? "size-2" : size === "lg" ? "size-3" : "size-2.5";
  return (
    <span
      role="img"
      aria-label={theme.name}
      title={theme.name}
      className={cn("inline-block shrink-0 rounded-full", sizeClass, className)}
      style={{ backgroundColor: theme.color }}
    />
  );
}

export function PlatformBadge({
  platform,
  size = "md",
  showName = true,
  className,
}: {
  platform: string;
  size?: "sm" | "md";
  showName?: boolean;
  className?: string;
}) {
  const theme = getPlatformTheme(platform);
  const Icon = PLATFORM_ICONS[theme.icon];
  const iconSize = size === "sm" ? "size-3.5" : "size-4";
  return (
    <span
      className={cn(
        "inline-flex min-w-0 shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-card font-medium text-foreground",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-[13px]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: `color-mix(in oklab, ${theme.color} 14%, transparent)`,
          color: theme.color,
        }}
      >
        <Icon className={iconSize} aria-hidden="true" />
      </span>
      {showName ? <span className="truncate">{theme.shortName}</span> : null}
      <span className="sr-only">{theme.name}</span>
    </span>
  );
}

export function StatusDot({
  status,
  label,
  showLabel = true,
  className,
}: {
  status: UnifiedStatus;
  label?: string;
  showLabel?: boolean;
  className?: string;
}) {
  const theme = STATUS_THEME[status];
  const text = label ?? theme.label;
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-[13px] font-medium",
        className,
      )}
      style={{ color: theme.color }}
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full"
        style={{
          backgroundColor: theme.color,
          boxShadow: `0 0 0 3px color-mix(in oklab, ${theme.color} 18%, transparent)`,
        }}
      />
      {showLabel ? <span className="truncate">{text}</span> : <span className="sr-only">{text}</span>}
    </span>
  );
}
