export type CountUpFormatOptions = {
  decimals?: number;
  grouping?: boolean;
  compact?: boolean;
  signed?: boolean;
  prefix?: string;
  suffix?: string;
};

/**
 * 数据大屏数字格式化：同一套规则同时用于目标值、动画中间帧与屏幕阅读器文本。
 */
export function formatCountUpValue(
  value: number,
  options: CountUpFormatOptions = {},
): string {
  const decimals = Math.max(0, Math.min(2, Math.trunc(options.decimals ?? 0)));
  const compact = options.compact === true;
  const grouping = options.grouping !== false;

  let body: string;
  if (compact && Math.abs(value) >= 10_000) {
    body = `${(value / 10_000).toFixed(decimals === 0 ? 1 : decimals)} 万`;
  } else if (grouping) {
    body = new Intl.NumberFormat("zh-CN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } else {
    body = value.toFixed(decimals);
  }

  const sign = options.signed === true && value > 0 ? "+" : "";
  return `${sign}${options.prefix ?? ""}${body}${options.suffix ?? ""}`;
}

export function easeOutQuart(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return 1 - (1 - clamped) ** 4;
}
