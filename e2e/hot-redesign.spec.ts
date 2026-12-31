import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

test("赛道热榜：筛选、搜索、排序、角度展开与按角度做成选题", async ({ page }) => {
  await page.goto("/hot");
  await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
  await expect(page.getByTestId("demo-mode-notice")).toContainText("当前为演示数据");
  await expect(page.getByTestId("hot-item")).toHaveCount(16);
  await expect(page.getByRole("status").filter({ hasText: "显示 16 / 16 条热点" })).toBeVisible();

  const hotNav = page.getByRole("navigation", { name: "热点导航" });
  await expect(hotNav.getByRole("link", { name: "选题研究" })).toContainText("2");

  // 默认收藏 2 条对齐原型
  await expect(
    page.getByRole("button", { name: "取消收藏 下班后两小时副业清单" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "取消收藏 图文笔记怎么写出收藏率" }),
  ).toHaveAttribute("aria-pressed", "true");

  // 平台多选
  await page.getByRole("button", { name: "小红书", exact: true }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(11);
  await expect(page.getByRole("status").filter({ hasText: "显示 11 / 16 条热点" })).toBeVisible();
  await page.getByRole("button", { name: "抖音", exact: true }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(13);
  await page.getByRole("button", { name: "全部平台", exact: true }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);

  // 赛道 + 清空筛选
  const categoryGroup = page.getByRole("group", { name: "热榜赛道筛选" });
  await categoryGroup.getByRole("button", { name: /AI 效率/ }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(2);
  await expect(page.getByTestId("hot-item").first()).toContainText("AI 工具做内容");
  await categoryGroup.getByRole("button", { name: /全部/ }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);

  // 标签 + 只看我的赛道
  await page
    .getByRole("group", { name: "热榜标签筛选" })
    .getByRole("button", { name: "#口播" })
    .click();
  await expect(page.getByTestId("hot-item")).toHaveCount(1);
  await page.getByRole("button", { name: "清空筛选", exact: true }).first().click();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);
  await page.getByRole("switch", { name: "只看我的赛道" }).click();
  await expect(page.getByTestId("hot-item")).toHaveCount(10);
  await page.getByRole("switch", { name: "只看我的赛道" }).click();

  // 搜索无结果空态
  const search = page.getByRole("searchbox", { name: "搜赛道话题或标签" });
  await search.fill("完全不存在的话题xyz");
  await expect(page.getByTestId("hot-item")).toHaveCount(0);
  await expect(page.getByText("没有匹配的热点")).toBeVisible();
  await page.getByRole("button", { name: "清空筛选", exact: true }).last().click();
  await expect(page.getByTestId("hot-item")).toHaveCount(16);

  // 排序：上升最快 / 新上榜
  await page.getByRole("button", { name: "上升最快", exact: true }).click();
  await expect(page.getByTestId("hot-item").first()).toContainText("下班后两小时副业清单");
  await page.getByRole("button", { name: "新上榜", exact: true }).click();
  await expect(page.getByTestId("hot-item").nth(1)).toContainText("2027 春节返乡攻略");
  await page.getByRole("button", { name: "综合热度", exact: true }).click();
  await expect(page.getByTestId("hot-item").first()).toContainText("2026 年终总结怎么写才有记忆点");

  // 展开选题角度并用角度做成选题
  const firstItem = page.getByTestId("hot-item").first();
  await firstItem.getByRole("button", { name: "选题角度", exact: true }).click();
  const angles = firstItem.getByTestId("hot-angles");
  await expect(angles).toBeVisible();
  await expect(angles).toContainText("清单体");
  await expect(angles).toContainText("反常识");
  await firstItem.getByRole("button", { name: "收起角度", exact: true }).click();
  await expect(angles).toHaveCount(0);
  await firstItem.getByRole("button", { name: "选题角度", exact: true }).click();

  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/),
    firstItem.getByRole("button", { name: "用这个角度做成选题 →" }).first().click(),
  ]);
  await expect(
    page.getByRole("heading", { name: "2026 年终总结怎么写才有记忆点", level: 1 }),
  ).toBeVisible();
  const body = page.locator("body");
  await expect(body).toContainText("选题角度：清单体");
  await expect(body).toContainText("来源：演示热榜");
  await expect(body).toContainText("模拟数据，非真实榜单");
});

test("平台新闻：分类计数、只看重点、查看原文提示与做成选题", async ({ page }) => {
  await page.goto("/hot/news");
  await expect(page.getByRole("heading", { name: "热点", level: 1 })).toBeVisible();
  await expect(page.getByTestId("news-item")).toHaveCount(8);
  await expect(
    page.getByRole("status").filter({ hasText: "共 8 条平台政策与行业动态" }),
  ).toBeVisible();

  // 分类计数筛选
  await page.getByRole("button", { name: /平台政策/ }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(3);
  await page.getByRole("button", { name: /工具动态/ }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(1);
  await expect(page.getByTestId("news-item")).toContainText("AI 内容工作流从单点生成转向多步骤协作");
  const newsCategoryGroup = page.getByRole("group", { name: "平台新闻分类筛选" });
  await newsCategoryGroup.getByRole("button", { name: /全部/ }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(8);

  // 查看原文只提示演示数据，不伪造外链
  const toolNews = page.getByTestId("news-item").filter({ hasText: "AI 内容工作流从单点生成转向多步骤协作" });
  await toolNews.getByRole("button", { name: "查看原文", exact: true }).click();
  await expect(toolNews.getByRole("status")).toContainText(
    "演示新闻：未接入真实资讯源，暂无原文链接。",
  );
  await expect(toolNews.locator("a")).toHaveCount(0);

  // 只看重点：默认 1 条；标记另一条后 2 条并跨刷新保留
  await page.getByRole("switch", { name: "只看重点" }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(1);
  await expect(page.getByTestId("news-item")).toContainText("多平台被曝调整图文推荐权重");
  await page.getByRole("switch", { name: "只看重点" }).click();

  await toolNews
    .getByRole("button", { name: /标记为重点关注：AI 内容工作流/ })
    .click();
  await expect(
    toolNews.getByRole("button", { name: /取消重点关注：AI 内容工作流/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  const toolNewsReloaded = page
    .getByTestId("news-item")
    .filter({ hasText: "AI 内容工作流从单点生成转向多步骤协作" });
  await expect(
    toolNewsReloaded.getByRole("button", { name: /取消重点关注：AI 内容工作流/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("switch", { name: "只看重点" }).click();
  await expect(page.getByTestId("news-item")).toHaveCount(2);

  // 做成选题
  await newsCategoryGroup.getByRole("button", { name: /全部/ }).click();
  await page.getByRole("switch", { name: "只看重点" }).click();
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/),
    toolNewsReloaded.getByRole("button", { name: "做成选题", exact: true }).click(),
  ]);
  await expect(
    page.getByRole("heading", { name: "AI 内容工作流从单点生成转向多步骤协作", level: 1 }),
  ).toBeVisible();
  const body = page.locator("body");
  await expect(body).toContainText("对创作者的影响：");
  await expect(body).toContainText("演示新闻");
  await expect(body).toContainText("模拟内容，非真实资讯");
});

test("选题研究：收藏话题卡片、空态、跨页同步与做成选题", async ({ page }) => {
  await page.goto("/research");
  await expect(page.getByRole("heading", { name: "选题研究", level: 1 })).toBeVisible();
  const favorites = page.getByTestId("research-favorites");
  await expect(favorites).toBeVisible();
  await expect(favorites).toContainText("已收藏 2 个话题");
  await expect(page.getByTestId("research-favorite-card")).toHaveCount(2);
  await expect(favorites).toContainText("下班后两小时副业清单");

  // 取消收藏并刷新后保留
  await favorites
    .getByRole("button", { name: "取消收藏 下班后两小时副业清单" })
    .click();
  await expect(page.getByTestId("research-favorite-card")).toHaveCount(1);
  await expect(
    page.getByRole("navigation", { name: "热点导航" }).getByRole("link", { name: "选题研究" }),
  ).toContainText("1");
  await page.reload();
  await expect(page.getByTestId("research-favorite-card")).toHaveCount(1);

  // 全部取消 → 空态 → 去热榜看看
  await favorites
    .getByRole("button", { name: "取消收藏 图文笔记怎么写出收藏率" })
    .click();
  await expect(page.getByTestId("research-favorites-empty")).toContainText("还没有收藏的话题");
  await page.getByRole("link", { name: "去热榜看看" }).click();
  await expect(page).toHaveURL(/\/hot$/);
  const firstItem = page.getByTestId("hot-item").first();
  await firstItem.getByRole("button", { name: "收藏 2026 年终总结怎么写才有记忆点" }).click();
  await expect(
    firstItem.getByRole("button", { name: "取消收藏 2026 年终总结怎么写才有记忆点" }),
  ).toBeVisible();

  // 返回选题研究看到收藏并做成选题
  await page
    .getByRole("navigation", { name: "热点导航" })
    .getByRole("link", { name: "选题研究" })
    .click();
  await expect(page).toHaveURL(/\/research$/);
  const cards = page.getByTestId("research-favorite-card");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("2026 年终总结怎么写才有记忆点");
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/),
    cards.getByRole("button", { name: "做成选题", exact: true }).click(),
  ]);
  await expect(
    page.getByRole("heading", { name: "2026 年终总结怎么写才有记忆点", level: 1 }),
  ).toBeVisible();
  await expect(page.locator("body")).toContainText("来源：演示热榜");
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("热点三页在手机宽度无横向滚动且关键操作可用", async ({ page }) => {
    for (const path of ["/hot", "/hot/news", "/research"]) {
      await page.goto(path);
      await expect(page.locator("main, [role='main']").first()).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }
    await page.goto("/hot");
    const firstItem = page.getByTestId("hot-item").first();
    await firstItem.getByRole("button", { name: "选题角度", exact: true }).click();
    await expect(firstItem.getByTestId("hot-angles")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
