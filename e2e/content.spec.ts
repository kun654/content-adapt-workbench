import fs from "node:fs";
import { expect, test } from "@playwright/test";
import {
  assertNoHorizontalOverflow,
  createProject,
  openVariantsStep,
  uniqueTitle,
} from "./helpers";

const PLATFORMS = [
  { id: "xiaohongshu", name: "小红书" },
  { id: "wechat", name: "公众号" },
  { id: "douyin", name: "抖音" },
  { id: "shipinhao", name: "视频号" },
] as const;

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("多选平台批量生成并逐个编辑，上传排序素材，复制字段与导出发布包刷新后仍在", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  const title = uniqueTitle("早起工作法");
  const masterBody = "第一，早睡。\n第二，少看手机。";
  await createProject(page, title, masterBody);
  const projectUrl = page.url();

  await openVariantsStep(page);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");

  for (const platform of PLATFORMS) {
    await page.getByRole("tab", { name: new RegExp(platform.name) }).click();
    await page.locator(`#editor-title-${platform.id}`).fill(`${platform.name}标题一`);
    if (platform.id === "xiaohongshu") {
      await page.locator("#editor-body-xiaohongshu").fill("小红书正文：先早睡。");
      await page.locator("#editor-tags-xiaohongshu").fill("早起 效率 自律");
      await page.locator("#editor-cover-xiaohongshu").fill("早起封面");
    } else {
      await page.locator(`#editor-body-${platform.id}`).fill(`${platform.name}正文内容`);
    }
    await page.getByRole("button", { name: "保存内容" }).click();
    await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();
  }

  // 素材入口在作品正文步骤。
  await page.getByTestId("project-step-nav").getByRole("link", { name: "作品正文" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\?step=master$/);
  const fileInput = page.getByLabel("上传图片或视频素材");
  await fileInput.setInputFiles({ name: "cover-a.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByText("已上传 cover-a.png")).toBeVisible();

  const assetList = page.getByRole("list", { name: "素材列表" });
  await expect(assetList.getByRole("listitem")).toHaveCount(1);

  await fileInput.setInputFiles({ name: "detail-b.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByText("已上传 detail-b.png")).toBeVisible();
  await expect(assetList.getByRole("listitem")).toHaveCount(2);
  await expect(assetList.getByRole("listitem").nth(0)).toContainText("cover-a.png");
  await expect(assetList.getByRole("listitem").nth(1)).toContainText("detail-b.png");

  await page.getByRole("button", { name: "上移 detail-b.png" }).click();
  await expect(assetList.getByRole("listitem").nth(0)).toContainText("detail-b.png");
  await expect(assetList.getByRole("listitem").nth(1)).toContainText("cover-a.png");
  await expect(page.getByRole("img", { name: "素材缩略图 detail-b.png" })).toBeVisible();

  await openVariantsStep(page);
  await page.getByRole("link", { name: "查看发布包" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/publish-pack$/);

  for (const platform of PLATFORMS) {
    await expect(page.getByRole("region", { name: `${platform.name} 发布包` })).toBeVisible();
  }

  const xhs = page.getByRole("region", { name: "小红书 发布包" });
  await expect(xhs.getByText("小红书正文：先早睡。")).toBeVisible();
  await expect(xhs.getByText("早起、效率、自律")).toBeVisible();
  await expect(xhs.getByText("早起封面")).toBeVisible();

  const xhsAssets = xhs.getByRole("list", { name: "小红书 图片素材清单" });
  await expect(xhsAssets.getByRole("listitem")).toHaveCount(2);
  await expect(xhsAssets.getByRole("listitem").nth(0)).toContainText("detail-b.png");
  await expect(xhsAssets.getByRole("listitem").nth(1)).toContainText("cover-a.png");
  await expect(xhs.getByRole("img", { name: "素材缩略图 detail-b.png" })).toBeVisible();
  await expect(xhs.getByRole("link", { name: "下载 detail-b.png" })).toHaveAttribute(
    "href",
    /\/file\?download=1$/,
  );

  await xhs.getByRole("button", { name: "复制正文" }).click();
  await expect(xhs.getByText("已复制").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("小红书正文：先早睡。");

  await xhs.getByRole("button", { name: "复制整版本" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("小红书标题一");

  const [markdownDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "导出 Markdown" }).click(),
  ]);
  expect(markdownDownload.suggestedFilename()).toMatch(/-v1\.md$/);
  const markdownPath = await markdownDownload.path();
  expect(markdownPath).not.toBeNull();
  const markdown = fs.readFileSync(markdownPath!, "utf8");
  for (const platform of PLATFORMS) {
    expect(markdown).toContain(`## ${platform.name}（${platform.id}）`);
  }
  expect(markdown).toContain("小红书标题一（选定）");
  expect(markdown).toContain("小红书正文：先早睡。");
  expect(markdown).toContain("早起、效率、自律");
  const xhsSection = markdown.split("## 小红书（xiaohongshu）")[1].split(/\n## /)[0];
  expect(xhsSection.indexOf("1. detail-b.png")).toBeGreaterThan(-1);
  expect(xhsSection.indexOf("1. detail-b.png")).toBeLessThan(xhsSection.indexOf("2. cover-a.png"));

  const [jsonDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "导出 JSON" }).click(),
  ]);
  expect(jsonDownload.suggestedFilename()).toMatch(/-v2\.json$/);
  const jsonPath = await jsonDownload.path();
  expect(jsonPath).not.toBeNull();
  const pack = JSON.parse(fs.readFileSync(jsonPath!, "utf8")) as {
    version: number;
    project: { title: string };
    platforms: Array<{
      platform: string;
      selectedTitle: string;
      selectedTitleIndex: number;
      tags: string[];
      assets: Array<{ filename: string }>;
    }>;
  };
  expect(pack.version).toBe(2);
  expect(pack.project.title).toBe(title);
  expect(pack.platforms).toHaveLength(4);
  const xhsPack = pack.platforms.find((item) => item.platform === "xiaohongshu");
  expect(xhsPack?.selectedTitle).toBe("小红书标题一");
  expect(xhsPack?.selectedTitleIndex).toBe(0);
  expect(xhsPack?.tags).toEqual(["早起", "效率", "自律"]);
  expect(xhsPack?.assets.map((asset) => asset.filename)).toEqual(["detail-b.png", "cover-a.png"]);

  await page.reload();
  await expect(page.getByRole("region", { name: "小红书 发布包" }).getByText("小红书正文：先早睡。")).toBeVisible();

  await page.getByRole("link", { name: "编辑各平台内容与素材" }).click();
  await expect(page).toHaveURL(/\/variants/);
  await page.getByRole("tab", { name: /小红书/ }).click();
  await expect(page.locator("#editor-title-xiaohongshu")).toHaveValue("小红书标题一");
  await expect(page.locator("#editor-body-xiaohongshu")).toHaveValue("小红书正文：先早睡。");
  await expect(page.locator("#editor-tags-xiaohongshu")).toHaveValue("早起 效率 自律");
  await expect(page.locator("#editor-cover-xiaohongshu")).toHaveValue("早起封面");

  await page.goto(projectUrl);
  const reloadedAssets = page.getByRole("list", { name: "素材列表" });
  await expect(reloadedAssets.getByRole("listitem").nth(0)).toContainText("detail-b.png");
  await expect(reloadedAssets.getByRole("listitem").nth(1)).toContainText("cover-a.png");

  await openVariantsStep(page);
  await page.getByRole("tab", { name: /公众号/ }).click();
  await expect(page.locator("#editor-title-wechat")).toHaveValue("公众号标题一");
});

test("各平台内容编辑保存、拒绝伪造图片，并在手机宽度下无横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const title = uniqueTitle("手机端各平台内容");
  await createProject(page, title, "手机端作品正文。");
  await openVariantsStep(page);
  await assertNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await page.getByRole("tab", { name: /小红书/ }).click();
  await page.locator("#editor-title-xiaohongshu").fill("手机标题");
  await page.locator("#editor-body-xiaohongshu").fill("手机正文");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByTestId("project-step-nav").getByRole("link", { name: "作品正文" }).click();
  await page.getByLabel("上传图片或视频素材").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.getByText("文件内容不是有效的图片格式")).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.goto(page.url().replace(/\?step=master$/, "/publish-pack"));
  await expect(page.getByRole("region", { name: "小红书 发布包" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
