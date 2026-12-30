import { BookOpen, MessageCircle, Music2, Video } from "lucide-react";
import { getPlatformConfig } from "@/lib/content/platforms";

const PLATFORM_ICONS = {
  xiaohongshu: BookOpen,
  wechat: MessageCircle,
  douyin: Music2,
  shipinhao: Video,
} as const;

const PLATFORM_COLORS: Record<string, string> = {
  xiaohongshu: "var(--platform-xiaohongshu)",
  wechat: "var(--platform-wechat)",
  douyin: "var(--platform-douyin)",
  shipinhao: "var(--platform-shipinhao)",
};

export function PlatformIcon({
  platform,
  size = "md",
}: {
  platform: string;
  size?: "sm" | "md";
}) {
  const name = getPlatformConfig(platform)?.name ?? platform;
  const Icon = PLATFORM_ICONS[platform as keyof typeof PLATFORM_ICONS] ?? BookOpen;
  const color = PLATFORM_COLORS[platform] ?? "var(--color-brand)";
  return (
    <span
      title={name}
      aria-label={name}
      role="img"
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] border border-border/60 bg-card text-foreground ${
        size === "sm" ? "size-6" : "size-7"
      }`}
    >
      <Icon
        className={size === "sm" ? "size-3.5" : "size-4"}
        style={{ color }}
        aria-hidden="true"
      />
    </span>
  );
}
