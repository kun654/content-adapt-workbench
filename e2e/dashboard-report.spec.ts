import fs from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E_FAKE_CONNECTOR_URL } from "./config";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

const SHANGHAI_TZ = "Asia/Shanghai";

function shanghaiDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

async function setFakeControl(request: APIRequestContext, data: Record<string, unknown>) {
  const response = await request.post(`${E2E_FAKE_CONNECTOR_URL}/__control`, { data });
  expect(response.ok()).toBe(true);
}

async function pairFakeConnector(page: Page, request: APIRequestContext) {
  await setFakeControl(request, { reset: true });
  await page.goto("/settings/connections");
  await page.getByRole("button", { name: "生成配对码" }).click();
  const pairingCode = (await page.getByTestId("pairing-code").textContent())?.trim() ?? "";
  expect(pairingCode).toMatch(/^[0-9A-F]{8}$/);
  const pairResponse = await request.post(`${E2E_FAKE_CONNECTOR_URL}/pair`, {
    data: { code: pairingCode },
  });
  expect(pairResponse.ok()).toBe(true);
}

test("假连接器同步到数据页与首页，失败保留旧数据，生成周报并导出，刷新后仍在", async ({
  page,
  request,
}) => {
  await pairFakeConnector(page, request);
  await page.goto("/settings/data");
  await expect(page.getByRole("heading", { name: "数据源与导入" })).toBeVisible();

  const xhsCard = page.getByTestId("data-platform-card-xiaohongshu");
  await xhsCard.getByRole("button", { name: "立即同步" }).click();
  await expect(page.getByTestId("data-sync-message-xiaohongshu")).toContainText(
    "同步完成：写入 2 条流量记录。",
  );
  await expect(page.getByTestId("data-connection-state-xiaohongshu")).toHaveText("已连接");
  await expect(page.getByTestId("data-sources-xiaohongshu")).toContainText(
    "连接器 · 2 条记录",
  );
  await expect(page.getByTestId("data-last-success-xiaohongshu")).not.toHaveText(
    "尚无成功同步记录",
  );
  await expect(page.getByTestId("data-latest-batch-xiaohongshu")).toContainText("成功写入 2 条");

  // 先成功同步视频号，再验证失败与需重新登录时旧数据保留
  const shipinhaoCard = page.getByTestId("data-platform-card-shipinhao");
  await shipinhaoCard.getByRole("button", { name: "立即同步" }).click();
  await expect(page.getByTestId("data-sync-message-shipinhao")).toContainText(
    "同步完成：写入 2 条流量记录。",
  );
  await expect(page.getByTestId("data-sources-shipinhao")).toContainText("连接器 · 2 条记录");
  const timeBefore = (await page.getByTestId("data-latest-time-shipinhao").textContent()) ?? "";
  expect(timeBefore).toContain("统计日期");

  await setFakeControl(request, { platform: "shipinhao", mode: "failed" });
  await shipinhaoCard.getByRole("button", { name: "立即同步" }).click();
  await expect(page.getByTestId("data-sync-message-shipinhao")).toContainText("同步失败");
  await expect(page.getByTestId("data-latest-batch-error-shipinhao")).toContainText("失败原因");
  await expect(page.getByTestId("data-latest-batch-error-shipinhao")).toContainText(
    "已保留上次成功同步的数据",
  );
  await expect(page.getByTestId("data-sources-shipinhao")).toContainText("连接器 · 2 条记录");
  await expect(page.getByTestId("data-latest-time-shipinhao")).toHaveText(timeBefore);

  await setFakeControl(request, { platform: "shipinhao", mode: "login_required" });
  await shipinhaoCard.getByRole("button", { name: "立即同步" }).click();
  await expect(page.getByTestId("data-sync-message-shipinhao")).toContainText("需重新登录");
  await expect(page.getByTestId("data-latest-batch-error-shipinhao")).toContainText(
    "需重新登录",
  );
  await expect(page.getByTestId("data-connection-state-shipinhao")).toHaveText("需重新登录");
  await expect(page.getByTestId("data-sources-shipinhao")).toContainText("连接器 · 2 条记录");
  await expect(page.getByTestId("data-latest-time-shipinhao")).toHaveText(timeBefore);

  // 数据大屏展示同步数据、来源与数据时间
  await page.goto("/data");
  await expect(page.getByRole("heading", { name: "数据大屏", level: 1 })).toBeVisible();
  await expect(page.getByTestId("traffic-views-xiaohongshu")).toHaveText("1840");
  await expect(page.getByTestId("traffic-source-xiaohongshu")).toContainText("连接器");
  await expect(page.getByTestId("traffic-time-xiaohongshu")).toContainText("统计日期");
  await expect(page.getByTestId("traffic-time-xiaohongshu")).toContainText("同步于");
  await expect(page.getByTestId("traffic-views-shipinhao")).toHaveText("1840");
  await expect(page.getByTestId("dashboard-total-views")).not.toHaveText("—");
  await expect(
    page.getByRole("img", { name: /小红书近 7 天播放\/阅读趋势/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "近 30 天" }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(page.getByTestId("traffic-views-xiaohongshu")).toHaveText("1840");

  // 本周排期出现在数据大屏发布队列
  const projectTitle = uniqueTitle("周报排期项目");
  await createProject(page, projectTitle, "用于验证首页发布队列与周报发布排期。");
  const todayKey = shanghaiDateKey(new Date());
  await page.getByLabel("发布平台").selectOption("xiaohongshu");
  await page.getByLabel("计划发布时间").fill(`${todayKey}T10:00`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();
  await page.goto("/data");
  await expect(page.getByTestId("dashboard-queue")).toContainText(projectTitle);
  await expect(page.getByTestId("dashboard-platform-xiaohongshu")).toBeVisible();
  await expect(page.getByTestId("platform-queue-count-xiaohongshu")).toContainText("条");

  // 生成周报、导出 Markdown、刷新后仍在
  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "周报", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "生成本周周报" }).click();
  await expect(page.getByTestId("report-generate-message")).toContainText("已生成本周周报");
  await expect(page.getByTestId("report-card")).toBeVisible();
  const markdown = page.getByTestId("report-markdown");
  await expect(markdown).toContainText(projectTitle);
  await expect(markdown).toContainText("确定性汇总（manual），不调用模型");
  await expect(markdown).toContainText("小红书同步样例作品一");
  await expect(markdown).toContainText("数据来源：连接器");

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("report-export-link").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^weekly-report-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.md$/,
  );
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const exported = fs.readFileSync(downloadPath as string, "utf8");
  expect(exported).toContain("# 周报：");
  expect(exported).toContain(projectTitle);
  expect(exported).toContain("小红书同步样例作品一");

  await page.reload();
  await expect(page.getByTestId("report-card")).toBeVisible();
  await expect(page.getByTestId("report-markdown")).toContainText(projectTitle);
  await expect(page.locator('[data-testid^="report-history-item-"]')).not.toHaveCount(0);
});

test("CSV 兜底导入预览错误行并写入批次，演示数据混合来源，清除批次后首页正确", async ({
  page,
}) => {
  await page.goto("/settings/data");
  await page.getByTestId("advanced-import-toggle").click();
  await expect(page.getByTestId("csv-file-input")).toBeVisible();

  const csvTitle = uniqueTitle("CSV导入作品");
  const todayKey = shanghaiDateKey(new Date());
  const csvText = [
    "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题",
    `${todayKey},抖音,777,11,2,1,3,${csvTitle}`,
    "bad-date,微博,-5,x,2,1,3,错误行",
  ].join("\n");

  await page.getByTestId("csv-file-input").setInputFiles({
    name: "traffic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csvText, "utf8"),
  });

  await expect(page.getByTestId("csv-total-rows")).toContainText("2");
  await expect(page.getByTestId("csv-valid-rows")).toContainText("1");
  await expect(page.getByTestId("csv-error-count")).toContainText("1");
  await expect(page.getByTestId("csv-preview-table")).toContainText(csvTitle);
  await expect(page.getByTestId("csv-error-rows")).toContainText("第 3 行");
  await expect(page.getByTestId("csv-error-rows")).toContainText("日期格式应为 YYYY-MM-DD");
  await expect(page.getByTestId("csv-error-rows")).toContainText("平台只能是");

  await page.getByTestId("csv-import-button").click();
  await expect(page.getByTestId("csv-import-message")).toContainText("已导入 1 条有效记录");
  await expect(page.getByTestId("csv-import-message")).toContainText("跳过错误行 1 行");
  await expect(page.getByTestId("csv-import-message")).toContainText("错误行未导入");

  const batchRow = page
    .locator('[data-testid^="csv-batch-"]')
    .filter({ hasText: "抖音 · 1 条记录" });
  await expect(batchRow).toHaveCount(1);

  await page.goto("/data");
  await expect(page.getByTestId("traffic-views-douyin")).toHaveText("777");
  await expect(page.getByTestId("traffic-source-douyin")).toContainText("CSV");
  await expect(page.getByTestId("traffic-time-douyin")).toContainText(todayKey);

  await page.goto("/settings/data");
  await page.getByTestId("advanced-import-toggle").click();
  await page.getByRole("button", { name: "加载演示数据" }).click();
  await expect(page.getByTestId("demo-data-message")).toContainText(
    "4 个平台 × 7 天，共 28 条确定性记录",
  );
  await expect(page.getByTestId("data-sources-douyin")).toContainText("CSV、演示数据");

  // 重复加载演示数据：确定性替换，不累加
  await page.getByRole("button", { name: "加载演示数据" }).click();
  await expect(page.getByTestId("demo-data-message")).toContainText("共 28 条确定性记录");

  await page.goto("/data");
  await expect(page.getByTestId("traffic-views-douyin")).toHaveText("4277");
  await expect(page.getByTestId("traffic-source-douyin")).toContainText("CSV、演示数据");
  await expect(page.getByTestId("traffic-source-wechat")).toContainText("演示数据");
  await expect(page.getByTestId("traffic-views-xiaohongshu")).not.toHaveText("—");

  // 清除 CSV 批次后，仅移除该批次 CSV 记录，演示数据保留
  await page.goto("/settings/data");
  await page.getByTestId("advanced-import-toggle").click();
  const batchRowToDelete = page
    .locator('[data-testid^="csv-batch-"]')
    .filter({ hasText: "抖音 · 1 条记录" });
  await expect(batchRowToDelete).toHaveCount(1);
  await batchRowToDelete.getByRole("button", { name: "清除批次" }).click();
  await expect(batchRowToDelete).toContainText("确认清除？");
  await batchRowToDelete.getByRole("button", { name: "确认清除" }).click();
  await expect(batchRowToDelete).toHaveCount(0);

  await page.goto("/data");
  await expect(page.getByTestId("traffic-views-douyin")).toHaveText("3500");
  await expect(page.getByTestId("traffic-source-douyin")).toHaveText("来源：演示数据");
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("数据大屏、周报与数据页在手机宽度下无横向溢出", async ({ page }) => {
    await page.goto("/data");
    await expect(page.getByRole("heading", { name: "数据大屏" })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto("/reports");
    await expect(page.getByRole("heading", { name: "周报", exact: true })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto("/settings/data");
    await expect(page.getByRole("heading", { name: "数据源与导入" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByTestId("advanced-import-toggle").click();
    await expect(page.getByTestId("csv-file-input")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
