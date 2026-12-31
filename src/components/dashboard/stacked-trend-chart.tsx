"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { PlatformDot } from "@/components/shared/platform-badge";
import { getPlatformTheme } from "@/lib/shared/platform-theme";
import type { DashboardShareItem, DashboardTrendPoint } from "@/lib/dashboard/analytics";
import { formatCompact, formatInt } from "@/lib/dashboard/analytics";

const WIDTH = 720;
const HEIGHT = 300;
const PADDING = { top: 18, right: 16, bottom: 34, left: 56 };

function niceMax(value: number): { max: number; step: number } {
  const raw = Math.max(1, value);
  const rawStep = raw / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude);
  const max = Math.ceil(raw / step) * step;
  return { max, step };
}

export function StackedTrendChart({
  points,
  platforms,
  title = "播放 / 阅读趋势",
}: {
  points: DashboardTrendPoint[];
  platforms: DashboardShareItem[];
  title?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const totals = points.map((point) => point.total);
  const { max: axisMax, step } = niceMax(Math.max(1, ...totals));
  const ticks: number[] = [];
  for (let value = 0; value <= axisMax; value += step) ticks.push(value);

  const xOf = (index: number) =>
    PADDING.left +
    (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const yOf = (value: number) =>
    PADDING.top + (1 - value / axisMax) * plotHeight;

  const activePlatforms = platforms.filter((item) => item.share > 0);
  const layers = activePlatforms.map((item) => {
    let cumulative = points.map(() => 0);
    const upper = points.map((point, index) => {
      return cumulative[index] + point.values[item.platform];
    });
    const lower = cumulative;
    const upperPath = upper
      .map((value, index) => `${index === 0 ? "M" : "L"}${xOf(index).toFixed(1)} ${yOf(value).toFixed(1)}`)
      .join(" ");
    const lowerPath = [...lower]
      .reverse()
      .map((value, reverseIndex) => {
        const index = points.length - 1 - reverseIndex;
        return `L${xOf(index).toFixed(1)} ${yOf(value).toFixed(1)}`;
      })
      .join(" ");
    const area = points.length > 0 ? `${upperPath} ${lowerPath} Z` : "";
    cumulative = upper;
    return { ...item, area };
  });

  const activePoint = activeIndex === null ? null : points[activeIndex];
  const activeX = activeIndex === null ? null : xOf(activeIndex);
  const labelStep = Math.max(1, Math.ceil(points.length / 6));

  function handlePointer(clientX: number) {
    const element = containerRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || points.length === 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * WIDTH;
    const ratio = Math.min(1, Math.max(0, (svgX - PADDING.left) / plotWidth));
    setActiveIndex(Math.round(ratio * (points.length - 1)));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((current) => {
        const base = current ?? points.length - 1;
        const next = base + (event.key === "ArrowRight" ? 1 : -1);
        return Math.min(points.length - 1, Math.max(0, next));
      });
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  }

  const summary =
    activePoint && activeIndex !== null
      ? `${activePoint.label} 合计 ${formatInt(activePoint.total)}，${activePlatforms
          .map((item) => `${item.name} ${formatInt(activePoint.values[item.platform])}`)
          .join("，")}`
      : `近 ${points.length} 天按平台堆叠的${title}，最后一日 ${formatInt(points[points.length - 1]?.total ?? 0)}`;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul aria-label="按平台趋势图例" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {platforms.map((item) => (
          <li
            key={item.platform}
            data-testid={`trend-legend-${item.platform}`}
            className="inline-flex items-center gap-1.5 text-[13px] text-foreground"
          >
            <PlatformDot platform={item.platform} size="sm" />
            <span>{item.name}</span>
            <span className="font-semibold tabular-nums">{item.share.toFixed(1)}%</span>
          </li>
        ))}
      </ul>
      <div
        ref={containerRef}
        role="group"
        tabIndex={0}
        aria-label={`${title}堆叠图，${summary}。可用左右方向键查看每日数据。`}
        data-testid="platform-trend-chart"
        onPointerMove={(event) => handlePointer(event.clientX)}
        onPointerLeave={() => setActiveIndex(null)}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={handleKeyDown}
        className="relative touch-pan-y rounded-none outline-none"
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${title}，${summary}`}
          className="h-auto w-full"
        >
          <title>{title}</title>
          {ticks.map((tick) => {
            const y = yOf(tick);
            return (
              <g key={tick}>
                <line
                  x1={PADDING.left}
                  x2={WIDTH - PADDING.right}
                  y1={y}
                  y2={y}
                  stroke="var(--color-separator)"
                  strokeDasharray="3 5"
                />
                <text
                  x={PADDING.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  style={{ fontSize: 12 }}
                >
                  {formatCompact(tick)}
                </text>
              </g>
            );
          })}
          {layers.map((layer) => (
            <path
              key={layer.platform}
              d={layer.area}
              fill={getPlatformTheme(layer.platform).color}
              fillOpacity="0.78"
              stroke="var(--color-surface)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          ))}
          {points.map((point, index) => {
            if (index % labelStep !== 0 && index !== points.length - 1) return null;
            return (
              <text
                key={point.dateKey}
                x={xOf(index)}
                y={HEIGHT - 10}
                textAnchor={
                  index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"
                }
                className="fill-muted-foreground"
                style={{ fontSize: 12 }}
              >
                {point.label}
              </text>
            );
          })}
          {activeX !== null ? (
            <line
              x1={activeX}
              x2={activeX}
              y1={PADDING.top}
              y2={PADDING.top + plotHeight}
              stroke="var(--color-ink-secondary)"
              strokeOpacity="0.5"
              strokeDasharray="3 4"
            />
          ) : null}
        </svg>
        {activePoint && activeX !== null ? (
          <div
            role="status"
            className="glass-surface-strong pointer-events-none absolute top-2 z-10 flex min-w-[160px] -translate-x-1/2 flex-col gap-1 rounded-[4px] border border-border bg-card px-3 py-2 text-[12px] shadow-[var(--shadow-float)]"
            style={{
              left: `${Math.min(80, Math.max(20, (activeX / WIDTH) * 100))}%`,
            }}
          >
            <span className="font-semibold text-foreground">{activePoint.dateKey}</span>
            <span className="tabular-nums text-foreground">
              合计 {formatInt(activePoint.total)}
            </span>
            {activePlatforms.map((item) => (
              <span
                key={item.platform}
                className="flex items-center justify-between gap-3 tabular-nums text-muted-foreground"
              >
                <span className="inline-flex items-center gap-1.5">
                  <PlatformDot platform={item.platform} size="sm" />
                  {item.name}
                </span>
                <span>{formatInt(activePoint.values[item.platform])}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <details className="rounded-none border border-border bg-[var(--color-surface-muted)]/35 px-3 py-2 text-[13px] text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground outline-none">
          查看数据表
        </summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full min-w-[420px] text-left text-[12px]">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">日期</th>
                {activePlatforms.map((item) => (
                  <th key={item.platform} className="py-1 pr-3 font-medium">
                    {item.name}
                  </th>
                ))}
                <th className="py-1 font-medium">合计</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-foreground">
              {points.map((point) => (
                <tr key={point.dateKey} className="border-t border-border/50">
                  <td className="py-1 pr-3">{point.dateKey}</td>
                  {activePlatforms.map((item) => (
                    <td key={item.platform} className="py-1 pr-3">
                      {formatInt(point.values[item.platform])}
                    </td>
                  ))}
                  <td className="py-1">{formatInt(point.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
