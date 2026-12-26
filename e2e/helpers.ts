import { expect, type Page } from "@playwright/test";

export async function createProject(page: Page, title: string, body: string) {
  await page.goto("/projects/new");
  await page.getByLabel("母稿标题").fill(title);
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

export function uniqueTitle(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
