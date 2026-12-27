import fs from "node:fs";
import {
  chromium,
  type BrowserContext,
  type Page,
} from "playwright";
import { ConnectorError } from "./adapters/common/errors.ts";
import type { ConnectorPlatformId } from "./adapters/common/types.ts";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export type BrowserChannel = "msedge" | "chrome";

export function normalizeBrowserChannel(
  value: string | undefined = process.env.CONNECTOR_BROWSER_CHANNEL,
): BrowserChannel {
  const normalized = (value ?? "").trim().toLowerCase();
  if (!normalized) {
    return "msedge";
  }
  if (normalized === "msedge" || normalized === "chrome") {
    return normalized;
  }
  throw new Error(
    `CONNECTOR_BROWSER_CHANNEL 仅支持 msedge 或 chrome，当前值为：${value}`,
  );
}

// 仅拦截顶层文档导航：只允许 4 个平台官方后台与工作台/本机回环地址，
// 子资源（图片、样式、脚本）不做拦截，避免破坏真实页面加载。
export function isNavigationRequestAllowed(
  url: string,
  resourceType: string,
  allowedHosts: string[],
): boolean {
  if (resourceType !== "document") {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (LOOPBACK_HOSTS.has(host)) {
      return true;
    }
    return allowedHosts.some((allowed) => allowed.toLowerCase() === host);
  } catch {
    return false;
  }
}

export type BrowserController = {
  getPage(platform: ConnectorPlatformId): Promise<Page>;
  isOpen(): boolean;
  close(): Promise<void>;
};

export type BrowserControllerOptions = {
  profileDir: string;
  allowedHosts: string[];
  channel?: BrowserChannel;
};

export function createBrowserController(options: BrowserControllerOptions): BrowserController {
  const channel = options.channel ?? normalizeBrowserChannel();
  let context: BrowserContext | null = null;
  const pages = new Map<ConnectorPlatformId, Page>();

  async function launch(): Promise<BrowserContext> {
    fs.mkdirSync(options.profileDir, { recursive: true });
    let created: BrowserContext;
    try {
      created = await chromium.launchPersistentContext(options.profileDir, {
        channel,
        headless: false,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message.split("\n")[0] : "";
      throw new ConnectorError(
        "network",
        `无法启动系统浏览器（${channel}）。请确认本机已安装 Microsoft Edge 或 Google Chrome 且有图形界面；如需切换浏览器请设置 CONNECTOR_BROWSER_CHANNEL=msedge 或 chrome。${detail ? `（${detail}）` : ""}`,
      );
    }
    await created.route("**/*", async (route) => {
      const request = route.request();
      if (
        !isNavigationRequestAllowed(
          request.url(),
          request.resourceType(),
          options.allowedHosts,
        )
      ) {
        await route.abort("blockedbyclient").catch(() => undefined);
        return;
      }
      await route.continue().catch(() => undefined);
    });
    created.on("close", () => {
      context = null;
      pages.clear();
    });
    return created;
  }

  return {
    async getPage(platform) {
      if (!context) {
        context = await launch();
      }
      const existing = pages.get(platform);
      if (existing && !existing.isClosed()) {
        return existing;
      }
      const page = await context.newPage();
      pages.set(platform, page);
      page.on("close", () => {
        if (pages.get(platform) === page) {
          pages.delete(platform);
        }
      });
      return page;
    },
    isOpen() {
      return context !== null;
    },
    async close() {
      const current = context;
      context = null;
      pages.clear();
      if (current) {
        await current.close().catch(() => undefined);
      }
    },
  };
}
