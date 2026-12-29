import type { Page } from "playwright";
import { ConnectorError } from "./errors.ts";
import { fetchOwnComments } from "./comments.ts";
import { extractOwnMetrics } from "./extract.ts";
import {
  hasVisibleSelector,
  navigateReadOnly,
  openOfficialPage,
  verifyPageStructure,
} from "./page.ts";
import { prefillPublishPage } from "./prefill.ts";
import { matchReceiptRecord } from "./receipt-match.ts";
import type {
  AdapterConfig,
  FetchOwnCommentsResult,
  FetchOwnMetricsResult,
  LoginCheckResult,
  PlatformAdapter,
  PrefillRequest,
  PrefillResult,
  ReceiptMatchInput,
  ReceiptMatchResult,
} from "./types.ts";

export async function checkLogin(page: Page, config: AdapterConfig): Promise<LoginCheckResult> {
  await navigateReadOnly(page, config.officialUrls.works, config);
  if (await hasVisibleSelector(page, config.selectors.captchaOrRisk)) {
    return {
      status: "captcha_or_risk",
      message:
        "检测到验证码或风控提示，请在本机连接器浏览器中手动处理；连接器不会绕过验证，已停止该平台同步。",
    };
  }
  if (await hasVisibleSelector(page, config.selectors.loggedOut)) {
    return {
      status: "login_required",
      message:
        "平台登录已过期或尚未登录，请点击「打开登录」在本机连接器浏览器中手动扫码/登录后重试。",
    };
  }
  if (!(await hasVisibleSelector(page, config.selectors.loggedIn))) {
    return {
      status: "selector_missing",
      message:
        "未能识别平台登录状态，页面可能已改版（登录态选择器缺失），已停止该平台同步。",
    };
  }
  const structure = await verifyPageStructure(page, config);
  if (!structure.ok) {
    return {
      status: "selector_missing",
      message: `页面结构校验失败：${structure.reason}。平台页面可能已改版，已停止该平台同步。`,
    };
  }
  return { status: "logged_in", message: "" };
}

export async function fetchOwnMetrics(
  page: Page,
  config: AdapterConfig,
  options?: { now?: Date },
): Promise<FetchOwnMetricsResult> {
  const structure = await verifyPageStructure(page, config);
  if (!structure.ok) {
    throw new ConnectorError(
      "selector_missing",
      `页面结构校验失败：${structure.reason}。平台页面可能已改版，已停止该平台同步。`,
    );
  }
  if (await hasVisibleSelector(page, config.selectors.captchaOrRisk)) {
    throw new ConnectorError(
      "captcha_or_risk",
      "检测到验证码或风控提示，请在本机连接器浏览器中手动处理；连接器不会绕过验证，已停止该平台同步。",
    );
  }
  if (await hasVisibleSelector(page, config.selectors.loggedOut)) {
    throw new ConnectorError(
      "login_required",
      "平台登录已过期，请点击「打开登录」在本机连接器浏览器中手动扫码/登录后重试。",
    );
  }
  return extractOwnMetrics(page, config, options);
}

export function createPlatformAdapter(config: AdapterConfig): PlatformAdapter {
  return {
    platform: config.platform,
    config,
    checkLogin(page: Page): Promise<LoginCheckResult> {
      return checkLogin(page, config);
    },
    openLogin(page: Page): Promise<void> {
      return openOfficialPage(page, config.officialUrls.login, config);
    },
    fetchOwnMetrics(
      page: Page,
      options?: { now?: Date },
    ): Promise<FetchOwnMetricsResult> {
      return fetchOwnMetrics(page, config, options);
    },
    fetchOwnComments(
      page: Page,
      options?: { now?: Date },
    ): Promise<FetchOwnCommentsResult> {
      return fetchOwnComments(page, config, options);
    },
    prefillPublishPage(
      page: Page,
      request: PrefillRequest,
      options?: { uploadsRoot?: string },
    ): Promise<PrefillResult> {
      return prefillPublishPage(page, config, request, options);
    },
    async detectReceipt(
      page: Page,
      input: ReceiptMatchInput,
      options?: { now?: Date },
    ): Promise<ReceiptMatchResult> {
      const login = await checkLogin(page, config);
      if (login.status !== "logged_in") {
        const kind =
          login.status === "captcha_or_risk"
            ? "captcha_or_risk"
            : login.status === "login_required"
              ? "login_required"
              : "selector_missing";
        throw new ConnectorError(
          kind,
          login.message || "未能确认平台登录状态，已停止检测发布结果。",
        );
      }
      const result = await fetchOwnMetrics(page, config, options);
      return matchReceiptRecord(result.records, input);
    },
  };
}
