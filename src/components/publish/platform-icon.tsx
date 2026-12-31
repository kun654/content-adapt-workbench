import { AtSign, BookOpen, GraduationCap, MessageCircle, Music2, Play, Tv, Video, type LucideIcon } from "lucide-react";
import { getPlatformTheme, type PlatformThemeIcon } from "@/lib/shared/platform-theme";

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

export function PlatformIcon({
  platform,
  size = "md",
}: {
  platform: string;
  size?: "sm" | "md";
}) {
  const theme = getPlatformTheme(platform);
  const Icon = PLATFORM_ICONS[theme.icon];
  return (
    <span
      title={theme.name}
      aria-label={theme.name}
      role="img"
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] border border-border/60 bg-card text-foreground ${
        size === "sm" ? "size-6" : "size-7"
      }`}
    >
      <Icon
        className={size === "sm" ? "size-3.5" : "size-4"}
        style={{ color: theme.color }}
        aria-hidden="true"
      />
    </span>
  );
}
