import type { Locator, Page } from "playwright";
import { ConnectorError } from "./errors.ts";
import { safeLocatorCount } from "./extract.ts";
import { normalizeDateTimeText, parseMetricNumber } from "./normalize.ts";
import {
  hasVisibleSelector,
  navigateReadOnly,
  verifyStructureMarkers,
} from "./page.ts";
import type {
  AdapterConfig,
  FetchOwnCommentsResult,
  NormalizedComment,
  SelectorRule,
} from "./types.ts";

const MAX_METRIC = 1_000_000_000;

function isMetricInRange(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_METRIC;
}

async function readCommentRaw(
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
      `评论字段选择器无效（${field}）：${rule.selector}，请检查平台适配器配置。`,
    );
  }
  if (count === 0) {
    if (optional) {
      return null;
    }
    throw new ConnectorError(
      "selector_missing",
      `缺少评论字段选择器（${field}）：${rule.selector}，平台页面可能已改版，已停止该平台评论同步。`,
    );
  }
  const target = item.locator(rule.selector).first();
  let raw: string | null;
  try {
    raw = rule.attribute
      ? await target.getAttribute(rule.attribute)
      : await target.innerText();
  } catch {
    throw new ConnectorError(
      "parse_error",
      `读取评论字段失败（${field}）：${rule.selector}，已停止该平台评论同步。`,
    );
  }
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    if (optional) {
      return null;
    }
    throw new ConnectorError(
      "parse_error",
      `评论字段内容为空（${field}）：${rule.selector}，已停止该平台评论同步。`,
    );
  }
  return trimmed;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

async function readText(
  item: Locator,
  rule: SelectorRule,
  field: string,
  maxLength: number,
  optional = false,
): Promise<string | null> {
  const raw = await readCommentRaw(item, rule, field, optional);
  if (raw === null) {
    return null;
  }
  const value = normalizeText(raw);
  if (value.length > maxLength) {
    throw new ConnectorError(
      "parse_error",
      `评论字段超长（${field}）：超过 ${maxLength} 字，已停止该平台评论同步。`,
    );
  }
  return value;
}

async function readOptionalNumber(
  item: Locator,
  rule: SelectorRule | undefined,
  field: string,
): Promise<number | null> {
  if (!rule) {
    return null;
  }
  const raw = await readCommentRaw(item, rule, field, true);
  if (raw === null) {
    return null;
  }
  const value = parseMetricNumber(raw);
  if (value === null || !isMetricInRange(value)) {
    throw new ConnectorError(
      "parse_error",
      `无法解析评论数值字段（${field}）：${raw}，已停止该平台评论同步。`,
    );
  }
  return value;
}

async function readOptionalDateTime(
  item: Locator,
  rule: SelectorRule | undefined,
  field: string,
): Promise<string | null> {
  if (!rule) {
    return null;
  }
  const raw = await readCommentRaw(item, rule, field, true);
  if (raw === null) {
    return null;
  }
  const parsed = normalizeDateTimeText(raw);
  if (parsed === null) {
    throw new ConnectorError(
      "parse_error",
      `无法解析评论时间字段（${field}）：${raw}，已停止该平台评论同步。`,
    );
  }
  return parsed;
}

async function waitForCommentListOrEmpty(
  page: Page,
  config: AdapterConfig,
): Promise<void> {
  const timeout = config.wait.selectorTimeoutMs;
  const itemLocator = page.locator(config.comments.selectors.commentItem);
  const emptyLocator = page.locator(config.comments.selectors.emptyState);
  await Promise.race([
    itemLocator
      .first()
      .waitFor({ state: "visible", timeout })
      .then(() => "item")
      .catch(() => "item_timeout"),
    emptyLocator
      .first()
      .waitFor({ state: "visible", timeout })
      .then(() => "empty")
      .catch(() => "empty_timeout"),
  ]);
}

async function extractCommentsFromPage(
  page: Page,
  config: AdapterConfig,
): Promise<{ comments: NormalizedComment[]; empty: boolean }> {
  const commentsConfig = config.comments;
  if (await hasVisibleSelector(page, commentsConfig.selectors.captchaOrRisk)) {
    throw new ConnectorError(
      "captcha_or_risk",
      "检测到验证码或风控提示，请在本机连接器浏览器中手动处理；连接器不会绕过验证，已停止该平台评论同步。",
    );
  }
  if (await hasVisibleSelector(page, commentsConfig.selectors.loggedOut)) {
    throw new ConnectorError(
      "login_required",
      "平台登录已过期，请点击「打开登录」在本机连接器浏览器中手动扫码/登录后重试。",
    );
  }
  if (!(await hasVisibleSelector(page, commentsConfig.selectors.loggedIn))) {
    throw new ConnectorError(
      "selector_missing",
      "未能识别平台登录状态，页面可能已改版，已停止该平台评论同步。",
    );
  }
  const structure = await verifyStructureMarkers(
    page,
    commentsConfig.structureMarkers,
    config.allowedHosts,
  );
  if (!structure.ok) {
    throw new ConnectorError(
      "selector_missing",
      `评论页结构校验失败：${structure.reason}。平台页面可能已改版，已停止该平台评论同步。`,
    );
  }

  await waitForCommentListOrEmpty(page, config);
  const itemLocator = page.locator(commentsConfig.selectors.commentItem);
  const itemCount = await safeLocatorCount(itemLocator, "commentItem");
  if (itemCount === 0) {
    let emptyVisible = false;
    try {
      emptyVisible = await page
        .locator(commentsConfig.selectors.emptyState)
        .first()
        .isVisible();
    } catch {
      emptyVisible = false;
    }
    if (emptyVisible) {
      return { comments: [], empty: true };
    }
    throw new ConnectorError(
      "parse_error",
      "未能读取到评论列表，且没有出现空列表标记，无法确认账号没有评论，已停止该平台评论同步并保留上次数据。",
    );
  }

  const fieldMap = commentsConfig.fieldMap;
  const comments: NormalizedComment[] = [];
  for (let index = 0; index < itemCount; index += 1) {
    if (comments.length >= commentsConfig.limits.maxComments) {
      break;
    }
    const item = itemLocator.nth(index);
    const commentId = (await readText(item, fieldMap.commentId, "commentId", 200))!;
    const workExternalId = (await readText(
      item,
      fieldMap.workExternalId,
      "workExternalId",
      200,
    ))!;
    const workTitle = (await readText(item, fieldMap.workTitle, "workTitle", 500))!;
    const authorName = (await readText(item, fieldMap.authorName, "authorName", 100))!;
    const content = (await readText(item, fieldMap.content, "content", 2000))!;
    const likeCount = await readOptionalNumber(item, fieldMap.likeCount, "likeCount");
    const replyCount = await readOptionalNumber(item, fieldMap.replyCount, "replyCount");
    const commentedAt = await readOptionalDateTime(
      item,
      fieldMap.commentedAt,
      "commentedAt",
    );
    comments.push({
      commentId,
      workExternalId,
      workTitle,
      authorName,
      content,
      likeCount,
      replyCount,
      commentedAt,
      raw: {
        fields: {
          commentId,
          workExternalId,
          workTitle,
          authorName,
          content,
          likeCount,
          replyCount,
          commentedAt,
        },
      },
    });
  }
  return { comments, empty: false };
}

function resolveNextCommentPage(
  href: string | null,
  currentUrl: string,
  config: AdapterConfig,
): string | null {
  const trimmed = href?.trim() ?? "";
  if (!trimmed) {
    return null;
  }
  let resolved: URL;
  try {
    resolved = new URL(trimmed, currentUrl);
  } catch {
    throw new ConnectorError(
      "parse_error",
      "无法解析评论下一页链接，已停止该平台评论同步。",
    );
  }
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
    throw new ConnectorError(
      "parse_error",
      "评论下一页链接协议不受支持，已停止该平台评论同步。",
    );
  }
  const allowed = new Set(config.allowedHosts.map((host) => host.toLowerCase()));
  if (!allowed.has(resolved.hostname.toLowerCase())) {
    throw new ConnectorError(
      "selector_missing",
      `评论下一页链接跳转到未允许的域名（${resolved.hostname}），已停止该平台评论同步。`,
    );
  }
  return resolved.toString();
}

export async function fetchOwnComments(
  page: Page,
  config: AdapterConfig,
  options?: { now?: Date },
): Promise<FetchOwnCommentsResult> {
  void options;
  const commentsConfig = config.comments;
  await navigateReadOnly(page, commentsConfig.url, config);

  const comments: NormalizedComment[] = [];
  const visited = new Set<string>();
  let emptyConfirmed = false;

  for (let pageIndex = 0; pageIndex < commentsConfig.limits.maxPages; pageIndex += 1) {
    const currentUrl = page.url();
    if (visited.has(currentUrl)) {
      break;
    }
    visited.add(currentUrl);

    const pageResult = await extractCommentsFromPage(page, config);
    if (pageResult.empty) {
      if (pageIndex === 0) {
        emptyConfirmed = true;
      }
      break;
    }
    for (const comment of pageResult.comments) {
      if (comments.length >= commentsConfig.limits.maxComments) {
        break;
      }
      comments.push(comment);
    }
    if (comments.length >= commentsConfig.limits.maxComments) {
      break;
    }
    if (pageIndex + 1 >= commentsConfig.limits.maxPages) {
      break;
    }
    const nextSelector = commentsConfig.selectors.nextPage;
    if (!nextSelector) {
      break;
    }
    const nextLocator = page.locator(nextSelector).first();
    let visible = false;
    try {
      visible = await nextLocator.isVisible();
    } catch {
      visible = false;
    }
    if (!visible) {
      break;
    }
    const href = await nextLocator.getAttribute("href").catch(() => null);
    const nextUrl = resolveNextCommentPage(href, page.url(), config);
    if (!nextUrl) {
      break;
    }
    if (visited.has(nextUrl)) {
      break;
    }
    await navigateReadOnly(page, nextUrl, config);
  }

  return {
    comments,
    emptyConfirmed: emptyConfirmed && comments.length === 0,
  };
}
