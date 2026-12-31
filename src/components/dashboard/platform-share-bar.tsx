import { PlatformDot } from "@/components/shared/platform-badge";
import { getPlatformTheme } from "@/lib/shared/platform-theme";
import type { DashboardShareItem } from "@/lib/dashboard/analytics";

export function PlatformShareBar({ items }: { items: DashboardShareItem[] }) {
  const visible = items.filter((item) => item.share > 0);
  return (
    <article
      aria-label="平台占比"
      data-testid="platform-share-bar"
      className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">平台占比</h2>
        <span className="text-[13px] text-muted-foreground">按播放 / 阅读计算</span>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无播放数据。</p>
      ) : (
        <>
          <div
            className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-[var(--color-surface-muted)]"
            role="img"
            aria-label={visible
              .map((item) => `${item.name} ${item.share.toFixed(1)}%`)
              .join("，")}
          >
            {visible.map((item) => (
              <span
                key={item.platform}
                data-testid={`platform-share-segment-${item.platform}`}
                className="h-full min-w-[6px] rounded-[4px] first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${Math.max(2, item.share)}%`,
                  backgroundColor: getPlatformTheme(item.platform).color,
                }}
              />
            ))}
          </div>
          <ul aria-label="平台占比图例" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {visible.map((item) => (
              <li
                key={item.platform}
                data-testid={`platform-share-${item.platform}`}
                className="inline-flex items-center gap-1.5 text-[13px] text-foreground"
              >
                <PlatformDot platform={item.platform} size="sm" />
                <span>{item.name}</span>
                <span className="font-semibold tabular-nums">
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
