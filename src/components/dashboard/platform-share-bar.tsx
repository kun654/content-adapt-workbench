import { PlatformBadge } from "@/components/shared/platform-badge";
import { getPlatformTheme } from "@/lib/shared/platform-theme";
import type { DashboardShareItem } from "@/lib/dashboard/analytics";

export function PlatformShareBar({ items }: { items: DashboardShareItem[] }) {
  const visible = items.filter((item) => item.share > 0);
  return (
    <article
      aria-label="平台占比"
      data-testid="platform-share-bar"
      className="flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">平台占比</h2>
        <span className="text-[12.5px] text-muted-foreground">按播放 / 阅读计算</span>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无播放数据。</p>
      ) : (
        <>
          <div
            className="flex h-3 w-full gap-[2px] overflow-hidden bg-[var(--color-surface-muted)]"
            role="img"
            aria-label={visible
              .map((item) => `${item.name} ${item.share.toFixed(1)}%`)
              .join("，")}
          >
            {visible.map((item) => (
              <span
                key={item.platform}
                data-testid={`platform-share-segment-${item.platform}`}
                className="h-full min-w-[6px]"
                style={{
                  width: `${Math.max(2, item.share)}%`,
                  backgroundColor: getPlatformTheme(item.platform).color,
                }}
              />
            ))}
          </div>
          <ul
            aria-label="平台占比图例"
            className="grid grid-cols-2 gap-x-4 gap-y-2.5"
          >
            {visible.map((item) => (
              <li
                key={item.platform}
                data-testid={`platform-share-${item.platform}`}
                className="inline-flex min-w-0 items-center justify-between gap-2 text-[13px] text-foreground"
              >
                <PlatformBadge platform={item.platform} size="sm" />
                <span className="shrink-0 font-semibold tabular-nums">
                  {item.share.toFixed(1)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
