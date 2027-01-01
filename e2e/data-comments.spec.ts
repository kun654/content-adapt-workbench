import { expect, test, type APIRequestContext } from "@playwright/test";
import { E2E_FAKE_CONNECTOR_URL } from "./config";
import { assertNoHorizontalOverflow, useRealSpace } from "./helpers";

async function setFakeControl(
  request: APIRequestContext,
  data: Record<string, unknown>,
) {
  const response = await request.post(`${E2E_FAKE_CONNECTOR_URL}/__control`, { data });
  expect(response.ok()).toBe(true);
}

test("评论洞察：配对后只读同步评论、规则洞察、转灵感、筛选、删除与清空", async ({
  page,
  request,
}) => {
  await setFakeControl(request, { reset: true });
  await useRealSpace(page);

  // 未配对时同步按钮禁用并提示先配对
  await page.goto("/comments");
  await expect(page.getByRole("heading", { name: "评论洞察", level: 1 })).toBeVisible();
  await expect(page.getByTestId("sync-comments-xiaohongshu")).toBeDisabled();
  await expect(page.getByText(/尚未完成配对/)).toBeVisible();
  await expect(page.getByTestId("comment-item")).toHaveCount(0);
  await expect(page.getByTestId("regenerate-insights")).toBeDisabled();
  await expect(page.getByTestId("clear-comments")).toBeDisabled();
  await expect(
    page
      .getByTestId("desktop-main-nav")
      .getByRole("link", { name: "数据", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  // 生成配对码并由假连接器完成配对
  await page.goto("/settings/connections");
  await expect(page.getByTestId("connector-status")).toHaveText("连接器运行中");
  await page.getByTestId("connector-advanced").locator("summary").click();
  await page.getByRole("button", { name: "生成配对码" }).click();
  const pairingCode = (await page.getByTestId("pairing-code").textContent())?.trim() ?? "";
  expect(pairingCode).toMatch(/^[0-9A-F]{8}$/);
  const pairResponse = await request.post(`${E2E_FAKE_CONNECTOR_URL}/pair`, {
    data: { code: pairingCode },
  });
  expect(pairResponse.ok()).toBe(true);

  // 从数据大屏的二级导航进入评论洞察
  await page.goto("/data");
  await page
    .getByRole("navigation", { name: "数据导航" })
    .getByRole("link", { name: "评论洞察" })
    .click();
  await expect(page).toHaveURL(/\/comments$/);
  await expect(page.getByTestId("sync-comments-xiaohongshu")).toBeEnabled();

  // 同步小红书评论
  await page.getByTestId("sync-comments-xiaohongshu").click();
  await expect(page.getByTestId("comment-sync-message-xiaohongshu")).toContainText(
    "评论同步完成：写入 4 条评论。",
  );
  await expect(page.getByTestId("comment-item")).toHaveCount(4);
  await expect(page.getByTestId("comment-platform-xiaohongshu")).toContainText(
    "最近同步：成功",
  );
  await expect(page.getByText(/来源评论 4 条/)).toBeVisible();
  for (const section of ["question", "objection", "demand", "topic"]) {
    await expect(
      page
        .getByTestId(`insight-section-${section}`)
        .getByTestId("comment-insight-item")
        .first(),
    ).toBeVisible();
  }
  await expect(page.getByTestId("insight-section-question")).toContainText(
    "《小红书同步样例作品一》相关提问",
  );
  await expect(page.getByTestId("insight-section-objection")).toContainText(
    "《小红书同步样例作品一》相关异议",
  );
  await expect(page.getByTestId("insight-section-demand")).toContainText(
    "《小红书同步样例作品一》相关需求",
  );
  await expect(page.getByTestId("insight-section-topic")).toContainText(
    "围绕《小红书同步样例作品一》制作答疑或教程",
  );

  // 重复同步按平台 + 评论 ID 去重
  await page.getByTestId("sync-comments-xiaohongshu").click();
  await expect(page.getByTestId("comment-sync-message-xiaohongshu")).toContainText(
    "评论同步完成：写入 4 条评论。",
  );
  await expect(page.getByTestId("comment-item")).toHaveCount(4);
  await expect(page.getByText(/来源评论 4 条/)).toBeVisible();

  // 再同步公众号，形成跨平台洞察
  await page.getByTestId("sync-comments-wechat").click();
  await expect(page.getByTestId("comment-sync-message-wechat")).toContainText(
    "评论同步完成：写入 4 条评论。",
  );
  await expect(page.getByTestId("comment-item")).toHaveCount(8);
  await expect(page.getByText(/来源评论 8 条/)).toBeVisible();

  // 登录过期失败批次不写评论、不改已有洞察
  await setFakeControl(request, { platform: "douyin", commentMode: "login_required" });
  await page.getByTestId("sync-comments-douyin").click();
  await expect(page.getByTestId("comment-sync-message-douyin")).toContainText("需重新登录");
  await expect(page.getByTestId("comment-platform-douyin")).toContainText("最近失败原因");
  await expect(page.getByTestId("comment-item")).toHaveCount(8);
  await expect(page.getByText(/来源评论 8 条/)).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("comment-platform-douyin")).toContainText("需重新登录");
  await expect(page.getByTestId("comment-platform-xiaohongshu")).toContainText(
    "最近同步：成功",
  );
  await expect(page.getByTestId("comment-item")).toHaveCount(8);

  // 转为灵感并验证重复转换被拒绝
  const wechatQuestion = page
    .getByTestId("insight-section-question")
    .getByTestId("comment-insight-item")
    .filter({ hasText: "《公众号同步样例作品一》相关提问" });
  await expect(wechatQuestion).toBeVisible();
  await wechatQuestion.getByRole("button", { name: "转为灵感" }).click();
  await expect(page).toHaveURL(/\/comments\?message=/);
  await expect(page.getByText(/已将洞察转为灵感/)).toBeVisible();
  await page
    .getByTestId("insight-section-question")
    .getByTestId("comment-insight-item")
    .filter({ hasText: "《公众号同步样例作品一》相关提问" })
    .getByRole("button", { name: "转为灵感" })
    .click();
  await expect(page).toHaveURL(/error=/);
  await expect(page.getByText(/操作失败：该洞察条目已转为灵感/)).toBeVisible();

  // 选题研究页可见评论洞察来源的灵感条目
  await page.goto("/research");
  const converted = page
    .getByTestId("inspiration-item")
    .filter({ hasText: "《公众号同步样例作品一》相关提问" });
  await expect(converted).toBeVisible();
  await expect(converted).toContainText("评论洞察");
  await expect(converted).toContainText("选题");

  // 平台与关键词筛选
  await page.goto("/comments");
  await page.locator('select[name="platform"]').selectOption("xiaohongshu");
  await page.getByRole("button", { name: "筛选" }).click();
  await expect(page).toHaveURL(/platform=xiaohongshu/);
  await expect(page.getByTestId("comment-item")).toHaveCount(4);
  await page.locator('input[name="q"]').fill("教程");
  await page.getByRole("button", { name: "筛选" }).click();
  await expect(page).toHaveURL(/platform=xiaohongshu/);
  await expect(page).toHaveURL(/q=/);
  await expect(page.getByTestId("comment-item")).toHaveCount(2);
  await page.getByRole("link", { name: "清除筛选" }).click();
  await expect(page).toHaveURL(/\/comments$/);
  await expect(page.getByTestId("comment-item")).toHaveCount(8);

  // 手机视口无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 删除单条评论并重新生成洞察
  const target = page
    .getByTestId("comment-item")
    .filter({ hasText: "不同意，这个价格太贵了，不值" })
    .first();
  await target.getByRole("button", { name: "删除", exact: true }).click();
  await expect(page.getByTestId("comment-item")).toHaveCount(7);
  await page.getByTestId("regenerate-insights").click();
  await expect(page.getByText(/来源评论 7 条/)).toBeVisible();

  // 清空全部评论与洞察
  await page.getByTestId("clear-comments").click();
  await expect(page.getByTestId("comment-item")).toHaveCount(0);
  await expect(page.getByText(/暂无评论洞察/)).toBeVisible();
  await expect(page.getByText(/暂无已同步评论/)).toBeVisible();
  await expect(page.getByTestId("regenerate-insights")).toBeDisabled();
  await expect(page.getByTestId("clear-comments")).toBeDisabled();

  // 已转出的灵感条目不受清空评论影响
  await page.goto("/research");
  await expect(
    page
      .getByTestId("inspiration-item")
      .filter({ hasText: "《公众号同步样例作品一》相关提问" }),
  ).toBeVisible();
});
