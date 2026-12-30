import { expect, test, type Page } from "@playwright/test";

function counterFor(page: Page, testId: string) {
  return page.getByTestId(testId).locator("..");
}

test.describe("数据大屏数字滚动与卡片动效", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("首屏数字从 0 滚动到目标值，滚动进入视口才触发，卡片 hover 抬起 8px 并加深阴影", async ({
    page,
  }) => {
    await page.goto("/data", { waitUntil: "domcontentloaded" });

    const kpi = page.getByTestId("demo-kpi-fans");
    const kpiCounter = counterFor(page, "demo-kpi-fans");
    await expect(kpiCounter).toHaveAttribute("data-count-up-state", "running");
    await expect(kpi).not.toHaveText("128,460");
    const startedAt = Date.now();
    await page.waitForTimeout(400);
    await expect(kpiCounter).toHaveAttribute("data-count-up-state", "running");
    await expect(kpiCounter).toHaveAttribute("data-count-up-state", "done", {
      timeout: 5_000,
    });
    const elapsed = Date.now() - startedAt;
    expect(elapsed).toBeGreaterThan(1_000);
    expect(elapsed).toBeLessThan(3_500);
    await expect(kpi).toHaveText("128,460");

    // 首屏以下的数字在滚动到视口前保持目标值，不提前播放动画
    const topViews = page.getByTestId("demo-top-content-views");
    const topCounter = counterFor(page, "demo-top-content-views");
    await expect(topCounter).toHaveAttribute("data-count-up-state", "idle");
    await expect(topViews).toHaveText("42.8 万");
    await page.waitForTimeout(300);
    await expect(topCounter).toHaveAttribute("data-count-up-state", "idle");

    await topViews.scrollIntoViewIfNeeded();
    await expect(topCounter).toHaveAttribute("data-count-up-state", "running");
    await expect(topViews).not.toHaveText("42.8 万");
    await expect(topCounter).toHaveAttribute("data-count-up-state", "done", {
      timeout: 5_000,
    });
    await expect(topViews).toHaveText("42.8 万");

    const card = page.getByTestId("demo-kpi-card-fans");
    await card.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect
      .poll(() => card.evaluate((element) => getComputedStyle(element).transform))
      .toBe("none");
    const before = await card.evaluate((element) => {
      const style = getComputedStyle(element);
      return { shadow: style.boxShadow, transitionProperty: style.transitionProperty };
    });
    expect(before.transitionProperty).toContain("transform");

    await card.hover();
    await expect
      .poll(() => card.evaluate((element) => getComputedStyle(element).transform))
      .toBe("matrix(1, 0, 0, 1, 0, -8)");
    const afterShadow = await card.evaluate((element) => getComputedStyle(element).boxShadow);
    expect(afterShadow).not.toBe(before.shadow);
    expect(afterShadow).toContain("40px");
  });
});

test.describe("数据大屏减少动态效果", () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });

  test("数字直接显示目标值，卡片 hover 不位移", async ({ page }) => {
    await page.goto("/data");

    const kpi = page.getByTestId("demo-kpi-fans");
    await expect(counterFor(page, "demo-kpi-fans")).toHaveAttribute(
      "data-count-up-state",
      "done",
    );
    await expect(kpi).toHaveText("128,460");

    const topViews = page.getByTestId("demo-top-content-views");
    await expect(counterFor(page, "demo-top-content-views")).toHaveAttribute(
      "data-count-up-state",
      "done",
    );
    await expect(topViews).toHaveText("42.8 万");

    const card = page.getByTestId("demo-kpi-card-fans");
    await card.hover();
    await expect
      .poll(() =>
        card.evaluate((element) => {
          const transform = getComputedStyle(element).transform;
          return transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)";
        }),
      )
      .toBe(true);
  });
});
