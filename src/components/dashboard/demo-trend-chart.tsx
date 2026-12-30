"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { DemoFanPoint } from "./demo-data";

const WIDTH = 680;
const HEIGHT = 260;
const PADDING = { top: 18, right: 18, bottom: 34, left: 52 };

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
}

function niceTicks(min: number, max: number): number[] {
  const span = Math.max(1, max - min);
  const rawStep = span / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude);
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step; value += step) {
    ticks.push(value);
  }
  return ticks;
}

export function TrendChart({
  points,
  title,
  metricName,
  valueLabel,
  deltaLabel,
}: {
  points: DemoFanPoint[];
  title: string;
  metricName: string;
  valueLabel: string;
  deltaLabel: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const values = points.map((point) => point.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const ticks = niceTicks(minValue, maxValue);
  const axisMin = Math.min(...ticks);
  const axisMax = Math.max(...ticks);
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;

  const xOf = (index: number) =>
    PADDING.left +
    (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const yOf = (value: number) =>
    PADDING.top + (1 - (value - axisMin) / Math.max(1, axisMax - axisMin)) * plotHeight;

  const coords = points.map((point, index) => ({
    x: xOf(index),
    y: yOf(point.value),
  }));
  const line = coords
    .map((coord, index) => `${index === 0 ? "M" : "L"}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(" ");
  const area =
    coords.length > 0
      ? `${line} L${coords[coords.length - 1].x.toFixed(1)} ${PADDING.top + plotHeight} L${coords[0].x.toFixed(1)} ${PADDING.top + plotHeight} Z`
      : "";

  const activePoint = activeIndex === null ? null : points[activeIndex];
  const activeCoord = activeIndex === null ? null : coords[activeIndex];
  const labelStep = Math.max(1, Math.ceil(points.length / 6));

  function handlePointer(clientX: number) {
    const element = containerRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0) return;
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
      ? `${activePoint.label} ${metricName} ${formatFull(activePoint.value)}，${deltaLabel} ${activePoint.gained >= 0 ? "+" : ""}${formatFull(activePoint.gained)}`
      : `近 ${points.length} 天${metricName}每日趋势，最后一日 ${formatFull(points[points.length - 1]?.value ?? 0)}`;

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={containerRef}
        role="group"
        tabIndex={0}
        aria-label={`${title}图，${summary}。可用左右方向键查看每日数据。`}
        onPointerMove={(event) => handlePointer(event.clientX)}
        onPointerLeave={() => setActiveIndex(null)}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={handleKeyDown}
        className="relative touch-pan-y rounded-[14px] outline-none"
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${title}，${summary}`}
          className="h-auto w-full"
        >
          <title>{title}</title>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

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
                  x={PADDING.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  style={{ fontSize: 12 }}
                >
                  {formatFull(tick)}
                </text>
              </g>
            );
          })}

          {area ? <path d={area} fill={`url(#${gradientId})`} /> : null}
          {line ? (
            <path
              d={line}
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {points.map((point, index) => {
            if (index % labelStep !== 0 && index !== points.length - 1) return null;
            return (
              <text
                key={point.dateKey}
                x={xOf(index)}
                y={HEIGHT - 10}
                textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
                className="fill-muted-foreground"
                style={{ fontSize: 12 }}
              >
                {point.label}
              </text>
            );
          })}

          {activeCoord ? (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={PADDING.top}
                y2={PADDING.top + plotHeight}
                stroke="var(--color-brand)"
                strokeOpacity="0.35"
                strokeDasharray="3 4"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="6"
                fill="var(--color-surface)"
                stroke="var(--color-brand)"
                strokeWidth="2.5"
              />
            </g>
          ) : (
            <circle
              cx={coords[coords.length - 1]?.x}
              cy={coords[coords.length - 1]?.y}
              r="4.5"
              fill="var(--color-surface)"
              stroke="var(--color-brand)"
              strokeWidth="2.5"
            />
          )}
        </svg>

        {activePoint && activeCoord ? (
          <div
            role="status"
            className="glass-surface-strong pointer-events-none absolute top-2 z-10 flex min-w-[150px] -translate-x-1/2 flex-col gap-0.5 rounded-[14px] px-3 py-2 text-xs shadow-[var(--shadow-float)]"
            style={{
              left: `${Math.min(82, Math.max(18, (activeCoord.x / WIDTH) * 100))}%`,
            }}
          >
            <span className="font-semibold text-foreground">{activePoint.label}</span>
            <span className="tabular-nums text-foreground">
              {metricName} {formatFull(activePoint.value)}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {deltaLabel} {activePoint.gained >= 0 ? "+" : ""}
              {formatFull(activePoint.gained)}
            </span>
          </div>
        ) : null}
      </div>

      <details className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground outline-none">
          查看数据表
        </summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">日期</th>
                <th className="py-1 pr-3 font-medium">{valueLabel}</th>
                <th className="py-1 font-medium">{deltaLabel}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-foreground">
              {points.map((point) => (
                <tr key={point.dateKey} className="border-t border-border/50">
                  <td className="py-1 pr-3">{point.dateKey}</td>
                  <td className="py-1 pr-3">{formatFull(point.value)}</td>
                  <td className="py-1">
                    {point.gained >= 0 ? "+" : ""}
                    {formatFull(point.gained)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}


export const DemoTrendChart = TrendChart;
