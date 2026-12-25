import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function fillRegisterForm(page: Page, email: string, password = "abc12345") {
  await page.goto("/register");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "注册" }).click();
}

export async function registerAccount(page: Page, email: string, password = "abc12345") {
  await fillRegisterForm(page, email, password);
  await expect(page).toHaveURL(/\/workspace$/);
}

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
