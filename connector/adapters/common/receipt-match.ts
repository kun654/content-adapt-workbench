import { ConnectorError } from "./errors.ts";
import type {
  NormalizedTrafficRecord,
  ReceiptMatchInput,
  ReceiptMatchResult,
} from "./types.ts";

export function normalizeTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeLink(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}${url.search}`.toLowerCase();
  } catch {
    return null;
  }
}

function parseWindowBound(value: string, label: string): number {
  const time = Date.parse(value);
  if (Number.isNaN(time)) {
    throw new ConnectorError("parse_error", `回执匹配窗口的${label}格式无效。`);
  }
  return time;
}

function matchedResult(record: NormalizedTrafficRecord): ReceiptMatchResult {
  return {
    status: "matched",
    candidateCount: 1,
    matched: record,
    message: `已在作品列表中唯一匹配到「${record.title}」，将写回发布回执。`,
  };
}

export function matchReceiptRecord(
  records: NormalizedTrafficRecord[],
  input: ReceiptMatchInput,
): ReceiptMatchResult {
  const windowStart = parseWindowBound(input.windowStart, "开始时间");
  const windowEnd = parseWindowBound(input.windowEnd, "结束时间");
  if (windowStart > windowEnd) {
    throw new ConnectorError("parse_error", "回执匹配窗口的起止时间顺序无效。");
  }

  const expectedLink = normalizeLink(input.link);
  if (expectedLink) {
    const linkMatches = records.filter(
      (record) => normalizeLink(record.link) === expectedLink,
    );
    if (linkMatches.length === 1) {
      return matchedResult(linkMatches[0]);
    }
    if (linkMatches.length > 1) {
      return {
        status: "ambiguous",
        candidateCount: linkMatches.length,
        matched: null,
        message: `按链接找到 ${linkMatches.length} 个候选作品，无法唯一确认，请手动填写发布回执。`,
      };
    }
  }

  const expectedTitle = normalizeTitle(input.title);
  if (!expectedTitle) {
    return {
      status: "not_found",
      candidateCount: 0,
      matched: null,
      message: "缺少可用于匹配的作品标题，未自动写入回执，请手动填写。",
    };
  }
  const titleMatches = records.filter((record) => {
    if (normalizeTitle(record.title) !== expectedTitle) {
      return false;
    }
    if (!record.publishedAt) {
      return false;
    }
    const publishedAt = Date.parse(record.publishedAt);
    if (Number.isNaN(publishedAt)) {
      return false;
    }
    return publishedAt >= windowStart && publishedAt <= windowEnd;
  });
  if (titleMatches.length === 1) {
    return matchedResult(titleMatches[0]);
  }
  if (titleMatches.length > 1) {
    return {
      status: "ambiguous",
      candidateCount: titleMatches.length,
      matched: null,
      message: `按标题和发布时间窗口找到 ${titleMatches.length} 个候选作品，无法唯一确认，请手动填写发布回执。`,
    };
  }
  return {
    status: "not_found",
    candidateCount: 0,
    matched: null,
    message: "未在作品列表中找到标题与发布时间窗口匹配的作品，未自动写入回执，请手动填写。",
  };
}
