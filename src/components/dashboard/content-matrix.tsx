"use client";

import { useState } from "react";
import { PlatformBadge, PlatformDot } from "@/components/shared/platform-badge";
import { cn } from "cn";
import { getPlatformTheme } from "@/lib/shared/platform-theme";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import {
  formatCompact,
  formatInt,
  type DashboardMatrixRow,
} from "@/lib/dashboard/analytics";

type ViewMode = "matrix" | "list";

export function ContentMatrix({ rows }: { rows: DashboardMatrixRow[] }) {
  const [view, setView] = useState<ViewMode>("matrix");
  const maxViews = Math.max(
    1,
    ...rows.flatMap((row) =>
      PLATFORM_IDS.map((platform) => row.cells[platform]?.views ?? 0),
    ),
  );

  return (
    <article
      aria-label="内容表现"
      data-testid="content-matrix"
      className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-bold tracking-tight">内容表现</h2>
          <p className="text-[13px] text-muted-foreground">每期内容在各平台的播放与互动</p>
        </div>
        <div
          role="group"
          aria-label="内容表现视图"
          className="flex items-center gap-[2px] rounded-[9px] bg-[var(--segment-track)] p-[2px]"
        >
          {(
            [
              { key: "matrix", label: "矩阵视图" },
              { key: "list", label: "列表视图" },
            ] as const
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              data-testid={`content-matrix-toggle-${option.key}`}
              aria-pressed={view === option.key}
              onClick={() => setView(option.key)}
              className={cn(
                "min-h-8 rounded-[7px] px-3 text-[13px] font-medium transition-colors duration-150",
                view === option.key
                  ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/35 p-4 text-sm leading-relaxed text-muted-foreground">
          还没有可按期汇总的内容数据。
        </p>
      ) : view === "matrix" ? (
        <div className="overflow-x-auto">
          <table
            data-testid="content-matrix-table"
            className="w-full min-w-[680px] border-collapse text-left text-sm"
          >
            <thead>
              <tr className="border-b border-border/70 text-[12px] text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">内容</th>
                {PLATFORM_IDS.map((platform) => (
                  <th key={platform} scope="col" className="py-2 pr-3 text-right font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <PlatformDot platform={platform} size="sm" />
                      {getPlatformTheme(platform).shortName}
                    </span>
                  </th>
                ))}
                <th scope="col" className="py-2 pr-3 text-right font-medium">合计</th>
                <th scope="col" className="py-2 text-right font-medium">互动率</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={row.id}
                  data-testid={`matrix-row-${index}`}
                  className="border-b border-border/50 align-middle last:border-b-0"
                >
                  <td className="max-w-[200px] py-2.5 pr-3">
                    <span className="block truncate font-medium text-foreground" title={row.title}>
                      {row.title}
                    </span>
                  </td>
                  {PLATFORM_IDS.map((platform) => {
                    const cell = row.cells[platform];
                    const views = cell?.views ?? 0;
                    const color = getPlatformTheme(platform).color;
                    return (
                      <td
                        key={platform}
                        data-testid={`matrix-cell-${index}-${platform}`}
                        className="py-2.5 pr-3 text-right"
                      >
                        {cell ? (
                          <span className="flex flex-col items-end gap-1">
                            <span className="tabular-nums text-foreground">
                              {formatCompact(views)}
                            </span>
                            <span className="h-1.5 w-full max-w-[72px] overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
                              <span
                                className="ml-auto block h-full rounded-full"
                                style={{
                                  width: `${Math.max(4, (views / maxViews) * 100)}%`,
                                  background: color,
                                }}
                              />
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td
                    data-testid={`matrix-total-${index}`}
                    className="py-2.5 pr-3 text-right font-semibold tabular-nums"
                  >
                    {formatCompact(row.totalViews)}
                  </td>
                  <td
                    data-testid={`matrix-rate-${index}`}
                    className="py-2.5 text-right tabular-nums"
                  >
                    {row.engagementRate !== null ? `${row.engagementRate.toFixed(1)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul data-testid="content-matrix-list" className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <li
              key={row.id}
              data-testid={`matrix-list-row-${index}`}
              className="flex flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/25 p-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-foreground">{row.title}</span>
                <span className="text-[13px] tabular-nums text-muted-foreground">
                  合计 {formatInt(row.totalViews)} 播放 · 互动{" "}
                  {formatInt(row.totalInteractions)} 次
                  {row.engagementRate !== null
                    ? ` · 互动率 ${row.engagementRate.toFixed(1)}%`
                    : ""}
                </span>
              </div>
              <ul className="flex flex-wrap items-center gap-2">
                {PLATFORM_IDS.map((platform) => {
                  const cell = row.cells[platform];
                  if (!cell) return null;
                  return (
                    <li
                      key={platform}
                      className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-2.5 py-0.5 text-[13px]"
                    >
                      <PlatformBadge platform={platform} size="sm" />
                      <span className="tabular-nums text-foreground">
                        {formatCompact(cell.views)}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        互动 {formatInt(cell.interactions)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
