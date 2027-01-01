import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("无需登录即可分三步新建作品，排期后面板、日历与详情均可查看", async ({ page }) => {
  await page.goto("/workspace");
  await page.getByRole("link", { name: "新建内容", exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByRole("heading", { name: "新建发布" })).toBeVisible();

  const title = uniqueTitle("关于早起的三件事");
  const body = "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。";
  await page.getByLabel("作品标题").fill(title);
  await page.getByLabel("作品正文或口播稿").fill(body);

  const fileInput = page.getByLabel("选择作品素材");
  await fileInput.setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByRole("img", { name: "cover.png" })).toBeVisible();
  await expect(page.getByText("主图")).toBeVisible();
  await page.getByRole("button", { name: "移除素材 cover.png" }).click();
  await expect(page.getByRole("img", { name: "cover.png" })).toHaveCount(0);
  await fileInput.setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByRole("img", { name: "cover.png" })).toBeVisible();

  await page.getByRole("button", { name: /下一步：选择平台/ }).click();
  await expect(page.getByRole("heading", { name: "各平台内容" })).toBeVisible();
  await expect(page.getByRole("button", { name: /小红书/ }).first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await expect(page.getByText("小红书已生成")).toBeVisible();

  await page.locator("#editor-title-xiaohongshu").fill("小红书标题");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByText("各平台内容已保存。")).toBeVisible();

  await page.getByRole("button", { name: /下一步：时间与发布/ }).click();
  await expect(page.getByRole("heading", { name: "发布方式与时间" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "到点自动发布" })).toBeChecked();
  await page.getByRole("button", { name: "保存并加入日历" }).click();
  await expect(page).toHaveURL(/\/calendar\?date=\d{4}-\d{2}-\d{2}$/);

  const agenda = page.getByTestId("calendar-agenda");
  await expect(agenda).toContainText(title);
  await expect(agenda).toContainText("小红书");

  await page.goto("/workspace");
  const article = page.getByRole("article", { name: title });
  await expect(article).toBeVisible();
  await expect(article).toContainText("1 张");
  await article.getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await expect(page.getByTestId("project-body-editor")).toHaveValue(body);
  await expect(page.getByRole("img", { name: "素材缩略图 cover.png" })).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("project-body-editor")).toHaveValue(body);
});

test("立即发布创建浏览器扩展发布任务并跳到作品页查看排队状态", async ({ page }) => {
  const title = "立即发布作品";
  await page.goto("/projects/new");
  await page.getByLabel("作品标题").fill(title);
  await page.getByLabel("作品正文或口播稿").fill("立即发布测试正文。");
  await page
    .getByLabel("选择作品素材")
    .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByRole("img", { name: "cover.png" })).toBeVisible();
  await page.getByRole("button", { name: /下一步：选择平台/ }).click();

  // 取消全选后只保留小红书
  await page.getByRole("button", { name: "取消全选" }).click();
  await page.getByRole("button", { name: /小红书/ }).first().click();
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 1 个平台生成基础内容");

  await page.getByRole("button", { name: /下一步：时间与发布/ }).click();
  await page.getByRole("group", { name: "发布方式" }).getByRole("button", { name: "立即发布" }).click();
  await page.getByTestId("wizard-submit").click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\?step=schedule$/);
  await expect(page.getByTestId("extension-publish-panel")).toBeVisible();
  const xhsJob = page.getByTestId("extension-job-xiaohongshu");
  await expect(xhsJob).toBeVisible();
  await expect(xhsJob).toHaveAttribute("data-job-status", "queued");
  await expect(xhsJob).toContainText("排队中");
  await expect(xhsJob).toContainText("自动发布");

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await expect(receipt.getByLabel("发布状态")).toHaveValue("pending");
});

test("根路径直接进入数据页", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/data$/);
  await expect(page.getByRole("heading", { name: "数据", level: 1 })).toBeVisible();
  await expect(page.getByTestId("demo-overview")).toBeVisible();
});

test("新建发布第一步校验显示中文错误提示", async ({ page }) => {
  await page.goto("/projects/new");
  await page.getByRole("button", { name: /下一步：选择平台/ }).click();

  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(page.getByText("请填写作品标题")).toBeVisible();
  await expect(page.getByText("请填写作品正文或口播稿")).toBeVisible();
});

test("删除作品需要二次确认，取消不删除，确认后不可再访问", async ({ page }) => {
  const title = uniqueTitle("待删除项目");
  await createProject(page, title, "这是一段准备被删除的作品正文。");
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

  test("内容列表、新建向导与详情在手机宽度下无横向滚动", async ({ page }) => {
    await page.goto("/workspace");
    await assertNoHorizontalOverflow(page);
    await page.goto("/projects/new");
    await expect(page.getByRole("heading", { name: "新建发布" })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByLabel("作品标题").fill(uniqueTitle("手机端项目"));
    await page.getByLabel("作品正文或口播稿").fill("手机端的作品正文，用来检查详情页排版。");
    await page.getByRole("button", { name: /下一步：选择平台/ }).click();
    await expect(page.getByRole("heading", { name: "各平台内容" })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const response = await page.request.get("/api/projects");
    const payload = (await response.json()) as { projects: Array<{ id: string; title: string }> };
    const latest = payload.projects.at(-1)!;
    await page.goto(`/projects/${latest.id}`);
    await expect(page.getByRole("heading", { name: latest.title, level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
