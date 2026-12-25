import { expect, test, type Page } from "@playwright/test";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

async function register(page: Page, email: string, password = "abc12345") {
  await page.goto("/register");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill(password);
  await page.getByRole("button", { name: "注册" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
}

async function createProject(page: Page, title: string, body: string) {
  await page.goto("/projects/new");
  await page.getByLabel("母稿标题").fill(title);
  await page.getByLabel("正文/口播稿").fill(body);
  await page.getByRole("button", { name: "保存内容项目" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
}

test("登录用户可新建内容项目，在列表和详情查看，刷新后内容仍在", async ({ page }) => {
  await register(page, uniqueEmail("project"));
  await expect(page.getByText("还没有内容项目")).toBeVisible();

  await page.getByRole("link", { name: "新建内容项目" }).click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByRole("heading", { name: "新建内容项目" })).toBeVisible();

  const title = "关于早起的三件事";
  const body = "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。";
  await page.getByLabel("母稿标题").fill(title);
  await page.getByLabel("正文/口播稿").fill(body);
  await page.getByRole("button", { name: "保存内容项目" }).click();

  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("第一，早睡。", { exact: false })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("第三，固定起床时间。", { exact: false })).toBeVisible();

  await page.getByRole("link", { name: "← 返回工作台" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
});

test("新建内容项目表单校验显示中文错误提示", async ({ page }) => {
  await register(page, uniqueEmail("project-validation"));
  await page.goto("/projects/new");
  await page.getByRole("button", { name: "保存内容项目" }).click();

  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByText("请填写母稿标题")).toBeVisible();
  await expect(page.getByText("请填写母稿正文或口播稿")).toBeVisible();
});

test("删除内容项目需要二次确认，取消不删除，确认后不可再访问", async ({ page }) => {
  const email = uniqueEmail("project-delete");
  await register(page, email);
  const title = `待删除项目-${Date.now()}`;
  await createProject(page, title, "这是一段准备被删除的母稿。");
  const projectUrl = page.url();

  await page.getByRole("button", { name: "删除项目" }).click();
  await expect(page.getByText("确认删除？删除后不可恢复。")).toBeVisible();
  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("button", { name: "删除项目" })).toBeVisible();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.getByRole("button", { name: "删除项目" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByText("还没有内容项目")).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  const response = await page.goto(projectUrl);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "页面不存在或无权访问" })).toBeVisible();
});

test("项目列表仅显示当前用户的项目，访问他人项目被拒绝", async ({ page }) => {
  const titleA = `用户A的项目-${Date.now()}`;

  await register(page, uniqueEmail("owner-a"));
  await createProject(page, titleA, "这是用户 A 的母稿内容。");
  const projectUrlA = page.url();
  await page.getByRole("link", { name: "← 返回工作台" }).click();
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/login$/);

  const emailB = uniqueEmail("owner-b");
  await register(page, emailB);
  await expect(page.getByText("还没有内容项目")).toBeVisible();
  await expect(page.getByText(titleA)).toHaveCount(0);

  const response = await page.goto(projectUrlA);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "页面不存在或无权访问" })).toBeVisible();

  const titleB = `用户B的项目-${Date.now()}`;
  await createProject(page, titleB, "这是用户 B 的母稿内容。");
  await page.getByRole("link", { name: "← 返回工作台" }).click();
  await expect(page.getByRole("heading", { name: titleB })).toBeVisible();
  await expect(page.getByText(titleA)).toHaveCount(0);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("内容项目列表、新建表单与详情在手机宽度下无横向滚动", async ({ page }) => {
    await register(page, uniqueEmail("project-mobile"));
    const assertNoOverflow = async () => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    };

    await assertNoOverflow();
    await page.goto("/projects/new");
    await expect(page.getByRole("heading", { name: "新建内容项目" })).toBeVisible();
    await assertNoOverflow();

    const title = "手机端项目";
    await page.getByLabel("母稿标题").fill(title);
    await page.getByLabel("正文/口播稿").fill("手机端的母稿正文，用来检查详情页排版。");
    await page.getByRole("button", { name: "保存内容项目" }).click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await assertNoOverflow();
  });
});
