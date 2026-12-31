import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

const PLATFORMS = [
  { id: "xiaohongshu", name: "小红书" },
  { id: "wechat", name: "公众号" },
  { id: "douyin", name: "抖音" },
  { id: "shipinhao", name: "视频号" },
] as const;

test.describe("数据页平台表现与粉丝画像翻牌卡", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("四张平台翻牌卡展示粉丝、播放与占比，点击翻转查看年龄与城市画像", async ({
    page,
  }) => {
    await page.goto("/data");

    await expect(page.getByTestId("demo-platform-cards")).toBeVisible();
    for (const platform of PLATFORMS) {
      const card = page.getByTestId(`demo-platform-card-${platform.id}`);
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute("data-flipped", "false");
      await expect(page.getByTestId(`demo-platform-followers-${platform.id}`)).not.toHaveText("");
      await expect(page.getByTestId(`demo-platform-share-${platform.id}`)).toHaveText(
        /^\d+\.\d%$/,
      );
      await expect(page.getByTestId(`demo-platform-views-${platform.id}`)).not.toHaveText("");
      await expect(page.getByTestId(`demo-platform-profile-${platform.id}`)).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    }

    const xhs = page.getByTestId("demo-platform-card-xiaohongshu");
    await xhs.click();
    await expect(xhs).toHaveAttribute("data-flipped", "true");
    const profile = page.getByTestId("demo-platform-profile-xiaohongshu");
    await expect(profile).toHaveAttribute("aria-hidden", "false");
    await expect(profile).toContainText("年龄分布");
    await expect(profile).toContainText("25–34 岁");
    await expect(profile).toContainText("城市 Top 4");
    await expect(profile).toContainText("上海");

    await xhs.click();
    await expect(xhs).toHaveAttribute("data-flipped", "false");
    await expect(profile).toHaveAttribute("aria-hidden", "true");
  });

  test("键盘 Enter 可以翻转与翻回平台画像", async ({ page }) => {
    await page.goto("/data");
    const card = page.getByTestId("demo-platform-card-wechat");
    await card.scrollIntoViewIfNeeded();
    await card.focus();
    await page.keyboard.press("Enter");
    await expect(card).toHaveAttribute("data-flipped", "true");
    await expect(page.getByTestId("demo-platform-profile-wechat")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
    await page.keyboard.press("Enter");
    await expect(card).toHaveAttribute("data-flipped", "false");
  });
});

test.describe("数据页平台卡片手机布局", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("390px 下页面无横向溢出，平台卡片正常展示", async ({ page }) => {
    await page.goto("/data");
    await assertNoHorizontalOverflow(page);
    await expect(page.getByTestId("demo-platform-card-xiaohongshu")).toBeVisible();
    await expect(page.getByTestId("demo-platform-card-xiaohongshu")).toContainText("小红书");
    await assertNoHorizontalOverflow(page);
  });
});
