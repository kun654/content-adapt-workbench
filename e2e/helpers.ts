import { expect, type Locator, type Page } from "@playwright/test";
import { E2E_BASE_URL } from "./config";

/** E2E 开发服务器默认进入演示空间；真实数据用例需显式切到我的数据空间。 */
export async function useRealSpace(page: Page) {
  await page.context().addCookies([
    { name: "workbench-space-mode", value: "real", url: E2E_BASE_URL },
  ]);
}

export async function createProject(page: Page, title: string, body: string) {
  await page.goto("/projects/new");
  await page.getByLabel("主稿标题").fill(title);
  await page.getByLabel("正文/口播稿").fill(body);
  await page.getByRole("button", { name: "保存内容项目" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
}

export async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/** 日期与时间拆成两个输入框的字段组，按日期时间字段的 legend 填写。 */
export async function fillDateTime(
  scope: Page | Locator,
  legend: string,
  value: string,
): Promise<void> {
  const [date = "", time = ""] = value.split("T");
  const group = scope.getByRole("group", { name: legend });
  await group.getByLabel("日期").fill(date);
  await group.getByLabel("时间").fill(time.slice(0, 5));
}

export function uniqueTitle(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
