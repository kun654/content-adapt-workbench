import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

const PLATFORM_IDS = ["xiaohongshu", "wechat", "douyin", "shipinhao"] as const;

test.describe("数据大屏平台 3D 翻转卡片", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("按平台拆成四张卡片，鼠标点击翻到粉丝画像并可翻回", async ({ page }) => {
    await page.goto("/data");

    const cards = page.getByTestId("demo-platform-cards");
    await expect(cards).toBeVisible();
    for (const platformId of PLATFORM_IDS) {
      await expect(page.getByTestId(`demo-platform-card-${platformId}`)).toHaveCount(1);
      await expect(page.getByTestId(`demo-platform-profile-${platformId}`)).toHaveCount(1);
    }

    const card = page.getByTestId("demo-platform-card-xiaohongshu");
    const front = card.locator(".flip-card-face").first();
    const back = page.getByTestId("demo-platform-profile-xiaohongshu");
    await card.scrollIntoViewIfNeeded();

    await expect(card).toHaveAttribute("data-flipped", "false");
    await expect(card).toHaveAttribute("aria-pressed", "false");
    await expect(front).toHaveAttribute("aria-hidden", "false");
    await expect(back).toHaveAttribute("aria-hidden", "true");

    const styles = await card.evaluate((element) => {
      const inner = element.querySelector<HTMLElement>(".flip-card-inner");
      const faces = Array.from(element.querySelectorAll<HTMLElement>(".flip-card-face"));
      return {
        perspective: getComputedStyle(element).perspective,
        transformStyle: inner ? getComputedStyle(inner).transformStyle : "",
        transitionDuration: inner ? getComputedStyle(inner).transitionDuration : "",
        backfaceVisibility: faces.map((face) => getComputedStyle(face).backfaceVisibility),
      };
    });
    expect(styles.perspective).toBe("1200px");
    expect(styles.transformStyle).toBe("preserve-3d");
    expect(styles.transitionDuration).toContain("0.56s");
    expect(styles.backfaceVisibility).toEqual(["hidden", "hidden"]);

    const followers = page.getByTestId("demo-platform-followers-xiaohongshu");
    await expect(followers).toHaveText("48,620");
    const views = page.getByTestId("demo-platform-views-xiaohongshu");
    const viewsTarget = await views.locator("..").getAttribute("data-target");
    expect(viewsTarget).toMatch(/万$/);
    await expect(views).toHaveText(viewsTarget ?? "");
    await expect(page.getByTestId("demo-platform-share-xiaohongshu")).toHaveText("37.8%");
    await expect(page.getByTestId("demo-platform-growth-xiaohongshu")).toHaveText("+1,280");

    await card.click();
    await expect(card).toHaveAttribute("data-flipped", "true");
    await expect(card).toHaveAttribute("aria-pressed", "true");
    await expect(front).toHaveAttribute("aria-hidden", "true");
    await expect(back).toHaveAttribute("aria-hidden", "false");
    await expect(back).toContainText("小红书 · 粉丝画像");
    await expect(back).toContainText("年龄分布");
    await expect(back).toContainText("城市 Top 4");
    await expect(back).toContainText("上海");
    await expect
      .poll(() =>
        card
          .locator(".flip-card-inner")
          .evaluate((element) => getComputedStyle(element).transform),
      )
      .toContain("matrix3d(");

    await card.click();
    await expect(card).toHaveAttribute("data-flipped", "false");
    await expect(card).toHaveAttribute("aria-pressed", "false");
    await expect(front).toHaveAttribute("aria-hidden", "false");
    await expect(back).toHaveAttribute("aria-hidden", "true");
    await expect
      .poll(() =>
        card
          .locator(".flip-card-inner")
          .evaluate((element) => getComputedStyle(element).transform),
      )
      .toBe("none");
  });

  test("键盘 Enter 与 Space 可以翻转和翻回", async ({ page }) => {
    await page.goto("/data");

    const card = page.getByTestId("demo-platform-card-wechat");
    const back = page.getByTestId("demo-platform-profile-wechat");
    await card.scrollIntoViewIfNeeded();
    await card.focus();

    await page.keyboard.press("Enter");
    await expect(card).toHaveAttribute("data-flipped", "true");
    await expect(back).toHaveAttribute("aria-hidden", "false");
    await expect(back).toContainText("公众号 · 粉丝画像");

    await page.keyboard.press("Space");
    await expect(card).toHaveAttribute("data-flipped", "false");
    await expect(back).toHaveAttribute("aria-hidden", "true");
  });
});

test.describe("数据大屏平台卡片手机布局", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("390px 下单列排列且无横向溢出", async ({ page }) => {
    await page.goto("/data");
    await assertNoHorizontalOverflow(page);

    const boxes = [];
    for (const platformId of PLATFORM_IDS) {
      const box = await page.getByTestId(`demo-platform-card-${platformId}`).boundingBox();
      expect(box).not.toBeNull();
      boxes.push(box!);
    }
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    expect(Math.abs(boxes[0].x - boxes[1].x)).toBeLessThan(1);
    expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
    await assertNoHorizontalOverflow(page);
  });
});

test.describe("数据大屏平台卡片减少动态效果", () => {
  test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });

  test("翻转过渡缩短为瞬时切换，仍可查看画像", async ({ page }) => {
    await page.goto("/data");

    const card = page.getByTestId("demo-platform-card-douyin");
    const inner = card.locator(".flip-card-inner");
    await card.scrollIntoViewIfNeeded();
    const duration = await inner.evaluate((element) => {
      const value = getComputedStyle(element).transitionDuration;
      return Number.parseFloat(value);
    });
    expect(duration).toBeLessThanOrEqual(0.0011);

    await card.click();
    await expect(card).toHaveAttribute("data-flipped", "true");
    await expect(page.getByTestId("demo-platform-profile-douyin")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
    await expect
      .poll(() => inner.evaluate((element) => getComputedStyle(element).transform))
      .toContain("matrix3d(");
  });
});
