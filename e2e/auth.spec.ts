import { expect, test, type Page } from "@playwright/test";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function register(page: Page, email: string, password = "abc12345") {
  await page.goto("/register");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "注册" }).click();
}

test("未登录访问工作台会重定向到登录页", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "登录创作工作台" })).toBeVisible();
});

test("注册后自动进入工作台，刷新保持登录，退出后需重新登录", async ({ page }) => {
  const email = uniqueEmail("creator");

  await register(page, email);
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByText(email)).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/workspace");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill("abc12345");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByText(email)).toBeVisible();
});

test("登录密码错误时停留在登录页并显示提示", async ({ page }) => {
  const email = uniqueEmail("wrongpass");
  await register(page, email);
  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole("button", { name: "退出登录" }).click();

  await page.goto("/login");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill("wrong9999");
  await page.getByRole("button", { name: "登录" }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("alert").filter({ hasText: "邮箱或密码错误" })).toBeVisible();
});

test("重复邮箱注册时提示已注册", async ({ page }) => {
  const email = uniqueEmail("duplicate");
  await register(page, email);
  await expect(page).toHaveURL(/\/workspace$/);
  await page.getByRole("button", { name: "退出登录" }).click();

  await register(page, email);
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByText("该邮箱已注册，请直接登录")).toBeVisible();
});

test("注册表单校验显示中文错误提示", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("邮箱").fill("not-an-email");
  await page.getByLabel("密码").fill("abc");
  await page.getByRole("button", { name: "注册" }).click();

  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByText("请输入有效的邮箱地址")).toBeVisible();
  await expect(page.getByText("密码需为 8–72 位，且同时包含字母和数字")).toBeVisible();
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("登录注册与工作台在手机宽度下正常显示且无横向滚动", async ({ page }) => {
    const email = uniqueEmail("mobile");

    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "注册创作工作台" })).toBeVisible();
    const registerOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(registerOverflow).toBe(false);

    await register(page, email);
    await expect(page).toHaveURL(/\/workspace$/);
    await expect(page.getByText(email)).toBeVisible();
    const workspaceOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(workspaceOverflow).toBe(false);
  });
});
