import { DEFAULT_TIME_ZONE } from "../shared/time";
import { formatMicrosUsd } from "./pricing";

export type PreviewText = {
  full: string;
  preview: string;
  truncated: boolean;
};

export function splitPreview(text: string, maxLength = 300): PreviewText {
  const full = text;
  if (maxLength <= 0 || text.length <= maxLength) {
    return { full, preview: text, truncated: false };
  }
  return {
    full,
    preview: `${text.slice(0, maxLength)}…`,
    truncated: true,
  };
}

export function formatToolPayload(value: unknown, maxLength = 300): PreviewText {
  if (value === null || value === undefined) {
    return { full: "", preview: "", truncated: false };
  }
  let text: string;
  if (typeof value === "string") {
    text = value;
  } else {
    try {
      text = JSON.stringify(value, null, 2) ?? String(value);
    } catch {
      text = String(value);
    }
  }
  return splitPreview(text, maxLength);
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "—";
  const value = Math.max(0, Math.round(ms));
  if (value < 1000) return `${value} ms`;
  if (value < 60_000) return `${(value / 1000).toFixed(2)} s`;
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.round((value % 60_000) / 1000);
  return `${minutes} 分 ${seconds} 秒`;
}

export function formatTokenCount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

type CostSummaryInput = {
  costMicros: number;
  pricedCalls: number;
  unpricedCalls: number;
};

export function formatRunCost(input: CostSummaryInput): string {
  const parts: string[] = [];
  if (input.pricedCalls > 0) {
    parts.push(formatMicrosUsd(input.costMicros));
  }
  if (input.unpricedCalls > 0) {
    parts.push(
      input.pricedCalls > 0
        ? `另有 ${input.unpricedCalls} 次未定价调用`
        : `未定价（${input.unpricedCalls} 次调用）`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : "暂无调用";
}

export function formatXrayTimestamp(date: Date): string {
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: DEFAULT_TIME_ZONE,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
