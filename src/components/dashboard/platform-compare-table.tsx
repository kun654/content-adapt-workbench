"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { PlatformBadge, PlatformDot } from "@/components/shared/platform-badge";
import { Sparkline } from "@/components/dashboard/sparkline";
import { cn } from "cn";
import { getPlatformTheme } from "@/lib/shared/platform-theme";
import {
  formatInt,
  type DashboardPlatformRow,
} from "@/lib/dashboard/analytics";
import type { PlatformId } from "@/lib/content/platforms";

function formatDelta(value: number): string {
  if (value === 0) return "0";
  const sign = value > 0 ? "+" : "-";
  return `${sign}${formatInt(Math.abs(value))}`;
}

function BreakdownBars({
  title,
  items,
  color,
  testId,
}: {
  title: string;
  items: Array<{ label: string; value: number; share: number }>;
  color: string;
  testId?: string;
}) {
  return (
    <div data-testid={testId} className="flex min-w-0 flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-foreground">{title}</h3>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.label} className="grid grid-cols-[52px_1fr_52px] items-center gap-2 text-[13px]">
            <span className="text-muted-foreground">{item.label}</span>
            <span className="h-2 overflow-hidden rounded-none bg-[var(--color-surface-muted)]">
              <span
                className="block h-full rounded-none"
                style={{ width: `${Math.max(2, item.share)}%`, background: color }}
              />
            </span>
            <span className="text-right tabular-nums text-foreground">
              {item.share.toFixed(0)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PlatformCompareTable({
  rows,
  mode,
}: {
  rows: DashboardPlatformRow[];
  mode: "demo" | "real";
}) {
  const [expanded, setExpanded] = useState<PlatformId | null>(null);

  function cellTestId(prefix: "views" | "interactions", platform: PlatformId): string {
    return mode === "demo"
      ? `demo-platform-${prefix}-${platform}`
      : `traffic-${prefix}-${platform}`;
  }

  return (
    <article
      aria-label="平台对比"
      data-testid="platform-compare-table"
      className="flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">平台对比</h2>
        <p className="text-[13px] text-muted-foreground">点击平台行可展开粉丝画像</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[12px] text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">平台</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">播放 / 阅读</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">互动</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">互动率</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">粉丝变化</th>
              <th scope="col" className="py-2 pr-3 font-medium">占比与趋势</th>
              <th scope="col" className="py-2 pr-3 font-medium">来源</th>
              <th scope="col" className="py-2 font-medium">数据时间</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const open = expanded === row.platform;
              const color = getPlatformTheme(row.platform).color;
              const profileId = `platform-profile-${row.platform}`;
              const viewsText = row.hasData ? formatInt(row.views) : "—";
              const interactionsText = row.hasData ? formatInt(row.interactions) : "—";
              const rateText =
                row.hasData && row.engagementRate !== null
                  ? `${row.engagementRate.toFixed(1)}%`
                  : "—";
              return (
                <Fragment key={row.platform}>
                  <tr
                    data-testid={
                      mode === "demo"
                        ? `demo-platform-row-${row.platform}`
                        : `dashboard-traffic-${row.platform}`
                    }
                    className="border-b border-border align-middle transition-colors last:border-b-0 hover:bg-[var(--color-surface-muted)]/20"
                  >
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={profileId}
                        data-testid={`platform-compare-toggle-${row.platform}`}
                        onClick={() => setExpanded(open ? null : row.platform)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-[4px] px-1 text-sm font-medium text-foreground outline-none hover:text-[var(--color-brand-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand)]"
                      >
                        <PlatformBadge platform={row.platform} size="sm" />
                        <ChevronDown
                          aria-hidden="true"
                          className={cn(
                            "size-4 text-muted-foreground transition-transform duration-150",
                            open && "rotate-180",
                          )}
                        />
                      </button>
                    </td>
                    <td
                      data-testid={cellTestId("views", row.platform)}
                      className="py-2.5 pr-3 text-right tabular-nums"
                    >
                      {viewsText}
                    </td>
                    <td
                      data-testid={cellTestId("interactions", row.platform)}
                      className="py-2.5 pr-3 text-right tabular-nums"
                    >
                      {interactionsText}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{rateText}</td>
                    <td
                      data-testid={
                        mode === "demo"
                          ? `demo-platform-growth-${row.platform}`
                          : `dashboard-follower-delta-${row.platform}`
                      }
                      className={cn(
                        "py-2.5 pr-3 text-right tabular-nums",
                        row.hasData && row.followerDelta > 0 && "text-[var(--color-success)]",
                        row.hasData && row.followerDelta < 0 && "text-[var(--color-danger)]",
                      )}
                    >
                      {row.hasData ? formatDelta(row.followerDelta) : "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <Sparkline
                          values={row.spark}
                          label={`${row.name} 播放趋势`}
                          color={color}
                          className="h-7 w-16 shrink-0"
                        />
                        <span className="flex min-w-[72px] flex-1 items-center gap-1.5">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-none bg-[var(--color-surface-muted)]">
                            <span
                              className="block h-full rounded-none"
                              style={{
                                width: row.hasData ? `${Math.max(2, row.share)}%` : "0%",
                                background: color,
                              }}
                            />
                          </span>
                          <span
                            data-testid={
                              mode === "demo"
                                ? `demo-platform-share-${row.platform}`
                                : `dashboard-platform-share-${row.platform}`
                            }
                            className="w-11 text-right text-[13px] tabular-nums text-foreground"
                          >
                            {row.hasData ? `${row.share.toFixed(1)}%` : "—"}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td
                      data-testid={
                        mode === "demo"
                          ? `demo-platform-source-${row.platform}`
                          : `traffic-source-${row.platform}`
                      }
                      className="py-2.5 pr-3 text-[13px] text-muted-foreground"
                    >
                      来源：{row.sourcesText ?? "—"}
                    </td>
                    <td
                      data-testid={
                        mode === "demo"
                          ? `demo-platform-time-${row.platform}`
                          : `traffic-time-${row.platform}`
                      }
                      className="py-2.5 text-[13px] text-muted-foreground"
                    >
                      {row.hasData && (row.statDate || row.syncedAtLabel) ? (
                        <>
                          {row.statDate ? `统计日期 ${row.statDate}` : null}
                          {row.statDate && row.syncedAtLabel ? " · " : null}
                          {row.syncedAtLabel ? `同步于 ${row.syncedAtLabel}` : null}
                        </>
                      ) : mode === "real" ? (
                        <Link
                          href="/settings/data"
                          className="font-medium text-[var(--color-brand-ink)] underline-offset-4 hover:underline"
                        >
                          去导入 →
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                  {open ? (
                    <tr className="border-b border-border">
                      <td colSpan={8} id={profileId} className="bg-[var(--color-surface-muted)]/30 px-3 py-4">
                        {row.profile ? (
                          <div
                            data-testid={`platform-profile-${row.platform}`}
                            className="grid grid-cols-1 gap-5 sm:grid-cols-2"
                          >
                            <BreakdownBars
                              title="年龄分布"
                              items={row.profile.ageBreakdown}
                              color={color}
                              testId={`platform-profile-age-${row.platform}`}
                            />
                            <BreakdownBars
                              title="城市分布"
                              items={row.profile.cityBreakdown}
                              color={color}
                              testId={`platform-profile-city-${row.platform}`}
                            />
                          </div>
                        ) : (
                          <div data-testid={`platform-profile-${row.platform}`} className="flex flex-col gap-1 text-[13px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <PlatformDot platform={row.platform} size="sm" />
                              暂无粉丝画像数据
                            </span>
                            <span>
                              真实流量记录只包含播放、互动与粉丝变化，暂未采集年龄和城市分布。
                              {row.workCount ? `近 ${row.workCount} 条内容记录。` : ""}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </article>
  );
}
