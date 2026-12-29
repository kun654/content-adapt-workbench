import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlatformAdapter } from "./adapter.ts";
import { loadAdapterConfig } from "./config.ts";
import { ConnectorError } from "./errors.ts";
import {
  CONNECTOR_PLATFORM_IDS,
  type AdapterConfig,
  type ConnectorPlatformId,
} from "./types.ts";

const adaptersRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configs = new Map<ConnectorPlatformId, AdapterConfig>(
  CONNECTOR_PLATFORM_IDS.map((platform) => [platform, loadAdapterConfig(platform)]),
);

const NOW = new Date("2026-12-26T18:00:00Z");

function fixture(platform: ConnectorPlatformId, name: string): string {
  return fs.readFileSync(
    path.join(adaptersRoot, platform, "fixtures", `${name}.html`),
    "utf8",
  );
}

function fastAdapter(config: AdapterConfig) {
  return createPlatformAdapter({
    ...config,
    wait: { pageTimeoutMs: 3000, selectorTimeoutMs: 250 },
  });
}

function lastClass(selector: string): string {
  const token = selector.split(/\s+/).pop() ?? "";
  return token.replace(/^\./, "");
}

async function expectConnectorError(
  promise: Promise<unknown>,
  kind: string,
  messagePart?: string,
) {
  try {
    await promise;
    throw new Error("Expected ConnectorError");
  } catch (error) {
    expect(error).toBeInstanceOf(ConnectorError);
    expect((error as ConnectorError).kind).toBe(kind);
    if (messagePart) {
      expect((error as ConnectorError).message).toContain(messagePart);
    }
  }
}

describe("平台适配器夹具测试（不访问真实平台）", { timeout: 60_000 }, () => {
  let browser: Browser | undefined;

  beforeAll(async () => {
    try {
      browser = await chromium.launch({ headless: true });
    } catch {
      // 未安装 Playwright 自带 Chromium 时回退到本机系统 Edge，仅用于加载本地夹具。
      browser = await chromium.launch({ channel: "msedge", headless: true });
    }
  });

  afterAll(async () => {
    await browser?.close();
  });

  async function withRoute(
    platform: ConnectorPlatformId,
    initialHtml: string,
    run: (page: Page, setHtml: (html: string) => void) => Promise<void>,
    options?: { abort?: boolean; customConfig?: AdapterConfig },
  ) {
    const context = await browser!.newContext();
    const page = await context.newPage();
    const config = options?.customConfig ?? configs.get(platform)!;
    let html = initialHtml;
    const pattern = `${new URL(config.officialUrls.works).origin}/**`;
    await page.route(pattern, async (route) => {
      if (options?.abort) {
        await route.abort("failed");
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: html,
      });
    });
    try {
      await run(page, (next) => {
        html = next;
      });
    } finally {
      await context.close();
    }
  }

  for (const platform of CONNECTOR_PLATFORM_IDS) {
    const config = configs.get(platform)!;
    const displayName = config.displayName;
    const host = config.allowedHosts[0];

    it(`${platform}：登录检测、数据提取、空列表与保守失败夹具`, async () => {
      const adapter = fastAdapter(config);
      await withRoute(platform, fixture(platform, "works"), async (page, setHtml) => {
        const login = await adapter.checkLogin(page);
        expect(login.status).toBe("logged_in");

        const result = await adapter.fetchOwnMetrics(page, { now: NOW });
        expect(result.emptyConfirmed).toBe(false);
        expect(result.records).toHaveLength(2);
        const [first, second] = result.records;
        expect(first).toMatchObject({
          statDate: "2026-12-27",
          externalId: `${platform}-1001`,
          title: `${displayName}示例作品一：本地同步`,
          link: `https://${host}/work/${platform}-1001`,
          publishedAt: "2026-12-20T02:30:00.000Z",
          views: 12000,
          likes: 3456,
          comments: 88,
          shares: 12,
          favorites: 230,
          followerDelta: platform === "wechat" || platform === "douyin" ? 15 : null,
        });
        expect(second).toMatchObject({
          statDate: "2026-12-27",
          externalId: `${platform}-1002`,
          title: `${displayName}示例作品二：数据复盘`,
          link: `https://${host}/work/${platform}-1002`,
          publishedAt: "2026-12-18T01:00:00.000Z",
          views: 9876,
          likes: 1500,
          comments: 0,
          shares: 7,
          favorites: 45,
          followerDelta: platform === "wechat" || platform === "douyin" ? -3 : null,
        });
        expect(first.raw).toMatchObject({
          fields: { views: "1.2万", likes: "3,456", title: `${displayName}示例作品一：本地同步` },
        });

        setHtml(fixture(platform, "login"));
        expect((await adapter.checkLogin(page)).status).toBe("login_required");

        setHtml(fixture(platform, "risk"));
        const risk = await adapter.checkLogin(page);
        expect(risk.status).toBe("captcha_or_risk");
        expect(risk.message).toContain("验证码或风控");

        setHtml(fixture(platform, "changed"));
        const changed = await adapter.checkLogin(page);
        expect(changed.status).toBe("selector_missing");
        expect(changed.message).toContain("页面结构校验失败");

        setHtml(fixture(platform, "empty"));
        expect((await adapter.checkLogin(page)).status).toBe("logged_in");
        const empty = await adapter.fetchOwnMetrics(page, { now: NOW });
        expect(empty).toEqual({ records: [], emptyConfirmed: true });

        setHtml(fixture(platform, "no-list"));
        expect((await adapter.checkLogin(page)).status).toBe("logged_in");
        await expectConnectorError(
          adapter.fetchOwnMetrics(page, { now: NOW }),
          "parse_error",
          "无法确认账号没有作品",
        );
      });
    });

    it(`${platform}：选择器来自配置（改名夹具 + 改配置可切换目标）`, async () => {
      const titleClass = lastClass(config.fieldMap.title.selector);
      const linkClass = lastClass(config.fieldMap.link.selector);
      let renamed = fixture(platform, "works").replaceAll(
        `class="${titleClass}"`,
        `class="${titleClass}-alt"`,
      );
      const linkInsideTitle = config.fieldMap.link.selector.startsWith(
        `${config.fieldMap.title.selector} `,
      );
      if (!linkInsideTitle) {
        renamed = renamed.replaceAll(
          `class="${linkClass}"`,
          `class="${linkClass}-alt"`,
        );
      }

      const override: AdapterConfig = structuredClone(config);
      override.fieldMap.title = {
        ...override.fieldMap.title,
        selector: `.${titleClass}-alt`,
      };
      override.fieldMap.link = {
        ...override.fieldMap.link,
        selector: linkInsideTitle ? `.${titleClass}-alt a` : `.${linkClass}-alt`,
      };

      await withRoute(
        platform,
        renamed,
        async (page) => {
          await page.goto(config.officialUrls.works);
          const configured = fastAdapter(override);
          const result = await configured.fetchOwnMetrics(page, { now: NOW });
          expect(result.records[0].title).toBe(`${displayName}示例作品一：本地同步`);

          const original = fastAdapter(config);
          await expectConnectorError(
            original.fetchOwnMetrics(page, { now: NOW }),
            "selector_missing",
            "title",
          );
        },
        { customConfig: override },
      );
    });

    it(`${platform}：评论页提取、分页上限、空态与保守失败夹具`, async () => {
      const adapter = fastAdapter(config);
      const origin = new URL(config.comments.url).origin;

      async function withPagedComments(
        pages: { page2?: string } | { html: string },
        run: (page: Page) => Promise<void>,
      ) {
        const context = await browser!.newContext();
        const page = await context.newPage();
        await page.route(`${origin}/**`, async (route) => {
          const url = route.request().url();
          const body =
            "html" in pages
              ? pages.html
              : url.includes("page=2")
                ? pages.page2 ?? fixture(platform, "comments")
                : fixture(platform, "comments");
          await route.fulfill({
            status: 200,
            contentType: "text/html; charset=utf-8",
            body,
          });
        });
        try {
          await run(page);
        } finally {
          await context.close();
        }
      }

      await withPagedComments(
        { page2: fixture(platform, "comments-page2") },
        async (page) => {
          const result = await adapter.fetchOwnComments(page, { now: NOW });
          expect(result.emptyConfirmed).toBe(false);
          expect(result.comments).toHaveLength(3);
          expect(result.comments[0]).toMatchObject({
            commentId: `${platform}-c-1001`,
            workExternalId: `${platform}-1001`,
            workTitle: `${platform}示例作品一：本地同步`,
            authorName: "用户A",
            content: "请问这个教程适合新手吗？",
            likeCount: 12,
            replyCount: 1,
            commentedAt: "2026-12-21T02:00:00.000Z",
            raw: { fields: { content: "请问这个教程适合新手吗？" } },
          });
          expect(result.comments[1]).toMatchObject({
            commentId: `${platform}-c-1002`,
            content: "不同意，这个价格太贵了，不值",
            likeCount: 3,
            replyCount: 0,
            commentedAt: "2026-12-21T03:00:00.000Z",
          });
          expect(result.comments[2]).toMatchObject({
            commentId: `${platform}-c-1003`,
            authorName: "用户C",
            content: "希望出一期详细教程，求更新",
            likeCount: 30,
            replyCount: 2,
            commentedAt: "2026-12-22T01:00:00.000Z",
          });
          expect(new URL(page.url()).searchParams.get("page")).toBe("2");
        },
      );

      const onePage = structuredClone(config);
      onePage.comments.limits.maxPages = 1;
      await withPagedComments(
        { page2: fixture(platform, "comments-page2") },
        async (page) => {
          const result = await fastAdapter(onePage).fetchOwnComments(page, { now: NOW });
          expect(result.comments.map((comment) => comment.commentId)).toEqual([
            `${platform}-c-1001`,
            `${platform}-c-1002`,
          ]);
          expect(new URL(page.url()).searchParams.has("page")).toBe(false);
        },
      );

      const oneComment = structuredClone(config);
      oneComment.comments.limits.maxComments = 1;
      await withPagedComments(
        { page2: fixture(platform, "comments-page2") },
        async (page) => {
          const result = await fastAdapter(oneComment).fetchOwnComments(page, {
            now: NOW,
          });
          expect(result.comments.map((comment) => comment.commentId)).toEqual([
            `${platform}-c-1001`,
          ]);
          expect(new URL(page.url()).searchParams.has("page")).toBe(false);
        },
      );

      await withRoute(platform, fixture(platform, "comments-empty"), async (page) => {
        const result = await adapter.fetchOwnComments(page, { now: NOW });
        expect(result).toEqual({ comments: [], emptyConfirmed: true });
      });

      await withRoute(platform, fixture(platform, "comments-no-list"), async (page) => {
        await expectConnectorError(
          adapter.fetchOwnComments(page, { now: NOW }),
          "parse_error",
          "无法确认账号没有评论",
        );
      });

      await withRoute(platform, fixture(platform, "login"), async (page) => {
        await expectConnectorError(
          adapter.fetchOwnComments(page, { now: NOW }),
          "login_required",
          "登录已过期",
        );
      });

      await withRoute(platform, fixture(platform, "risk"), async (page) => {
        await expectConnectorError(
          adapter.fetchOwnComments(page, { now: NOW }),
          "captcha_or_risk",
          "验证码或风控",
        );
      });

      await withRoute(platform, fixture(platform, "changed"), async (page) => {
        await expectConnectorError(
          adapter.fetchOwnComments(page, { now: NOW }),
          "selector_missing",
          "评论页结构校验失败",
        );
      });
    });
  }

  it("评论字段选择器来自配置：改配置可匹配改版夹具，未改配置时按 selector_missing 停止", async () => {
    const config = configs.get("xiaohongshu")!;
    const renamed = fixture("xiaohongshu", "comments").replaceAll(
      'class="comment-content"',
      'class="comment-content-alt"',
    );
    const override = structuredClone(config);
    override.comments.fieldMap.content = {
      selector: ".comment-content-alt",
      type: "text",
    };
    await withRoute("xiaohongshu", renamed, async (page) => {
      const configured = await fastAdapter(override).fetchOwnComments(page, {
        now: NOW,
      });
      expect(configured.comments[0].content).toBe("请问这个教程适合新手吗？");
      await expectConnectorError(
        fastAdapter(config).fetchOwnComments(page, { now: NOW }),
        "selector_missing",
        "content",
      );
    });
  });

  it("缺失字段选择器时按 selector_missing 停止，不返回部分数据", async () => {
    const config = configs.get("xiaohongshu")!;
    const broken: AdapterConfig = structuredClone(config);
    broken.wait = { pageTimeoutMs: 3000, selectorTimeoutMs: 250 };
    broken.fieldMap.views = { selector: ".renamed-views", type: "number" };
    await withRoute("xiaohongshu", fixture("xiaohongshu", "works"), async (page) => {
      await page.goto(config.officialUrls.works);
      const adapter = createPlatformAdapter(broken);
      await expectConnectorError(
        adapter.fetchOwnMetrics(page, { now: NOW }),
        "selector_missing",
        "views",
      );
    });
  });

  it("数值解析失败时按 parse_error 停止", async () => {
    const config = configs.get("xiaohongshu")!;
    const adapter = fastAdapter(config);
    const brokenHtml = fixture("xiaohongshu", "works").replace(">1.2万<", ">abc<");
    await withRoute("xiaohongshu", brokenHtml, async (page) => {
      await page.goto(config.officialUrls.works);
      await expectConnectorError(
        adapter.fetchOwnMetrics(page, { now: NOW }),
        "parse_error",
        "无法解析数值字段",
      );
    });
  });

  it("网络失败归类为 network；打开登录页只导航到官方登录地址", async () => {
    const config = configs.get("xiaohongshu")!;
    const adapter = fastAdapter(config);
    await withRoute(
      "xiaohongshu",
      "",
      async (page) => {
        await expectConnectorError(adapter.checkLogin(page), "network", "无法打开平台页面");
      },
      { abort: true },
    );
    await withRoute("xiaohongshu", fixture("xiaohongshu", "login"), async (page) => {
      await adapter.openLogin(page);
      expect(page.url()).toBe(config.officialUrls.login);
      expect(await page.locator(config.selectors.loggedOut).isVisible()).toBe(true);
    });
  });
});
