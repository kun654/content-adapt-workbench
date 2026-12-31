import fs from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_UPLOAD_DIR } from "./config";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("删除单个内容项目后详情 404 且上传素材文件被清理", async ({ page }) => {
  const title = uniqueTitle("待清理项目");
  await createProject(page, title, "这是一段准备被清理的母稿。");
  const projectUrl = page.url();
  const projectId = new URL(projectUrl).pathname.split("/").pop();
  expect(projectId).toBeTruthy();

  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page).toHaveURL(/\/variants$/);
  await page.getByLabel("上传图片素材").setInputFiles({
    name: "delete-me.png",
    mimeType: "image/png",
    buffer: PNG_1X1,
  });
  await page.getByRole("button", { name: "上传素材" }).click();
  await expect(page.getByText("已上传 delete-me.png")).toBeVisible();

  const uploadDir = path.resolve(process.cwd(), E2E_UPLOAD_DIR, projectId!);
  const uploadedFiles = await fs.readdir(uploadDir);
  expect(uploadedFiles.length).toBeGreaterThan(0);

  await page.goto(projectUrl);
  await page.getByRole("button", { name: "删除项目" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByText(title)).toHaveCount(0);

  const response = await page.goto(projectUrl);
  expect(response?.status()).toBe(404);
  await expect(fs.stat(uploadDir)).rejects.toThrow();
});

test("设置页导出下载包含当前项目，输入确认并二次确认清空后工作台与 /xray 为空", async ({
  page,
}) => {
  const title = uniqueTitle("导出清空项目");
  await createProject(page, title, "导出与清空测试正文。");
  await page.goto("/settings/data");
  await expect(page.getByRole("heading", { name: "数据导入导出", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "导出本地数据" })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-data-link").click(),
  ]);
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const exported = JSON.parse(await fs.readFile(downloadPath!, "utf8")) as {
    format: string;
    version: number;
    data: { projects: { title: string; body: string }[] };
  };
  expect(exported.format).toBe("content-adapt-workbench-export");
  expect(exported.version).toBe(1);
  expect(
    exported.data.projects.some(
      (project) => project.title === title && project.body === "导出与清空测试正文。",
    ),
  ).toBe(true);

  const clearInput = page.getByTestId("clear-all-confirmation-input");
  await expect(clearInput).toBeVisible();
  await expect(page.getByTestId("clear-all-start")).toBeDisabled();
  await clearInput.fill("清空");
  await expect(page.getByTestId("clear-all-start")).toBeDisabled();
  await clearInput.fill("清空全部数据");
  await page.getByTestId("clear-all-start").click();
  await expect(page.getByTestId("clear-all-modal")).toContainText("再次确认：清空全部数据？");
  await page
    .getByRole("checkbox", { name: "我确认已备份，并了解清空后无法恢复" })
    .check();
  await page.getByTestId("clear-all-confirm").click();
  await expect(page.getByTestId("clear-all-message")).toContainText("已清空全部本地数据");

  await page.goto("/workspace");
  await expect(page.getByText("还没有内容项目")).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await page.goto("/xray");
  await expect(
    page.getByText("还没有运行记录。在助手侧栏中发起一次运行后，这里会显示时间线、审批、延迟与成本。"),
  ).toBeVisible();
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("设置页数据导出与清空区块在手机宽度下无横向滚动", async ({ page }) => {
    await page.goto("/settings/data");
    await expect(page.getByRole("heading", { name: "数据导入导出", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "导出本地数据" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
