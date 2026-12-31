import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

const PLATFORMS = [
  { id: "xiaohongshu", name: "小红书" },
  { id: "wechat", name: "公众号" },
  { id: "douyin", name: "抖音" },
  { id: "shipinhao", name: "视频号" },
] as const;

test.describe("数据页平台对比表", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("平台表行内展示 sparkline 与占比条，点击行展开粉丝画像，不使用翻转卡片", async ({
    page,
  }) => {
    await page.goto("/data");

    const table = page.getByTestId("platform-compare-table");
    await expect(table).toBeVisible();
    await expect(page.locator(".flip-card-inner")).toHaveCount(0);
    await expect(page.getByTestId("demo-platform-cards")).toHaveCount(0);

    for (const platform of PLATFORMS) {
      const row = page.getByTestId(`demo-platform-row-${platform.id}`);
      await expect(row).toBeVisible();
      await expect(row.getByRole("img", { name: `${platform.name} 播放趋势` })).toBeVisible();
      await expect(page.getByTestId(`demo-platform-share-${platform.id}`)).toHaveText(
        /^\d+\.\d%$/,
      );
      await expect(page.getByTestId(`demo-platform-views-${platform.id}`)).toHaveText(
        /[\d,]+/,
      );
      await expect(page.getByTestId(`demo-platform-profile-${platform.id}`)).toHaveCount(0);
    }

    const toggle = page.getByTestId("platform-compare-toggle-xiaohongshu");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const profile = page.getByTestId("platform-profile-xiaohongshu");
    await expect(profile).toBeVisible();
    await expect(profile).toContainText("年龄分布");
    await expect(profile).toContainText("城市分布");
    await expect(profile).toContainText("上海");
    await expect(profile).toContainText("25–34 岁");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("platform-profile-xiaohongshu")).toHaveCount(0);
  });

  test("键盘 Enter 可以展开与收起平台画像", async ({ page }) => {
    await page.goto("/data");
    const toggle = page.getByTestId("platform-compare-toggle-wechat");
    await toggle.scrollIntoViewIfNeeded();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("platform-profile-wechat")).toContainText("年龄分布");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("platform-profile-wechat")).toHaveCount(0);
  });
});

test.describe("数据页平台表手机布局", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("390px 下页面无横向溢出，表格在容器内滚动", async ({ page }) => {
    await page.goto("/data");
    await assertNoHorizontalOverflow(page);
    const table = page.getByTestId("platform-compare-table");
    await table.scrollIntoViewIfNeeded();
    await expect(page.getByTestId("demo-platform-row-xiaohongshu")).toHaveCount(1);
    await assertNoHorizontalOverflow(page);
  });
});
