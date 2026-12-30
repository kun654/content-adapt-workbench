"use client";

import { Fragment, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { CountUpNumber } from "./count-up-number";
import type { DemoBreakdown, DemoPlatformFans } from "./demo-data";
import { platformColor } from "./platform-accent";

function Breakdown({
  title,
  items,
  color,
}: {
  title: string;
  items: DemoBreakdown[];
  color: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.label} className="grid grid-cols-[5rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs">
            <span className="truncate">{item.label}</span>
            <span className="block h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(4, Math.min(100, item.share))}%`,
                  backgroundColor: color,
                }}
              />
            </span>
            <span className="text-right tabular-nums text-muted-foreground">{item.value}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DemoPlatformTable({
  platforms,
  totalFollowers,
}: {
  platforms: DemoPlatformFans[];
  totalFollowers: number;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead>
          <tr className="border-b border-border/60 text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">平台</th>
            <th className="py-2 pr-3 font-medium">粉丝</th>
            <th className="py-2 pr-3 font-medium">播放 / 阅读</th>
            <th className="py-2 pr-3 font-medium">粉丝占比</th>
            <th className="py-2 pr-3 font-medium">30 日净增</th>
            <th className="py-2 font-medium">粉丝画像</th>
          </tr>
        </thead>
        <tbody>
          {platforms.map((platform) => {
            const expanded = expandedId === platform.platformId;
            const share =
              totalFollowers > 0 ? (platform.followers / totalFollowers) * 100 : 0;
            const color = platformColor(platform.platformId);
            return (
              <Fragment key={platform.platformId}>
                <tr
                  data-testid={`demo-platform-row-${platform.platformId}`}
                  className="border-b border-border/50"
                >
                  <td className="py-3 pr-3">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        aria-hidden="true"
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {platform.name}
                    </span>
                  </td>
                  <td className="py-3 pr-3 font-semibold tabular-nums">
                    <CountUpNumber
                      value={platform.followers}
                      testId={`demo-platform-followers-${platform.platformId}`}
                    />
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    <CountUpNumber
                      value={platform.views}
                      compact
                      testId={`demo-platform-views-${platform.platformId}`}
                    />
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    <CountUpNumber
                      value={share}
                      decimals={1}
                      suffix="%"
                      testId={`demo-platform-share-${platform.platformId}`}
                    />
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    <CountUpNumber
                      value={platform.growth30d}
                      signed
                      testId={`demo-platform-growth-${platform.platformId}`}
                    />
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`demo-platform-profile-${platform.platformId}`}
                      onClick={() => setExpandedId(expanded ? null : platform.platformId)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border/70 bg-card px-3 text-xs font-medium transition-colors hover:bg-[var(--color-fill-2)]"
                    >
                      {expanded ? "收起" : "查看画像"}
                      <ChevronDown
                        className={cn("size-3.5 transition-transform", expanded && "rotate-180")}
                        aria-hidden="true"
                      />
                    </button>
                  </td>
                </tr>
                {expanded ? (
                  <tr
                    id={`demo-platform-profile-${platform.platformId}`}
                    data-testid={`demo-platform-profile-${platform.platformId}`}
                    className="border-b border-border/50 bg-[var(--color-surface-muted)]/35"
                  >
                    <td colSpan={6} className="px-4 py-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Breakdown
                          title={`${platform.name} · 年龄分布`}
                          items={platform.profile.ageBreakdown}
                          color={color}
                        />
                        <Breakdown
                          title="城市 Top 4"
                          items={platform.profile.cityBreakdown}
                          color={color}
                        />
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
