import Link from "next/link";
import { CountUpNumber } from "@/components/dashboard/count-up-number";
import { platformAccentStyle } from "@/components/dashboard/platform-accent";
import type { PlatformConfig, PlatformId } from "@/lib/content/platforms";
import { receiptStatusLabel, type CalendarEntry } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";

export function DashboardPlatforms({
  platforms,
  variantCounts,
  queueEntries,
  days,
}: {
  platforms: readonly PlatformConfig[];
  variantCounts: Record<PlatformId, number>;
  queueEntries: CalendarEntry[];
  days: number;
}) {
  return (
    <section
      aria-label="按平台内容与排期"
      data-testid="dashboard-platforms"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight">按平台内容与排期</h2>
        <Link
          href="/calendar"
          className="text-sm text-[var(--color-brand-ink)] hover:underline"
        >
          查看发布日历
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {platforms.map((platform) => {
          const entries = queueEntries.filter((entry) => entry.platform === platform.id);
          const nextEntry = entries[0] ?? null;
          const pendingCount = entries.filter(
            (entry) => entry.receiptStatus !== "published",
          ).length;
          return (
            <article
              key={platform.id}
              data-testid={`dashboard-platform-${platform.id}`}
              aria-label={`${platform.name} 内容与排期`}
              style={platformAccentStyle(platform.id)}
              className="dashboard-card group relative flex flex-col gap-3 overflow-hidden rounded-xl border border-border/70 bg-card/95 p-4 pt-5 text-card-foreground"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, color-mix(in oklab, var(--card-accent) 14%, transparent), transparent 68%)",
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[var(--card-accent)]"
              />
              <div className="relative flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full bg-[var(--card-accent)] shadow-[0_0_0_4px_color-mix(in_oklab,var(--card-accent)_18%,transparent)]"
                />
                <h3 className="text-base font-bold tracking-tight">{platform.name}</h3>
              </div>
              <p className="relative text-xs leading-relaxed text-muted-foreground">
                {platform.fieldHint}
              </p>
              <dl className="relative grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-[10px] bg-[var(--color-surface-muted)]/55 px-2.5 py-2">
                  <dt className="text-muted-foreground">平台版本</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                    <CountUpNumber
                      value={variantCounts[platform.id] ?? 0}
                      grouping={false}
                      suffix=" 个"
                      testId={`platform-variant-count-${platform.id}`}
                    />
                  </dd>
                </div>
                <div className="rounded-[10px] bg-[var(--color-surface-muted)]/55 px-2.5 py-2">
                  <dt className="text-muted-foreground">未来 {days} 天排期</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                    <CountUpNumber
                      value={entries.length}
                      grouping={false}
                      suffix=" 条"
                      testId={`platform-queue-count-${platform.id}`}
                    />
                  </dd>
                </div>
              </dl>
              {nextEntry ? (
                <p className="relative text-xs leading-relaxed text-muted-foreground">
                  下一条：{nextEntry.projectTitle} · {formatDateTime(nextEntry.scheduledAt)} ·
                  回执{receiptStatusLabel(nextEntry.receiptStatus)}
                  {pendingCount > 0 ? `（待发布 ${pendingCount} 条）` : ""}
                </p>
              ) : (
                <p className="relative text-xs leading-relaxed text-muted-foreground">
                  未来 {days} 天暂无排期。
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
