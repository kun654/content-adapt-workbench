import Database from "better-sqlite3";
import { expect, test, type Page } from "@playwright/test";
import { E2E_DB_PATH } from "./config";
import {
  assertNoHorizontalOverflow,
  createProject,
  fillDateTime,
  uniqueTitle,
} from "./helpers";

// 共享 E2E 库中之前启动过的 Worker 被强制结束时可能留下 30 秒内的心跳行；
// 清理后模拟“Worker 未运行”的真实状态，验证 AI 按钮禁用与中文提示。
function clearWorkerHeartbeat() {
  const db = new Database(E2E_DB_PATH);
  try {
    db.exec("DELETE FROM agent_workers");
  } finally {
    db.close();
  }
}

function shanghaiDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(date)
    .filter((part) => part.type !== "literal");
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function openReview(page: Page) {
  const details = page.getByTestId("ai-check");
  const isOpen = await details.evaluate((element) => (element as HTMLDetailsElement).open);
  if (!isOpen) {
    await details.locator("summary").click();
  }
  await expect(page.getByTestId("project-review-section")).toBeVisible();
}

test("项目页发布检查：排期/发布结果/CSV 关联流量生成摘要与建议，AI 不可用提示，刷新仍在", async ({
  page,
}) => {
  const title = uniqueTitle("发布检查内容");
  await createProject(page, title, "用于验证单篇内容发布检查闭环的项目正文。");
  const projectId = page.url().match(/projects\/([0-9a-f-]{36})$/)![1];
  const todayKey = shanghaiDateKey(new Date());

  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page.getByRole("heading", { name: "小红书版本" })).toBeVisible();
  await page.getByRole("button", { name: "从主稿初始化" }).click();
  await page.getByLabel("标题候选 1").fill("发布检查标题一");
  await page.getByLabel("标题候选 2").fill("发布检查标题二");
  await page.getByLabel("标题候选 3").fill("发布检查标题三");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  await page.getByTestId("project-step-nav").getByRole("link", { name: "排期" }).click();
  await page.getByLabel("发布平台").selectOption("xiaohongshu");
  await fillDateTime(page, "计划发布时间", `${todayKey}T10:00`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await receipt.getByLabel("发布状态").selectOption("published");
  await fillDateTime(receipt, "发布时间（可选）", `${todayKey}T11:00`);
  await receipt
    .getByLabel("发布链接（可选）")
    .fill("https://www.xiaohongshu.com/explore/project-review-e2e");
  await receipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    receipt.getByRole("status").filter({ hasText: "发布结果已保存。" }),
  ).toBeVisible();

  await page.goto("/settings/data");
  const csvText = [
    "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配",
    `${todayKey},小红书,888,12,3,2,5,复盘作品,${projectId}`,
  ].join("\n");
  await page.getByTestId("csv-file-input").setInputFiles({
    name: "project-review.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csvText, "utf8"),
  });
  await expect(page.getByTestId("csv-valid-rows")).toContainText("1");
  await page.getByTestId("csv-import-button").click();
  await expect(page.getByTestId("csv-import-message")).toContainText("已导入 1 条有效记录");

  await page.goto(`/projects/${projectId}`);
  clearWorkerHeartbeat();
  await page.reload();
  await openReview(page);
  const section = page.getByTestId("project-review-section");
  await expect(section.getByRole("heading", { name: "发布检查" })).toBeVisible();
  const summary = page.getByTestId("project-review-summary");
  await expect(summary).toContainText(title);
  await expect(summary).toContainText("发布结果：已发布");
  await expect(summary).toContainText("888 播放/阅读");
  await expect(summary).toContainText("17 互动");

  const platform = page.getByTestId("project-review-platform-xiaohongshu");
  await expect(platform).toContainText("排期 1 条");
  await expect(platform).toContainText("版本：");
  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    "888 播放/阅读",
  );
  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    "来源：CSV",
  );
  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    `统计至 ${todayKey}`,
  );
  await expect(platform).toContainText("评论：暂无关联评论");

  const suggestions = page.getByTestId("project-review-suggestions");
  await expect(suggestions).toContainText("复用表现最好平台的做法");
  await expect(suggestions).toContainText("项目状态仍为草稿");

  const meta = page.getByTestId("project-review-meta");
  await expect(meta).toContainText("review-rules-v1");
  await expect(meta).toContainText("流量记录 1 条");
  await expect(meta).toContainText("关联评论 0 条");
  await expect(meta).toContainText("仅作参考");

  // E2E 不启动 Worker：AI 检查建议按钮禁用并给出中文提示
  const aiButton = page.getByRole("button", { name: "AI 检查建议" });
  await expect(aiButton).toBeDisabled();
  const unavailableHint = page.getByTestId("review-ai-unavailable-hint");
  await expect(unavailableHint).toBeVisible();
  await expect(unavailableHint).toContainText("AI 助手暂不可用");
  await expect(page.getByTestId("project-review-ai-empty")).toContainText(
    "尚未生成 AI 检查建议",
  );

  // 刷新后检查结果仍保持
  await page.reload();
  await openReview(page);
  await expect(page.getByTestId("project-review-summary")).toContainText("888 播放/阅读");
  await expect(page.getByTestId("project-review-suggestions")).toContainText(
    "复用表现最好平台的做法",
  );
  await expect(page.getByTestId("review-ai-unavailable-hint")).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await openReview(page);
  await expect(page.getByTestId("project-review-section")).toBeVisible();
  await expect(page.getByTestId("project-review-summary")).toContainText("888 播放/阅读");
  await assertNoHorizontalOverflow(page);
});

test("发布检查空状态与未同步流量：不按 0 计并提示补录发布结果", async ({ page }) => {
  const title = uniqueTitle("待检查内容");
  await createProject(page, title, "仅加入排期、尚未同步流量的内容。");
  const projectId = page.url().match(/projects\/([0-9a-f-]{36})$/)![1];

  await expect(page.getByTestId("project-review-empty")).toContainText(
    "暂无平台版本、排期、发布结果、流量或评论数据",
  );
  await expect(page.getByRole("button", { name: "AI 检查建议" })).toHaveCount(0);

  const todayKey = shanghaiDateKey(new Date());
  await page.getByTestId("project-step-nav").getByRole("link", { name: "排期" }).click();
  await page.getByLabel("发布平台").selectOption("xiaohongshu");
  await fillDateTime(page, "计划发布时间", `${todayKey}T10:00`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();

  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    "未同步流量数据",
  );
  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    "不按 0 计",
  );
  await expect(page.getByTestId("project-review-suggestions")).toContainText("补录发布结果");
  await expect(
    page.getByTestId("project-review-meta").getByTestId("project-review-note").first(),
  ).toContainText("未同步流量数据");

  await page.goto(`/projects/${projectId}`);
  await expect(page.getByTestId("project-review-traffic-xiaohongshu")).toContainText(
    "未同步流量数据",
  );
});
