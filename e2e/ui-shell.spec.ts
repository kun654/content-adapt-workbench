import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

test("三主菜单、助手入口、设置左右布局与演示数据页面互通", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据大屏", level: 1 })).toBeVisible();
  await expect(page.getByTestId("demo-overview")).toContainText("演示数据");
  await expect(page.getByTestId("demo-overview")).toContainText("粉丝增长趋势");
  await expect(page.getByRole("heading", { name: "流量汇总" })).toBeVisible();

  const mainNav = page.getByTestId("desktop-main-nav");
  await expect(mainNav.getByRole("link")).toHaveCount(3);
  for (const name of ["发布", "数据", "热点"]) {
    await expect(mainNav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByTestId("sidebar-settings-link")).toBeVisible();
  await expect(page.getByRole("button", { name: "打开助手" })).toBeVisible();
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/model$/);
  await expect(page.getByRole("heading", { name: "模型设置", level: 1 })).toBeVisible();
  await page.goto("/data");
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByTestId("assistant-sidebar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await page.getByRole("button", { name: "收起助手" }).click();
  await expect(page.getByTestId("assistant-sidebar")).toHaveCount(0);

  await mainNav.getByRole("link", { name: "发布", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("heading", { name: "发布", level: 1 })).toBeVisible();
  const publishNav = page.getByRole("navigation", { name: "发布导航" });
  await publishNav.getByRole("link", { name: "发布日历" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole("heading", { name: "发布日历", level: 1 })).toBeVisible();

  await mainNav.getByRole("link", { name: "热点", exact: true }).click();
  await expect(page).toHaveURL(/\/hot$/);
  await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);
  await page.getByRole("button", { name: "小红书", exact: true }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(3);
  await expect(page.getByRole("status").filter({ hasText: "显示 3 / 16 条演示热榜" })).toBeVisible();

  const hotNav = page.getByRole("navigation", { name: "热点导航" });
  await hotNav.getByRole("link", { name: "行业新闻" }).click();
  await expect(page).toHaveURL(/\/hot\/news$/);
  await expect(page.getByRole("heading", { name: "行业新闻", level: 1 })).toBeVisible();
  await expect(page.getByText("演示内容：以下行业新闻为模拟资讯")).toBeVisible();
  await page.getByRole("button", { name: "AI 工具", exact: true }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(2);

  await page.goto("/agent");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据大屏", level: 1 })).toBeVisible();

  await page.getByTestId("sidebar-settings-link").click();
  await expect(page).toHaveURL(/\/settings\/model$/);
  await expect(page.getByRole("heading", { name: "模型设置", level: 1 })).toBeVisible();
  const settingsNav = page.getByRole("navigation", { name: "设置导航" });
  await expect(settingsNav.getByRole("link")).toHaveCount(6);
  for (const name of ["模型设置", "平台", "MCP 数据源", "技能", "记忆", "数据与导入"]) {
    await expect(settingsNav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(settingsNav.getByRole("link", { name: "模型设置" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await settingsNav.getByRole("link", { name: "MCP 数据源" }).click();
  await expect(page).toHaveURL(/\/settings\/data-sources$/);
  await expect(
    page.getByRole("heading", { name: "外部数据源（MCP）", level: 1 }),
  ).toBeVisible();
  await expect(settingsNav.getByRole("link", { name: "MCP 数据源" })).toHaveAttribute(
    "aria-current",
    "page",
  );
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
    await expect(page.getByRole("heading", { name: "模型设置", level: 1 })).toBeVisible();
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
