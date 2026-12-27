import type { Locator, Page } from "playwright";
import { ConnectorError } from "./errors.ts";
import {
  normalizeDateTimeText,
  parseMetricNumber,
  toShanghaiDateKey,
} from "./normalize.ts";
import type {
  AdapterConfig,
  FetchOwnMetricsResult,
  NormalizedTrafficRecord,
  SelectorRule,
} from "./types.ts";

const MAX_METRIC = 1_000_000_000;

function isPositiveMetric(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_METRIC;
}

async function readRawField(
  item: Locator,
  rule: SelectorRule,
  field: string,
  optional: boolean,
): Promise<string | null> {
  let count: number;
  try {
    count = await item.locator(rule.selector).count();
  } catch {
    throw new ConnectorError(
      "selector_missing",
      `字段选择器无效（${field}）：${rule.selector}，请检查平台适配器配置。`,
    );
  }
  if (count === 0) {
    if (optional) {
      return null;
    }
    throw new ConnectorError(
      "selector_missing",
      `缺少字段选择器（${field}）：${rule.selector}，平台页面可能已改版，已停止该平台同步。`,
    );
  }
  const target = item.locator(rule.selector).first();
  let raw: string | null;
  try {
    raw = rule.attribute ? await target.getAttribute(rule.attribute) : await target.innerText();
  } catch {
    throw new ConnectorError(
      "parse_error",
      `读取字段失败（${field}）：${rule.selector}，已停止该平台同步。`,
    );
  }
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    if (optional) {
      return null;
    }
    throw new ConnectorError(
      "parse_error",
      `字段内容为空（${field}）：${rule.selector}，已停止该平台同步。`,
    );
  }
  return trimmed;
}

function convertText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function convertUrl(value: string, pageUrl: string, field: string): string {
  try {
    const resolved = new URL(value, pageUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      throw new Error("bad protocol");
    }
    return resolved.toString();
  } catch {
    throw new ConnectorError(
      "parse_error",
      `无法解析链接字段（${field}）：${value}，已停止该平台同步。`,
    );
  }
}

function convertNumber(value: string, field: string): number {
  const parsed = parseMetricNumber(value);
  if (parsed === null) {
    throw new ConnectorError(
      "parse_error",
      `无法解析数值字段（${field}）：${value}，已停止该平台同步。`,
    );
  }
  return parsed;
}

type ExtractedField = { value: string | number; raw: string };

async function extractRequired(
  item: Locator,
  rule: SelectorRule,
  field: string,
  pageUrl: string,
): Promise<ExtractedField> {
  const raw = await readRawField(item, rule, field, false);
  if (raw === null) {
    throw new ConnectorError(
      "parse_error",
      `字段内容为空（${field}），已停止该平台同步。`,
    );
  }
  switch (rule.type) {
    case "number":
      return { value: convertNumber(raw, field), raw };
    case "url":
      return { value: convertUrl(raw, pageUrl, field), raw };
    case "datetime":
    case "date": {
      const parsed = normalizeDateTimeText(raw);
      if (parsed === null) {
        throw new ConnectorError(
          "parse_error",
          `无法解析时间字段（${field}）：${raw}，已停止该平台同步。`,
        );
      }
      return { value: parsed, raw };
    }
    default:
      return { value: convertText(raw), raw };
  }
}

async function extractOptional(
  item: Locator,
  rule: SelectorRule | undefined,
  field: string,
  pageUrl: string,
): Promise<ExtractedField | null> {
  if (!rule) {
    return null;
  }
  const raw = await readRawField(item, rule, field, true);
  if (raw === null) {
    return null;
  }
  switch (rule.type) {
    case "number":
      return { value: convertNumber(raw, field), raw };
    case "url":
      return { value: convertUrl(raw, pageUrl, field), raw };
    case "datetime":
    case "date": {
      const parsed = normalizeDateTimeText(raw);
      if (parsed === null) {
        throw new ConnectorError(
          "parse_error",
          `无法解析时间字段（${field}）：${raw}，已停止该平台同步。`,
        );
      }
      return { value: parsed, raw };
    }
    default:
      return { value: convertText(raw), raw };
  }
}

export async function safeLocatorCount(locator: Locator, label: string): Promise<number> {
  try {
    return await locator.count();
  } catch {
    throw new ConnectorError(
      "selector_missing",
      `选择器无效（${label}），请检查平台适配器配置，已停止该平台同步。`,
    );
  }
}

export async function extractOwnMetrics(
  page: Page,
  config: AdapterConfig,
  options?: { now?: Date },
): Promise<FetchOwnMetricsResult> {
  const selectorTimeoutMs = config.wait.selectorTimeoutMs;
  const itemLocator = page.locator(config.selectors.workItem);
  const emptyLocator = page.locator(config.selectors.emptyState);

  await Promise.race([
    itemLocator
      .first()
      .waitFor({ state: "visible", timeout: selectorTimeoutMs })
      .then(() => "item")
      .catch(() => "item_timeout"),
    emptyLocator
      .first()
      .waitFor({ state: "visible", timeout: selectorTimeoutMs })
      .then(() => "empty")
      .catch(() => "empty_timeout"),
  ]);

  const itemCount = await safeLocatorCount(itemLocator, "workItem");
  if (itemCount === 0) {
    let emptyConfirmed = false;
    try {
      emptyConfirmed = await emptyLocator.first().isVisible();
    } catch {
      emptyConfirmed = false;
    }
    if (emptyConfirmed) {
      return { records: [], emptyConfirmed: true };
    }
    throw new ConnectorError(
      "parse_error",
      "未能读取到作品列表，且没有出现空列表标记，无法确认账号没有作品，已停止该平台同步并保留上次数据。",
    );
  }

  const statDate = toShanghaiDateKey(options?.now ?? new Date());
  const pageUrl = page.url();
  const records: NormalizedTrafficRecord[] = [];

  for (let index = 0; index < itemCount; index += 1) {
    const item = itemLocator.nth(index);
    const externalId = await extractRequired(item, config.fieldMap.externalId, "externalId", pageUrl);
    const title = await extractRequired(item, config.fieldMap.title, "title", pageUrl);
    const link = await extractRequired(item, config.fieldMap.link, "link", pageUrl);
    const publishedAt = await extractOptional(
      item,
      config.fieldMap.publishedAt,
      "publishedAt",
      pageUrl,
    );
    const views = await extractRequired(item, config.fieldMap.views, "views", pageUrl);
    const likes = await extractRequired(item, config.fieldMap.likes, "likes", pageUrl);
    const comments = await extractRequired(item, config.fieldMap.comments, "comments", pageUrl);
    const shares = await extractRequired(item, config.fieldMap.shares, "shares", pageUrl);
    const favorites = await extractOptional(
      item,
      config.fieldMap.favorites,
      "favorites",
      pageUrl,
    );
    const followerDelta = await extractOptional(
      item,
      config.fieldMap.followerDelta,
      "followerDelta",
      pageUrl,
    );

    const rawFields: Record<string, string | null> = {
      externalId: externalId.raw,
      title: title.raw,
      link: link.raw,
      publishedAt: publishedAt?.raw ?? null,
      views: views.raw,
      likes: likes.raw,
      comments: comments.raw,
      shares: shares.raw,
      favorites: favorites?.raw ?? null,
      followerDelta: followerDelta?.raw ?? null,
    };

    const numericRequired: Record<string, number> = {
      views: views.value as number,
      likes: likes.value as number,
      comments: comments.value as number,
      shares: shares.value as number,
    };
    for (const [field, value] of Object.entries(numericRequired)) {
      if (!isPositiveMetric(value)) {
        throw new ConnectorError(
          "parse_error",
          `数值字段超出范围（${field}）：${value}，已停止该平台同步。`,
        );
      }
    }
    let favoritesValue: number | null = null;
    if (favorites !== null) {
      const parsed = favorites.value as number;
      if (!isPositiveMetric(parsed)) {
        throw new ConnectorError(
          "parse_error",
          `数值字段超出范围（favorites）：${parsed}，已停止该平台同步。`,
        );
      }
      favoritesValue = parsed;
    }
    const followerDeltaValue =
      followerDelta === null ? null : (followerDelta.value as number);
    if (
      followerDeltaValue !== null &&
      (!Number.isInteger(followerDeltaValue) ||
        followerDeltaValue < -MAX_METRIC ||
        followerDeltaValue > MAX_METRIC)
    ) {
      throw new ConnectorError(
        "parse_error",
        `数值字段超出范围（followerDelta）：${followerDeltaValue}，已停止该平台同步。`,
      );
    }

    const externalIdValue = externalId.value as string;
    const titleValue = title.value as string;
    const linkValue = link.value as string;
    if (!externalIdValue || !titleValue) {
      throw new ConnectorError(
        "parse_error",
        "作品外部标识或标题为空，已停止该平台同步。",
      );
    }
    if (externalIdValue.length > 200 || titleValue.length > 500) {
      throw new ConnectorError(
        "parse_error",
        "作品外部标识或标题超长，已停止该平台同步。",
      );
    }

    records.push({
      statDate,
      externalId: externalIdValue,
      title: titleValue,
      link: linkValue,
      publishedAt: (publishedAt?.value as string | undefined) ?? null,
      views: numericRequired.views,
      likes: numericRequired.likes,
      comments: numericRequired.comments,
      shares: numericRequired.shares,
      favorites: favoritesValue,
      followerDelta: followerDeltaValue,
      raw: { fields: rawFields },
    });
  }

  return { records, emptyConfirmed: false };
}
