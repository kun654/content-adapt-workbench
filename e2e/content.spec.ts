import fs from "node:fs";
import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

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

test("手动维护 4 平台版本、上传并排序素材、复制字段与导出发布包，刷新后仍在", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  const title = uniqueTitle("早起工作法");
  const masterBody = "第一，早睡。\n第二，少看手机。";
  await createProject(page, title, masterBody);

  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/variants$/);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();

  const platformNav = page.getByRole("navigation", { name: "平台" });
  for (const platform of PLATFORMS) {
    await platformNav.getByRole("link", { name: platform.name }).click();
    await expect(page).toHaveURL(new RegExp(`/variants\\?platform=${platform.id}$`));
    await expect(page.getByRole("heading", { name: `${platform.name}版本` })).toBeVisible();

    await page.getByRole("button", { name: "从主稿初始化" }).click();
    await expect(page.getByLabel("标题候选 1")).toHaveValue(title);
    await expect(page.getByLabel("正文/口播稿")).toHaveValue(masterBody);

    await page.getByLabel("标题候选 1").fill(`${platform.name}标题一`);
    await page.getByLabel("标题候选 2").fill(`${platform.name}标题二`);
    await page.getByLabel("标题候选 3").fill(`${platform.name}标题三`);
    if (platform.id === "xiaohongshu") {
      await page.getByRole("radio", { name: "选定标题 2" }).check();
      await page.getByLabel("正文/口播稿").fill("小红书正文：先早睡。");
      await page.getByLabel("标签").fill("早起, 效率\n自律");
      await page.getByLabel("简介").fill("小红书简介");
      await page.getByLabel("封面文案").fill("早起封面");
    } else {
      await page.getByRole("radio", { name: "选定标题 3" }).check();
    }
    await page.getByRole("button", { name: "保存平台版本" }).click();
    await expect(page.getByText("平台版本已保存。")).toBeVisible();
  }

  // 在最后一个平台的页面继续上传素材，素材为项目共用。
  const fileInput = page.getByLabel("上传图片素材");
  await fileInput.setInputFiles({ name: "cover-a.png", mimeType: "image/png", buffer: PNG_1X1 });
  await page.getByRole("button", { name: "上传素材" }).click();
  await expect(page.getByText("已上传 cover-a.png")).toBeVisible();

  const assetList = page.getByRole("list", { name: "图片素材列表" });
  await expect(assetList.getByRole("listitem")).toHaveCount(1);

  await fileInput.setInputFiles({ name: "detail-b.png", mimeType: "image/png", buffer: PNG_1X1 });
  await page.getByRole("button", { name: "上传素材" }).click();
  await expect(page.getByText("已上传 detail-b.png")).toBeVisible();
  await expect(assetList.getByRole("listitem")).toHaveCount(2);
  await expect(assetList.getByRole("listitem").nth(0)).toContainText("cover-a.png");
  await expect(assetList.getByRole("img", { name: "素材缩略图 cover-a.png" })).toBeVisible();

  await page.getByRole("button", { name: "上移 detail-b.png" }).click();
  await expect(assetList.getByRole("listitem").nth(0)).toContainText("detail-b.png");
  await expect(assetList.getByRole("listitem").nth(1)).toContainText("cover-a.png");
  await expect(assetList.getByRole("img", { name: "素材缩略图 detail-b.png" })).toBeVisible();

  await page.getByRole("link", { name: "查看发布包" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/publish-pack$/);

  for (const platform of PLATFORMS) {
    await expect(page.getByRole("region", { name: `${platform.name} 发布包` })).toBeVisible();
  }

  const xhs = page.getByRole("region", { name: "小红书 发布包" });
  await expect(xhs.getByText("小红书正文：先早睡。")).toBeVisible();
  await expect(xhs.getByText("早起、效率、自律")).toBeVisible();
  await expect(xhs.getByText("小红书简介")).toBeVisible();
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
    .toContain("小红书标题二");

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
  expect(markdown).toContain("小红书标题二（选定）");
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
  expect(xhsPack?.selectedTitle).toBe("小红书标题二");
  expect(xhsPack?.selectedTitleIndex).toBe(1);
  expect(xhsPack?.tags).toEqual(["早起", "效率", "自律"]);
  expect(xhsPack?.assets.map((asset) => asset.filename)).toEqual(["detail-b.png", "cover-a.png"]);

  await page.reload();
  await expect(page.getByRole("region", { name: "小红书 发布包" }).getByText("小红书正文：先早睡。")).toBeVisible();

  await page.getByRole("link", { name: "编辑平台版本与素材" }).click();
  await expect(page).toHaveURL(/\/variants$/);
  await expect(page.getByRole("heading", { name: "小红书版本" })).toBeVisible();
  await expect(page.getByLabel("标题候选 2")).toHaveValue("小红书标题二");
  await expect(page.getByRole("radio", { name: "选定标题 2" })).toBeChecked();
  await expect(page.getByLabel("正文/口播稿")).toHaveValue("小红书正文：先早睡。");
  await expect(page.getByLabel("标签")).toHaveValue("早起\n效率\n自律");
  await expect(page.getByLabel("简介")).toHaveValue("小红书简介");
  await expect(page.getByLabel("封面文案")).toHaveValue("早起封面");
  const reloadedAssets = page.getByRole("list", { name: "图片素材列表" });
  await expect(reloadedAssets.getByRole("listitem").nth(0)).toContainText("detail-b.png");
  await expect(reloadedAssets.getByRole("listitem").nth(1)).toContainText("cover-a.png");

  await platformNav.getByRole("link", { name: "公众号" }).click();
  await expect(page.getByRole("heading", { name: "公众号版本" })).toBeVisible();
  await expect(page.getByLabel("标题候选 3")).toHaveValue("公众号标题三");
  await expect(page.getByRole("radio", { name: "选定标题 3" })).toBeChecked();
});

test("平台版本表单校验、拒绝伪造图片，并在手机宽度下无横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const title = uniqueTitle("手机端平台版本");
  await createProject(page, title, "手机端母稿正文。");
  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page.getByRole("heading", { name: "小红书版本" })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "新建空白版本" }).click();
  await expect(page.getByLabel("标题候选 1")).toHaveValue("");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("请填写标题候选").first()).toBeVisible();
  await expect(page.getByText("请填写标题候选")).toHaveCount(3);

  await page.getByLabel("标题候选 1").fill("一");
  await page.getByLabel("标题候选 2").fill("二");
  await page.getByLabel("标题候选 3").fill("三");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  await page.getByLabel("上传图片素材").setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await page.getByRole("button", { name: "上传素材" }).click();
  await expect(page.getByText("文件内容不是有效的图片格式")).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "查看发布包" }).click();
  await expect(page.getByRole("region", { name: "小红书 发布包" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
