const COMPACT_NUMBER_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(万|亿|w|k)?$/i;

export function parseMetricNumber(raw: string | null | undefined): number | null {
  const compact = (raw ?? "").trim().replace(/[,，\s]/g, "");
  if (!compact) {
    return null;
  }
  const match = COMPACT_NUMBER_PATTERN.exec(compact);
  if (!match) {
    return null;
  }
  const base = Number(match[1]);
  if (!Number.isFinite(base)) {
    return null;
  }
  const unit = (match[2] ?? "").toLowerCase();
  const multiplier =
    unit === "万" || unit === "w"
      ? 10_000
      : unit === "亿"
        ? 100_000_000
        : unit === "k"
          ? 1_000
          : 1;
  return Math.round(base * multiplier);
}

export function isValidDateParts(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeDateText(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) {
    return null;
  }
  const match =
    /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/.exec(value) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidDateParts(year, month, day)) {
    return null;
  }
  return formatDateParts(year, month, day);
}

export function normalizeDateTimeText(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) {
    return null;
  }
  const dateOnly = normalizeDateText(value);
  if (dateOnly && /^\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?$/.test(value)) {
    return `${dateOnly}T00:00:00.000Z`;
  }
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return dateOnly ? `${dateOnly}T00:00:00.000Z` : null;
  }
  return new Date(timestamp).toISOString();
}

export function toShanghaiDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }
  return `${values.year}-${values.month}-${values.day}`;
}
