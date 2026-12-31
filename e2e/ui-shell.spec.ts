import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

test("主导航、助手入口、设置左右布局与演示数据页面互通", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据", level: 1 })).toBeVisible();
  await expect(page.getByTestId("demo-mode-notice")).toContainText("当前为演示数据");
  await expect(page.getByTestId("demo-overview")).toBeVisible();
  await expect(page.getByTestId("demo-kpi-card-fans")).toBeVisible();

  const mainNav = page.getByTestId("desktop-main-nav");
  await expect(mainNav.getByRole("link")).toHaveCount(4);
  for (const name of ["内容", "日历", "数据", "热点"]) {
    await expect(mainNav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("sidebar-settings-link")).toBeVisible();
  await expect(page.getByText("新建内容", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "打开助手" })).toBeVisible();
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/model$/);
  await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI 助手", level: 2 })).toBeVisible();
  await page.goto("/data");
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByTestId("assistant-sidebar")).toBeVisible();
  await expect(page.getByTestId("assistant-sidebar").getByRole("heading", { name: "AI 助手" })).toBeVisible();
  await page.getByRole("button", { name: "收起助手" }).click();
  await expect(page.getByTestId("assistant-sidebar")).toHaveCount(0);

  await mainNav.getByRole("link", { name: "内容", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("heading", { name: "内容", level: 1 })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "内容筛选" })).toBeVisible();

  await mainNav.getByRole("link", { name: "日历", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole("heading", { name: "日历", level: 1 })).toBeVisible();

  await mainNav.getByRole("link", { name: "热点", exact: true }).click();
  await expect(page).toHaveURL(/\/hot$/);
  await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);
  await page.getByRole("button", { name: "小红书", exact: true }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(11);
  await expect(page.getByRole("status").filter({ hasText: "显示 11 / 16 条热点" })).toBeVisible();

  const hotNav = page.getByRole("navigation", { name: "热点导航" });
  await expect(hotNav.getByRole("link", { name: "赛道热榜" })).toBeVisible();
  await hotNav.getByRole("link", { name: "平台新闻" }).click();
  await expect(page).toHaveURL(/\/hot\/news$/);
  await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
  await expect(page.getByTestId("demo-mode-notice")).toContainText("当前为演示数据");
  await page.getByRole("button", { name: "工具动态", exact: false }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(1);

  await page.goto("/agent");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据", level: 1 })).toBeVisible();

  await page.getByTestId("sidebar-settings-link").click();
  await expect(page).toHaveURL(/\/settings\/model$/);
  await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI 助手", level: 2 })).toBeVisible();
  const settingsNav = page.getByRole("navigation", { name: "设置导航" });
  for (const name of ["AI 助手", "平台与同步", "MCP 服务", "技能", "数据与导入", "开发者选项"]) {
    await expect(settingsNav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(settingsNav.getByRole("link", { name: "AI 助手" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(settingsNav.getByText("高级设置")).toHaveCount(0);
  await expect(settingsNav.getByRole("link", { name: "记忆管理" })).toBeVisible();
  await settingsNav.getByRole("link", { name: "数据与导入" }).click();
  await expect(page).toHaveURL(/\/settings\/data$/);
  await expect(
    settingsNav.getByRole("link", { name: "数据与导入" }),
  ).toHaveAttribute("aria-current", "page");
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("手机底部主导航与设置入口可用，新页面无横向溢出", async ({ page }) => {
    for (const path of [
      "/data",
      "/agent",
      "/hot",
      "/hot/news",
      "/settings",
      "/settings/model",
    ]) {
      await page.goto(path);
      await expect(page.getByTestId("mobile-main-nav")).toBeVisible();
      await expect(page.getByTestId("desktop-main-nav")).toBeHidden();
      await assertNoHorizontalOverflow(page);
    }

    await page.goto("/data");
    await page.getByTestId("mobile-settings-link").click();
    await expect(page).toHaveURL(/\/settings\/model$/);
    await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "AI 助手", level: 2 })).toBeVisible();
    await expect(page.getByTestId("mobile-settings-link")).toHaveAttribute(
      "aria-current",
      "page",
    );

    const mobileNav = page.getByTestId("mobile-main-nav");
    await mobileNav.getByRole("link", { name: "热点", exact: true }).click();
    await expect(page).toHaveURL(/\/hot$/);
    await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
    await expect(
      mobileNav.getByRole("link", { name: "热点", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await assertNoHorizontalOverflow(page);
  });
});
