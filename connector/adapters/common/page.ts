import type { Page } from "playwright";
import { ConnectorError } from "./errors.ts";
import type { AdapterConfig } from "./types.ts";

const NAVIGATION_ATTEMPTS = 2;

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isAllowedHost(url: string, allowedHosts: string[]): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const allowed = new Set(allowedHosts.map((host) => host.toLowerCase()));
    return allowed.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function hasVisibleSelector(
  page: Page,
  selector: string,
  timeoutMs = 0,
): Promise<boolean> {
  const target = page.locator(selector).first();
  if (timeoutMs > 0) {
    try {
      await target.waitFor({ state: "visible", timeout: timeoutMs });
      return true;
    } catch {
      return false;
    }
  }
  try {
    return await target.isVisible();
  } catch {
    return false;
  }
}

export async function navigateReadOnly(
  page: Page,
  url: string,
  config: AdapterConfig,
  maxAttempts: number = NAVIGATION_ATTEMPTS,
): Promise<void> {
  if (!isAllowedHost(url, config.allowedHosts)) {
    throw new ConnectorError(
      "selector_missing",
      `配置的官方地址域名不在允许域名列表中：${hostOf(url) ?? "未知域名"}，已停止该平台。`,
    );
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: config.wait.pageTimeoutMs,
      });
      if (!isAllowedHost(page.url(), config.allowedHosts)) {
        throw new ConnectorError(
          "selector_missing",
          `平台页面跳转到了未允许的域名：${hostOf(page.url()) ?? "未知域名"}，已停止该平台。`,
        );
      }
      return;
    } catch (error) {
      if (error instanceof ConnectorError) {
        throw error;
      }
      lastError = error;
    }
  }
  const detail =
    lastError instanceof Error && lastError.message ? `（${lastError.message.split("\n")[0]}）` : "";
  throw new ConnectorError(
    "network",
    `无法打开平台页面，请检查网络连接后重试${detail}。`,
  );
}

export async function openOfficialPage(
  page: Page,
  url: string,
  config: AdapterConfig,
): Promise<void> {
  await navigateReadOnly(page, url, config);
}

export type PageStructureCheck = { ok: true } | { ok: false; reason: string };

export type StructureMarkers = {
  urlPatterns: string[];
  titleKeywords: string[];
  anchorSelectors: string[];
};

export async function verifyStructureMarkers(
  page: Page,
  markers: StructureMarkers,
  allowedHosts: string[],
): Promise<PageStructureCheck> {
  const currentUrl = page.url();
  if (!isAllowedHost(currentUrl, allowedHosts)) {
    return {
      ok: false,
      reason: `当前页面不在允许的官方域名内（${hostOf(currentUrl) ?? "未知域名"}）`,
    };
  }
  const patterns = markers.urlPatterns.map((pattern) => new RegExp(pattern));
  if (!patterns.some((pattern) => pattern.test(currentUrl))) {
    return { ok: false, reason: "当前页面 URL 与配置的页面结构标记不匹配" };
  }
  const title = await page.title().catch(() => "");
  if (
    markers.titleKeywords.length > 0 &&
    !markers.titleKeywords.some((keyword) => title.includes(keyword))
  ) {
    return { ok: false, reason: "当前页面标题与配置的结构标记不匹配" };
  }
  for (const anchor of markers.anchorSelectors) {
    if (!(await hasVisibleSelector(page, anchor))) {
      return { ok: false, reason: `缺少页面结构锚点（${anchor}）` };
    }
  }
  return { ok: true };
}

export async function verifyPageStructure(
  page: Page,
  config: AdapterConfig,
): Promise<PageStructureCheck> {
  return verifyStructureMarkers(page, config.structureMarkers, config.allowedHosts);
}

export async function verifyPublishStructure(
  page: Page,
  config: AdapterConfig,
): Promise<PageStructureCheck> {
  return verifyStructureMarkers(page, config.publish.structureMarkers, config.allowedHosts);
}
