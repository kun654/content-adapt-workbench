import { cn } from "cn";
import { getPlatformTheme } from "@/lib/shared/platform-theme";

const SIZE_CLASSES = {
  xs: "size-5 rounded-[3px] text-[11px]",
  sm: "h-12 w-20 rounded-[3px] text-base",
  md: "h-14 w-24 rounded-[3px] text-lg",
  lg: "h-16 w-24 rounded-[3px] text-2xl sm:h-20 sm:w-32",
} as const;

export type ProjectThumbnailSize = keyof typeof SIZE_CLASSES;

function initialOf(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "内";
  return Array.from(trimmed)[0] ?? "内";
}

export function ProjectThumbnail({
  title,
  coverUrl,
  platform,
  size = "md",
  className,
}: {
  title: string;
  coverUrl?: string | null;
  platform?: string;
  size?: ProjectThumbnailSize;
  className?: string;
}) {
  const theme = getPlatformTheme(platform ?? "");
  if (coverUrl) {
    return (
      <span
        className={cn(
          "relative inline-flex shrink-0 overflow-hidden border border-border bg-[var(--color-surface-muted)]",
          SIZE_CLASSES[size],
          className,
        )}
      >
        {/* 复用既有资产文件路由，避免把封面复制进前端资源 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={`${title} 封面`}
          className="size-full object-cover"
          loading="lazy"
        />
      </span>
    );
  }
  return (
    <span
      aria-label={`${title} 缩略图`}
      role="img"
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-bold text-white",
        SIZE_CLASSES[size],
        className,
      )}
      style={{
        background: `linear-gradient(135deg, color-mix(in oklab, ${theme.color} 88%, white), ${theme.color})`,
      }}
    >
      <span aria-hidden="true">{initialOf(title)}</span>
    </span>
  );
}
