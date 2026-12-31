"use client";

import { useState } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { CountUpNumber } from "./count-up-number";
import { platformAccentStyle, platformColor } from "./platform-accent";
import type { DashboardBreakdown, DashboardPlatformRow } from "@/lib/dashboard/analytics";

function BreakdownList({
  title,
  items,
  color,
}: {
  title: string;
  items: DashboardBreakdown[];
  color: string;
}) {
  return (
    <span className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{title}</span>
      <span role="list" className="flex flex-col gap-1">
        {items.map((item) => (
          <span key={item.label} role="listitem" className="flex flex-col gap-0.5">
            <span className="flex items-baseline justify-between gap-2 text-xs">
              <span>{item.label}</span>
              <CountUpNumber
                value={item.value}
                suffix="%"
                grouping={false}
                className="text-muted-foreground"
              />
            </span>
            <span className="block h-1 w-full overflow-hidden rounded-none bg-[var(--color-surface-muted)]">
              <span
                className="block h-full rounded-none"
                style={{
                  width: `${Math.max(4, Math.min(100, item.share))}%`,
                  backgroundColor: color,
                }}
              />
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

function RealPlatformCard({ row }: { row: DashboardPlatformRow }) {
  const [flipped, setFlipped] = useState(false);
  const color = platformColor(row.platform);
  const rate = row.engagementRate === null ? "—" : `${row.engagementRate.toFixed(1)}%`;
  const followerDelta = row.hasData
    ? `${row.followerDelta >= 0 ? "+" : ""}${row.followerDelta.toLocaleString("zh-CN")}`
    : "—";
  const toggle = () => setFlipped((current) => !current);
  const frontClass =
    "flip-card-face relative gap-3 overflow-hidden rounded-none bg-card p-4 pt-5 text-left text-card-foreground sm:p-5";
  const accent = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[var(--card-accent)]"
    />
  );

  const frontBody = (
    <>
      {accent}
      <span className="relative flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-bold tracking-tight">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-[var(--card-accent)] shadow-[0_0_0_4px_color-mix(in_oklab,var(--card-accent)_18%,transparent)]"
          />
          {row.name}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {row.hasData ? row.sourcesText : "暂无数据"}
        </span>
      </span>
      <span className="relative flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">播放 / 阅读</span>
        <span className="text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[34px]">
          {row.hasData ? (
            <CountUpNumber
              value={row.views}
              grouping={false}
              testId={`traffic-views-${row.platform}`}
            />
          ) : (
            <span data-testid={`traffic-views-${row.platform}`}>—</span>
          )}
        </span>
        <span className="text-xs text-muted-foreground">
          占全部播放{" "}
          <span className="font-medium text-foreground tabular-nums">
            {row.hasData ? `${row.share.toFixed(1)}%` : "—"}
          </span>
        </span>
      </span>
      <span className="relative grid grid-cols-3 gap-1.5">
        <span className="min-w-0 rounded-none border border-border bg-[var(--color-surface-muted)]/40 px-2 py-1.5">
          <span className="block truncate text-[11px] text-muted-foreground">互动</span>
          <span className="mt-0.5 block text-sm font-bold tabular-nums">
            {row.hasData ? (
              <CountUpNumber
                value={row.interactions}
                grouping={false}
                testId={`traffic-interactions-${row.platform}`}
              />
            ) : (
              <span data-testid={`traffic-interactions-${row.platform}`}>—</span>
            )}
          </span>
        </span>
        <span className="min-w-0 rounded-none border border-border bg-[var(--color-surface-muted)]/40 px-2 py-1.5">
          <span className="block truncate text-[11px] text-muted-foreground">互动率</span>
          <span className="mt-0.5 block text-sm font-bold tabular-nums">{rate}</span>
        </span>
        <span className="min-w-0 rounded-none border border-border bg-[var(--color-surface-muted)]/40 px-2 py-1.5">
          <span className="block truncate text-[11px] text-muted-foreground">粉丝变化</span>
          <span className="mt-0.5 block text-sm font-bold tabular-nums">{followerDelta}</span>
        </span>
      </span>
      <span className="relative flex flex-col gap-0.5 text-[11px] text-muted-foreground">
        <span data-testid={`traffic-source-${row.platform}`}>
          来源：{row.hasData ? row.sourcesText : "—"}
        </span>
        <span data-testid={`traffic-time-${row.platform}`}>
          {row.hasData ? (
            <>
              {row.statDate ?? "—"}
              {row.syncedAtLabel ? ` · ${row.syncedAtLabel}` : ""}
            </>
          ) : (
            "尚未导入数据"
          )}
        </span>
      </span>
      <span className="relative mt-auto flex items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
        <span>{row.hasData ? `点击查看${row.profile ? "粉丝画像" : "平台详情"}` : "连接或导入后展示"}</span>
        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-ink)]">
          <RotateCw className="size-3" aria-hidden="true" />
          翻转
        </span>
      </span>
    </>
  );

  return (
    <div
      data-testid={`dashboard-traffic-${row.platform}`}
      className="min-w-0"
      style={platformAccentStyle(row.platform)}
    >
      <div
        data-testid={`real-platform-card-${row.platform}`}
        data-flipped={flipped ? "true" : "false"}
        className="flip-card dashboard-card relative h-full w-full min-w-0 rounded-none border border-border bg-card text-card-foreground"
      >
        <span className="flip-card-inner">
          {row.hasData ? (
            <button
              type="button"
              aria-hidden={flipped}
              tabIndex={flipped ? -1 : 0}
              aria-pressed={flipped}
              aria-label={`${row.name}：播放 / 阅读 ${row.views}，点击翻转`}
              onClick={toggle}
              className={`${frontClass} w-full cursor-pointer`}
            >
              {frontBody}
            </button>
          ) : (
            <span aria-hidden={flipped} className={frontClass}>
              {frontBody}
              <Link
                href="/settings/data"
                className="relative mt-1 self-start text-[11px] font-medium text-[var(--color-brand-ink)] hover:underline"
              >
                去导入 →
              </Link>
            </span>
          )}

          <button
            type="button"
            aria-hidden={!flipped}
            tabIndex={flipped ? 0 : -1}
            aria-pressed={flipped}
            aria-label={`${row.name}${row.profile ? "粉丝画像" : "平台详情"}，点击返回平台数据`}
            onClick={toggle}
            data-testid={`real-platform-profile-${row.platform}`}
            className="flip-card-face flip-card-back relative w-full cursor-pointer gap-2.5 overflow-hidden rounded-none bg-card p-4 pt-5 text-left text-card-foreground sm:p-5"
          >
            {accent}
            <span className="relative flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold tracking-tight">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full bg-[var(--card-accent)]"
                />
                {row.name} · 粉丝画像
              </span>
            </span>
            {row.profile ? (
              <>
                <span className="relative block">
                  <BreakdownList title="年龄分布" items={row.profile.ageBreakdown} color={color} />
                </span>
                <span className="relative block">
                  <BreakdownList
                    title="城市 Top 4"
                    items={row.profile.cityBreakdown}
                    color={color}
                  />
                </span>
              </>
            ) : (
              <span className="relative flex flex-1 flex-col justify-center gap-1.5 rounded-none border border-dashed border-border bg-[var(--color-surface-muted)]/30 p-3 text-xs leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">暂无粉丝画像数据</span>
                <span>连接器尚未提供该平台的年龄与城市分布，接入后会在卡片背面展示。</span>
              </span>
            )}
            <span className="relative mt-auto flex items-center justify-end gap-1 pt-1 text-xs font-medium text-[var(--color-brand-ink)]">
              <RotateCw className="size-3" aria-hidden="true" />
              点击返回平台数据
            </span>
          </button>
        </span>
      </div>
    </div>
  );
}

export function RealPlatformCards({ rows }: { rows: DashboardPlatformRow[] }) {
  return (
    <section
      aria-label="平台表现与粉丝画像"
      data-testid="real-platform-cards"
      className="flex flex-col gap-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold tracking-[-0.01em]">平台表现与粉丝画像</h2>
        <span className="text-xs text-muted-foreground">点击卡片翻转查看平台详情</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((row) => (
          <RealPlatformCard key={row.platform} row={row} />
        ))}
      </div>
    </section>
  );
}
