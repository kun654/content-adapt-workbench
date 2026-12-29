import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, uniqueTitle } from "./helpers";

test("选题研究：赛道、同赛道线索、公开链接解析、手动灵感、转项目与状态管理（离线 fake）", async ({
  page,
}) => {
  const trackName = uniqueTitle("E2E 职场赛道");
  const keyword = "面试";
  const manualTitle = uniqueTitle("E2E 手动灵感");
  const publicPath = `/e2e-work-${Date.now()}`;
  const publicUrl = `https://example.com${publicPath}`;
  const parsedTitlePart = `example.com${publicPath}`;

  await page.goto("/hot");
  await page
    .getByRole("navigation", { name: "热点导航" })
    .getByRole("link", { name: "选题研究" })
    .click();
  await expect(page).toHaveURL(/\/research$/);
  await expect(page.getByRole("heading", { name: "选题研究", level: 1 })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 1. 创建赛道
  const trackForm = page.getByTestId("track-create-form");
  await trackForm.getByLabel("赛道名称").fill(trackName);
  await trackForm.getByLabel("赛道关键词（逗号或换行分隔）").fill(`${keyword}, 简历`);
  await trackForm.getByLabel("赛道描述（可选）").fill("E2E 自动化测试赛道");
  await trackForm.getByRole("button", { name: "保存赛道" }).click();
  await expect(trackForm.getByText(/已保存/)).toBeVisible();

  const trackItem = page.getByTestId("research-track-item").filter({ hasText: trackName });
  await expect(trackItem).toBeVisible();
  await expect(trackItem).toContainText(keyword);
  await expect(trackItem).toContainText("小红书");

  // 2. 按赛道发现同赛道线索并收藏
  const discoverForm = page.getByTestId("track-discover-form");
  await discoverForm
    .getByLabel("按赛道发现同赛道话题与内容线索")
    .selectOption({ label: trackName });
  await discoverForm.getByRole("button", { name: "发现同赛道线索" }).click();
  await expect(page.getByTestId("research-search-message")).toContainText(
    /按赛道.*条公开搜索线索/,
  );
  const firstLead = page.getByTestId("search-lead-item").first();
  await expect(firstLead).toBeVisible();
  const leadTitle = (await firstLead.locator("a").first().innerText()).trim();
  await firstLead.getByRole("button", { name: "收藏到灵感池" }).click();
  await expect(firstLead.getByRole("button", { name: "已收藏" })).toBeVisible();

  // 自由关键词搜索也可收藏
  const searchForm = page.getByTestId("research-search-form");
  await searchForm.getByLabel("搜索关键词（热点 / 话题 / 参考方向）").fill("简历 优化");
  await searchForm.getByRole("button", { name: "搜索热点线索" }).click();
  await expect(page.getByTestId("research-search-message")).toContainText(
    /找到 .* 条公开搜索线索/,
  );

  const leadPoolItem = page.getByTestId("inspiration-item").filter({ hasText: leadTitle });
  await expect(leadPoolItem).toBeVisible();
  await expect(leadPoolItem).toContainText("收件箱");

  // 3. 解析公开作品链接（fake 模式，不访问网络）
  const parseForm = page.getByTestId("parse-public-work-form");
  await parseForm.getByLabel("公开作品链接（http/https）").fill(publicUrl);
  await parseForm
    .getByLabel("关联赛道（可选）")
    .selectOption({ label: trackName });
  await parseForm.getByRole("button", { name: "解析并收藏" }).click();
  await expect(parseForm.getByText(/已解析并收藏/)).toBeVisible();
  const parsedItem = page
    .getByTestId("inspiration-item")
    .filter({ hasText: parsedTitlePart });
  await expect(parsedItem).toBeVisible();
  await expect(parsedItem).toContainText("公开链接解析");
  await expect(parsedItem).toContainText("作品参考");
  await expect(parsedItem).toContainText(trackName);

  // 4. 手动添加灵感
  const manualForm = page.getByTestId("manual-inspiration-form");
  await manualForm.getByLabel("标题").fill(manualTitle);
  await manualForm.getByLabel("类型").selectOption("idea");
  await manualForm.getByLabel("平台（可选）").selectOption("wechat");
  await manualForm.getByLabel("摘要（可选）").fill("手动添加的摘要");
  await manualForm.getByLabel("备注（可选）").fill("手动备注");
  await manualForm.getByRole("button", { name: "添加到灵感池" }).click();
  await expect(manualForm.getByText(/已添加到灵感池/)).toBeVisible();
  const manualItem = page.getByTestId("inspiration-item").filter({ hasText: manualTitle });
  await expect(manualItem).toBeVisible();
  await expect(manualItem).toContainText("手动添加");
  await expect(manualItem).toContainText("公众号");

  // 5. 精选与按状态筛选
  await leadPoolItem.getByRole("button", { name: "精选" }).click();
  await expect(leadPoolItem).toHaveAttribute("data-inspiration-status", "shortlisted");
  await page.getByRole("link", { name: "已精选" }).click();
  await expect(page).toHaveURL(/status=shortlisted/);
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: leadTitle }),
  ).toBeVisible();
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: manualTitle }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "全部", exact: true }).click();
  await expect(page).toHaveURL(/\/research$/);

  // 6. 转为内容项目并跳转项目页
  const manualNow = page.getByTestId("inspiration-item").filter({ hasText: manualTitle });
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/),
    manualNow.getByRole("button", { name: "转为内容项目" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: manualTitle, level: 1 })).toBeVisible();
  await expect(page.locator("body")).toContainText("手动添加的摘要");
  await expect(page.locator("body")).toContainText("手动备注");

  // 7. 返回灵感池：状态与关联项目保留，刷新后仍在
  await page.goto("/research");
  const convertedItem = page.getByTestId("inspiration-item").filter({ hasText: manualTitle });
  await expect(convertedItem).toHaveAttribute("data-inspiration-status", "converted");
  await expect(convertedItem.getByRole("link", { name: "查看内容项目" })).toBeVisible();
  await page.reload();
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: manualTitle }),
  ).toHaveAttribute("data-inspiration-status", "converted");

  // 8. 归档与删除
  const leadAfterReload = page.getByTestId("inspiration-item").filter({ hasText: leadTitle });
  await leadAfterReload.getByRole("button", { name: "归档" }).click();
  await expect(leadAfterReload).toHaveAttribute("data-inspiration-status", "archived");
  await page.getByRole("link", { name: "已归档" }).click();
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: leadTitle }),
  ).toBeVisible();
  await page.getByRole("link", { name: "全部", exact: true }).click();

  const parsedNow = page
    .getByTestId("inspiration-item")
    .filter({ hasText: parsedTitlePart });
  await parsedNow.getByRole("button", { name: "删除" }).click();
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: parsedTitlePart }),
  ).toHaveCount(0);

  // 删除赛道不影响灵感池条目
  await page
    .getByTestId("research-track-item")
    .filter({ hasText: trackName })
    .getByRole("button", { name: "删除赛道" })
    .click();
  await expect(
    page.getByTestId("research-track-item").filter({ hasText: trackName }),
  ).toHaveCount(0);
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: leadTitle }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByTestId("inspiration-item").filter({ hasText: manualTitle }),
  ).toHaveAttribute("data-inspiration-status", "converted");
  await assertNoHorizontalOverflow(page);
});
