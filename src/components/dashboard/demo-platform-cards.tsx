"use client";

import { useState } from "react";
import { RotateCw } from "lucide-react";
import { DemoBadge } from "@/components/layout/demo-badge";
import { CountUpNumber } from "./count-up-number";
import type { DemoBreakdown, DemoPlatformFans } from "./demo-data";
import { platformAccentStyle, platformColor } from "./platform-accent";

function BreakdownList({
  title,
  items,
  color,
}: {
  title: string;
  items: DemoBreakdown[];
  color: string;
}) {
  return (
    <span className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold text-muted-foreground">{title}</span>
      <span role="list" className="flex flex-col gap-1">
        {items.map((item) => (
          <span key={item.label} role="listitem" className="flex flex-col gap-0.5">
            <span className="flex items-baseline justify-between gap-2 text-[11px]">
              <span>{item.label}</span>
              <CountUpNumber
                value={item.value}
                suffix="%"
                grouping={false}
                className="text-muted-foreground"
              />
            </span>
            <span className="block h-1 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
              <span
                className="block h-full rounded-full"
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

function PlatformFlipCard({
  platform,
  totalFollowers,
}: {
  platform: DemoPlatformFans;
  totalFollowers: number;
}) {
  const [flipped, setFlipped] = useState(false);
  const color = platformColor(platform.platformId);
  const share = totalFollowers > 0 ? (platform.followers / totalFollowers) * 100 : 0;

  return (
    <button
      type="button"
      data-testid={`demo-platform-card-${platform.platformId}`}
      data-flipped={flipped ? "true" : "false"}
      aria-pressed={flipped}
      aria-label={
        flipped
          ? `${platform.name}粉丝画像，点击返回平台数据`
          : `${platform.name}：粉丝 ${platform.followers}，播放/阅读 ${platform.views}，点击查看粉丝画像`
      }
      onClick={() => setFlipped((current) => !current)}
      style={platformAccentStyle(platform.platformId)}
      className="flip-card dashboard-card group relative block w-full min-w-0 cursor-pointer rounded-[22px] border border-border/70 bg-card/95 p-0 text-left text-card-foreground"
    >
      <span className="flip-card-inner">
        <span
          aria-hidden={flipped}
          className="flip-card-face relative gap-3 overflow-hidden rounded-[22px] bg-card p-4 pt-5 sm:p-5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--card-accent) 16%, transparent), transparent 68%)",
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[var(--card-accent)]"
          />
          <span className="relative flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold tracking-tight">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full bg-[var(--card-accent)] shadow-[0_0_0_4px_color-mix(in_oklab,var(--card-accent)_18%,transparent)]"
              />
              {platform.name}
            </span>
            <DemoBadge />
          </span>
          <span className="relative flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">粉丝</span>
            <CountUpNumber
              value={platform.followers}
              testId={`demo-platform-followers-${platform.platformId}`}
              className="text-[34px] leading-none font-bold tracking-[-0.03em] sm:text-[36px]"
            />
            <span className="text-[11px] text-muted-foreground">
              30 日净增{" "}
              <CountUpNumber
                value={platform.growth30d}
                signed
                testId={`demo-platform-growth-${platform.platformId}`}
              />
            </span>
          </span>
          <span className="relative grid grid-cols-2 gap-2">
            <span className="rounded-[14px] bg-[var(--color-surface-muted)]/50 px-3 py-2">
              <span className="block text-[11px] text-muted-foreground">播放 / 阅读</span>
              <span className="mt-0.5 block text-lg font-bold tabular-nums">
                <CountUpNumber
                  value={platform.views}
                  compact
                  testId={`demo-platform-views-${platform.platformId}`}
                />
              </span>
            </span>
            <span className="rounded-[14px] bg-[var(--color-surface-muted)]/50 px-3 py-2">
              <span className="block text-[11px] text-muted-foreground">粉丝占比</span>
              <span className="mt-0.5 block text-lg font-bold tabular-nums">
                <CountUpNumber
                  value={share}
                  decimals={1}
                  suffix="%"
                  testId={`demo-platform-share-${platform.platformId}`}
                />
              </span>
            </span>
          </span>
          <span className="relative mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
            <span>点击卡片查看粉丝画像</span>
            <span className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-ink)]">
              <RotateCw className="size-3" aria-hidden="true" />
              翻转
            </span>
          </span>
        </span>

        <span
          aria-hidden={!flipped}
          data-testid={`demo-platform-profile-${platform.platformId}`}
          className="flip-card-face flip-card-back relative gap-2.5 overflow-hidden rounded-[22px] bg-card p-4 pt-5 sm:p-5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklab, var(--card-accent) 16%, transparent), transparent 68%)",
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[var(--card-accent)]"
          />
          <span className="relative flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold tracking-tight">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full bg-[var(--card-accent)]"
              />
              {platform.name} · 粉丝画像
            </span>
            <DemoBadge />
          </span>
          <span className="relative block">
            <BreakdownList title="年龄分布" items={platform.profile.ageBreakdown} color={color} />
          </span>
          <span className="relative block">
            <BreakdownList title="城市 Top 4" items={platform.profile.cityBreakdown} color={color} />
          </span>
          <span className="relative mt-auto flex items-center justify-end gap-1 pt-1 text-[11px] font-medium text-[var(--color-brand-ink)]">
            <RotateCw className="size-3" aria-hidden="true" />
            点击返回平台数据
          </span>
        </span>
      </span>
    </button>
  );
}

export function DemoPlatformCards({
  platforms,
  totalFollowers,
}: {
  platforms: DemoPlatformFans[];
  totalFollowers: number;
}) {
  return (
    <section aria-label="平台卡片" data-testid="demo-platform-cards" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold tracking-tight">平台表现与粉丝画像</h2>
          <DemoBadge />
        </div>
        <span className="text-xs text-muted-foreground">点击卡片翻转查看各平台粉丝画像</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {platforms.map((platform) => (
          <PlatformFlipCard
            key={platform.platformId}
            platform={platform}
            totalFollowers={totalFollowers}
          />
        ))}
      </div>
    </section>
  );
}
