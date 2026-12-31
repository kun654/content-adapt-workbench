import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

test("无需登录即可新建内容项目，在列表和详情查看，刷新后内容仍在", async ({ page }) => {
  await page.goto("/workspace");
  await page.getByRole("link", { name: "新建内容", exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByRole("heading", { name: "新建内容项目" })).toBeVisible();

  const title = uniqueTitle("关于早起的三件事");
  const body = "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。";
  await page.getByLabel("主稿标题").fill(title);
  await page.getByLabel("正文/口播稿").fill(body);
  await page.getByRole("button", { name: "保存内容项目" }).click();

  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("button", { name: /项目状态：计划中/ })).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第一，早睡。");

  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第三，固定起床时间。");

  await page.getByRole("link", { name: "← 返回内容" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByTestId("current-project-card")).toContainText(title);
  await expect(page.getByRole("article", { name: title })).toBeVisible();

  await page.getByRole("link", { name: title }).first().click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
});

test("根路径直接进入数据页", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据", level: 1 })).toBeVisible();
  await expect(page.getByTestId("data-kpi-row")).toBeVisible();
});

test("新建内容项目表单校验显示中文错误提示", async ({ page }) => {
  await page.goto("/projects/new");
  await page.getByRole("button", { name: "保存内容项目" }).click();

  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByText("请填写母稿标题")).toBeVisible();
  await expect(page.getByText("请填写母稿正文或口播稿")).toBeVisible();
});

test("删除内容项目需要二次确认，取消不删除，确认后不可再访问", async ({ page }) => {
  const title = uniqueTitle("待删除项目");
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
  await expect(page.getByText(title)).toHaveCount(0);

  const response = await page.goto(projectUrl);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "页面不存在或无权访问" })).toBeVisible();
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("内容项目列表、新建表单与详情在手机宽度下无横向滚动", async ({ page }) => {
    await page.goto("/workspace");
    await assertNoHorizontalOverflow(page);
    await page.goto("/projects/new");
    await expect(page.getByRole("heading", { name: "新建内容项目" })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const title = uniqueTitle("手机端项目");
    await page.getByLabel("主稿标题").fill(title);
    await page.getByLabel("正文/口播稿").fill("手机端的母稿正文，用来检查详情页排版。");
    await page.getByRole("button", { name: "保存内容项目" }).click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
