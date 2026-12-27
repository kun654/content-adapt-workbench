import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPlatformAdapter } from "./adapter.ts";
import { loadAdapterConfig } from "./config.ts";
import { resolvePrefillAssetPath } from "./prefill.ts";
import {
  CONNECTOR_PLATFORM_IDS,
  type AdapterConfig,
  type ConnectorPlatformId,
  type PrefillRequest,
} from "./types.ts";

const adaptersRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configs = new Map<ConnectorPlatformId, AdapterConfig>(
  CONNECTOR_PLATFORM_IDS.map((platform) => [platform, loadAdapterConfig(platform)]),
);
const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

function fixture(platform: ConnectorPlatformId, name: string): string {
  return fs.readFileSync(
    path.join(adaptersRoot, platform, "fixtures", `${name}.html`),
    "utf8",
  );
}

function fastAdapter(config: AdapterConfig, options?: { uploadTimeoutMs?: number }) {
  const copy: AdapterConfig = structuredClone(config);
  copy.wait = { pageTimeoutMs: 3000, selectorTimeoutMs: 400 };
  if (copy.publish.upload) {
    copy.publish.upload.waitTimeoutMs = options?.uploadTimeoutMs ?? 1500;
  }
  return createPlatformAdapter(copy);
}

function makeRequest(platform: ConnectorPlatformId, overrides?: Partial<PrefillRequest>): PrefillRequest {
  return {
    platform,
    projectId: PROJECT_ID,
    fields: {
      title: "测试标题",
      body: "测试正文内容",
      tags: ["标签一", "标签二"],
      intro: "测试简介",
      coverText: "测试封面",
    },
    assets: [
      { filename: "a.png", mimeType: "image/png", storagePath: `${PROJECT_ID}/a.png` },
      { filename: "b.png", mimeType: "image/png", storagePath: `${PROJECT_ID}/b.png` },
    ],
    ...overrides,
  };
}

describe("发布页预填适配器夹具测试（不访问真实平台）", { timeout: 60_000 }, () => {
  let browser: Browser | undefined;
  let uploadsRoot: string;

  beforeAll(async () => {
    try {
      browser = await chromium.launch({ headless: true });
    } catch {
      browser = await chromium.launch({ channel: "msedge", headless: true });
    }
  });

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(() => {
    uploadsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "connector-prefill-"));
    fs.mkdirSync(path.join(uploadsRoot, PROJECT_ID), { recursive: true });
    fs.writeFileSync(path.join(uploadsRoot, PROJECT_ID, "a.png"), PNG_BYTES);
    fs.writeFileSync(path.join(uploadsRoot, PROJECT_ID, "b.png"), PNG_BYTES);
  });

  afterEach(() => {
    fs.rmSync(uploadsRoot, { recursive: true, force: true });
  });

  async function withPublishPage(
    config: AdapterConfig,
    html: string,
    run: (page: Page, requests: string[]) => Promise<void>,
  ) {
    const context = await browser!.newContext();
    const page = await context.newPage();
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") {
        requests.push(`${request.method()} ${request.url()}`);
      }
    });
    const origin = new URL(config.publish.url).origin;
    await page.route(`${origin}/**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: html,
      });
    });
    try {
      await run(page, requests);
    } finally {
      await context.close();
    }
  }

  for (const platform of CONNECTOR_PLATFORM_IDS) {
    it(`${platform}：逐字段预填、只填白名单字段、上传等待、绝不提交且重复预填不重复写入`, async () => {
      const config = configs.get(platform)!;
      const adapter = fastAdapter(config);
      const request = makeRequest(platform);
      await withPublishPage(config, fixture(platform, "publish"), async (page, requests) => {
        const result = await adapter.prefillPublishPage(page, request, { uploadsRoot });
        expect(result).toMatchObject({
          ok: true,
          platform,
          adapterVersion: config.adapterVersion,
          verifiedAt: config.verifiedAt,
          fallbackToAssistA: false,
        });
        expect(result.adapterVersion).toBe("1.1.0");
        expect(result.verifiedAt).toBeNull();
        expect(result.manualFields).toEqual(config.publish.manualFields);
        const byKey = new Map(result.fields.map((field) => [field.key, field]));
        expect(byKey.get("title")?.status).toBe("filled");
        expect(byKey.get("body")?.status).toBe("filled");
        expect(byKey.get("tags")?.status).toBe("filled");
        expect(byKey.get("intro")?.status).toBe("filled");
        expect(byKey.get("coverText")?.status).toBe(
          config.publish.fields.coverText ? "filled" : "skipped",
        );
        if (!config.publish.fields.coverText) {
          expect(byKey.get("coverText")?.reason).toContain("平台不支持自动预填");
        }
        expect(byKey.get("assets")?.status).toBe("filled");

        expect(await page.locator(".title-input").inputValue()).toBe("测试标题");
        expect(await page.locator(".body-editor").innerText()).toBe("测试正文内容");
        expect(await page.locator(".tags-input").inputValue()).toBe("标签一 标签二");
        expect(await page.locator(".intro-input").inputValue()).toBe("测试简介");
        expect(await page.locator(".cover-input").inputValue()).toBe(
          config.publish.fields.coverText ? "测试封面" : "",
        );
        expect(await page.locator(".upload-complete").isVisible()).toBe(true);

        const counters = await page.evaluate(() => {
          const w = window as unknown as Record<string, number>;
          return {
            clicks: w.__clicks ?? 0,
            submits: w.__submits ?? 0,
            formSubmits: w.__formSubmits ?? 0,
            enterKeys: w.__enterKeys ?? 0,
            uploads: w.__uploads ?? 0,
          };
        });
        expect(counters).toEqual({ clicks: 0, submits: 0, formSubmits: 0, enterKeys: 0, uploads: 1 });
        expect(requests).toEqual([]);
        expect(page.url()).toBe(config.publish.url);

        // 重复点击：同一页面内容一致时跳过，不重复追加文本、不重复上传素材。
        const repeat = await adapter.prefillPublishPage(page, request, { uploadsRoot });
        expect(repeat.ok).toBe(true);
        expect(repeat.fields.every((field) => field.status === "skipped")).toBe(true);
        const assetsField = repeat.fields.find((field) => field.key === "assets");
        expect(assetsField?.reason).toContain("未重复上传");
        expect(await page.locator(".title-input").inputValue()).toBe("测试标题");
        expect(await page.locator(".body-editor").innerText()).toBe("测试正文内容");
        expect(await page.locator(".tags-input").inputValue()).toBe("标签一 标签二");
        const countersAfterRepeat = await page.evaluate(() => {
          const w = window as unknown as Record<string, number>;
          return {
            clicks: w.__clicks ?? 0,
            submits: w.__submits ?? 0,
            formSubmits: w.__formSubmits ?? 0,
            enterKeys: w.__enterKeys ?? 0,
            uploads: w.__uploads ?? 0,
          };
        });
        expect(countersAfterRepeat).toEqual({
          clicks: 0,
          submits: 0,
          formSubmits: 0,
          enterKeys: 0,
          uploads: 1,
        });
        expect(requests).toEqual([]);
      });
    });
  }

  it("页面已有陌生内容时在写入前停止，不覆盖、不追加、不上传", async () => {
    const config = configs.get("xiaohongshu")!;
    const adapter = fastAdapter(config);
    const strangerHtml = fixture("xiaohongshu", "publish").replace(
      'class="title-input" name="title" type="text"',
      'class="title-input" name="title" type="text" value="别人的草稿"',
    );
    await withPublishPage(config, strangerHtml, async (page) => {
      const result = await adapter.prefillPublishPage(page, makeRequest("xiaohongshu"), {
        uploadsRoot,
      });
      expect(result.ok).toBe(false);
      expect(result.fallbackToAssistA).toBe(true);
      expect(result.errorMessage).toContain("非本次预填内容");
      expect(await page.locator(".title-input").inputValue()).toBe("别人的草稿");
      expect(await page.locator(".body-editor").innerText()).toBe("");
      expect(await page.locator(".tags-input").inputValue()).toBe("");
      const uploads = await page.evaluate(
        () => (window as unknown as Record<string, number>).__uploads ?? 0,
      );
      expect(uploads).toBe(0);
    });
  });

  it("选择器缺失与页面结构标记不匹配时明确报错并回退 A，不猜测字段位置", async () => {
    const config = configs.get("xiaohongshu")!;
    const missingSelector: AdapterConfig = structuredClone(config);
    missingSelector.publish.fields.title = {
      selector: ".publish-form .renamed-title",
      input: "input",
    };
    await withPublishPage(config, fixture("xiaohongshu", "publish"), async (page) => {
      const result = await fastAdapter(missingSelector).prefillPublishPage(
        page,
        makeRequest("xiaohongshu"),
        { uploadsRoot },
      );
      expect(result.ok).toBe(false);
      expect(result.errorKind).toBe("selector_missing");
      expect(result.message).toContain("标题");
      expect(result.fallbackToAssistA).toBe(true);
      expect(await page.locator(".body-editor").innerText()).toBe("");

      const brokenStructure: AdapterConfig = structuredClone(config);
      brokenStructure.publish.structureMarkers.anchorSelectors = [".missing-anchor"];
      const mismatch = await fastAdapter(brokenStructure).prefillPublishPage(
        page,
        makeRequest("xiaohongshu"),
        { uploadsRoot },
      );
      expect(mismatch.ok).toBe(false);
      expect(mismatch.errorKind).toBe("selector_missing");
      expect(mismatch.errorMessage).toContain("结构校验失败");
    });
  });

  it("发布页选择器来自 adapter.config.json：改配置即可切换夹具目标", async () => {
    const config = configs.get("xiaohongshu")!;
    const renamedHtml = fixture("xiaohongshu", "publish").replaceAll(
      'class="title-input"',
      'class="title-input-alt"',
    );
    const override: AdapterConfig = structuredClone(config);
    override.publish.fields.title = {
      selector: ".publish-form .title-input-alt",
      input: "input",
    };
    await withPublishPage(config, renamedHtml, async (page) => {
      const configured = await fastAdapter(override).prefillPublishPage(
        page,
        makeRequest("xiaohongshu"),
        { uploadsRoot },
      );
      expect(configured.ok).toBe(true);
      expect(await page.locator(".title-input-alt").inputValue()).toBe("测试标题");

      const originalPage = await page.context().newPage();
      await originalPage.route(`${new URL(config.publish.url).origin}/**`, async (route) => {
        await route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: renamedHtml });
      });
      const original = await fastAdapter(config).prefillPublishPage(
        originalPage,
        makeRequest("xiaohongshu"),
        { uploadsRoot },
      );
      expect(original.ok).toBe(false);
      expect(original.errorKind).toBe("selector_missing");
      await originalPage.close();
    });
  });

  it("上传超时返回中文错误、保留已填字段且不设置依赖上传的封面字段", async () => {
    const config = configs.get("xiaohongshu")!;
    const slowHtml = fixture("xiaohongshu", "publish").replace(
      'class="media-upload"',
      'class="media-upload" data-slow="1"',
    );
    await withPublishPage(config, slowHtml, async (page) => {
      const result = await fastAdapter(config, { uploadTimeoutMs: 150 }).prefillPublishPage(
        page,
        makeRequest("xiaohongshu"),
        { uploadsRoot },
      );
      expect(result.ok).toBe(false);
      expect(result.fallbackToAssistA).toBe(true);
      const byKey = new Map(result.fields.map((field) => [field.key, field]));
      expect(byKey.get("title")?.status).toBe("filled");
      expect(byKey.get("body")?.status).toBe("filled");
      expect(byKey.get("assets")?.status).toBe("failed");
      expect(byKey.get("assets")?.reason).toContain("超时");
      expect(byKey.has("coverText")).toBe(false);
      expect(await page.locator(".cover-input").inputValue()).toBe("");
      expect(result.message).toContain("回退发布辅助 A");
    });
  });

  it("素材路径限定在 data/uploads/ 内，拒绝路径穿越、绝对路径与不存在的文件", async () => {
    const config = configs.get("xiaohongshu")!;
    expect(resolvePrefillAssetPath(`${PROJECT_ID}/a.png`, uploadsRoot).ok).toBe(true);
    expect(resolvePrefillAssetPath("../escape.png", uploadsRoot)).toMatchObject({ ok: false });
    expect(resolvePrefillAssetPath("/etc/passwd", uploadsRoot)).toMatchObject({ ok: false });
    expect(resolvePrefillAssetPath(`${PROJECT_ID}/missing.png`, uploadsRoot)).toMatchObject({
      ok: false,
    });

    await withPublishPage(config, fixture("xiaohongshu", "publish"), async (page) => {
      for (const storagePath of ["../escape.png", `${PROJECT_ID}/missing.png`, "/abs/a.png"]) {
        const result = await fastAdapter(config).prefillPublishPage(
          page,
          makeRequest("xiaohongshu", {
            assets: [{ filename: "x.png", mimeType: "image/png", storagePath }],
          }),
          { uploadsRoot },
        );
        expect(result.ok).toBe(false);
        expect(result.errorMessage).toContain("素材校验失败");
      }
      expect(page.url()).toBe("about:blank");
    });
  });

  it("适配器二次校验字段长度与标签数量，超限时不打开页面", async () => {
    const config = configs.get("xiaohongshu")!;
    await withPublishPage(config, fixture("xiaohongshu", "publish"), async (page) => {
      const result = await fastAdapter(config).prefillPublishPage(
        page,
        makeRequest("xiaohongshu", {
          fields: {
            title: "标".repeat(21),
            body: "正文",
            tags: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"],
            intro: "",
            coverText: "",
          },
        }),
        { uploadsRoot },
      );
      expect(result.ok).toBe(false);
      expect(result.errorMessage).toContain("标题超过适配器配置上限");
      expect(result.errorMessage).toContain("标签数量超过适配器配置上限");
      expect(page.url()).toBe("about:blank");
    });
  });
});
