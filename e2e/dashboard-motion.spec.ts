import { expect, test, type Page } from "@playwright/test";

function counterFor(page: Page, testId: string) {
  return page.getByTestId(testId).locator("..");
}

test.describe("数据页数字滚动动效", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("KPI 数字从 0 滚动到目标值，变化值带正负号", async ({ page }) => {
    await page.goto("/data", { waitUntil: "domcontentloaded" });

    const kpi = page.getByTestId("demo-kpi-fans");
    const kpiCounter = counterFor(page, "demo-kpi-fans");
    await expect(kpiCounter).toHaveAttribute("data-count-up-state", "running");
    const target = (await kpiCounter.getAttribute("data-target")) ?? "";
    expect(target).toBe("128,460");
    await expect(kpi).not.toHaveText(target);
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

    const views = page.getByTestId("demo-kpi-views");
    const viewsCounter = counterFor(page, "demo-kpi-views");
    const viewsTarget = await viewsCounter.getAttribute("data-target");
    expect(viewsTarget).toMatch(/万$/);
    await expect(viewsCounter).toHaveAttribute("data-count-up-state", "done", {
      timeout: 5_000,
    });
    await expect(views).toHaveText(viewsTarget ?? "");

    await expect(page.getByTestId("kpi-delta-fans-today")).toHaveText(/^[+-]?[\d,]+$/);
    await expect(page.getByTestId("kpi-delta-views-week")).toHaveText(/^[+-]?\d+\.\d%$/);
    await expect(page.getByTestId("kpi-delta-engagement-month")).toHaveText(
      /^(0|[+-]\d+\.\dpp)$/,
    );
  });
});

test.describe("数据页减少动态效果", () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });

  test("数字直接显示目标值", async ({ page }) => {
    await page.goto("/data");

    const kpi = page.getByTestId("demo-kpi-fans");
    await expect(counterFor(page, "demo-kpi-fans")).toHaveAttribute(
      "data-count-up-state",
      "done",
    );
    await expect(kpi).toHaveText("128,460");

    const views = page.getByTestId("demo-kpi-views");
    await expect(counterFor(page, "demo-kpi-views")).toHaveAttribute(
      "data-count-up-state",
      "done",
    );
    await expect(views).toHaveText(/(万)$/);
  });
});
