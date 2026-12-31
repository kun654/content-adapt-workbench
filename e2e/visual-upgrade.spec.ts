import { expect, test, type Page } from "@playwright/test";
import {
  assertNoHorizontalOverflow,
  createProject,
  fillDateTime,
  uniqueTitle,
  useRealSpace,
} from "./helpers";

const SHANGHAI_TZ = "Asia/Shanghai";

function shanghaiDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

async function cssColor(page: Page, variable: string): Promise<string> {
  return page.evaluate((varName) => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = `var(${varName})`;
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, variable);
}

async function readNumberText(page: Page, testId: string): Promise<number> {
  const locator = page.getByTestId(testId);
  if ((await locator.count()) === 0) return 0;
  const text = (await locator.first().textContent()) ?? "";
  const cleaned = text.replace(/,/g, "").replace(/[^\d.-]/g, "");
  return cleaned ? Number(cleaned) : 0;
}

async function readTargetNumber(page: Page, testId: string): Promise<number> {
  const locator = page.getByTestId(testId);
  if ((await locator.count()) === 0) return 0;
  const raw = (await locator.locator("..").getAttribute("data-target")) ?? "";
  const cleaned = raw.replace(/,/g, "").replace(/[^\d.-]/g, "");
  return cleaned ? Number(cleaned) : 0;
}

test("内容页当前项目主卡 + 3 个关键数字，项目列表与日历排期项含缩略图、平台色点与状态点", async ({
  page,
}) => {
  const title = uniqueTitle("视觉主卡项目");
  await createProject(page, title, "用于验证当前项目主卡、缩略图与平台色点。");

  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page.getByRole("heading", { name: "小红书版本" })).toBeVisible();
  await page.getByRole("button", { name: "从主稿初始化" }).click();
  await page.getByLabel("标题候选 1").fill("视觉主卡标题一");
  await page.getByLabel("标题候选 2").fill("视觉主卡标题二");
  await page.getByLabel("标题候选 3").fill("视觉主卡标题三");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  const futureDayKey = shanghaiDateKey(addDays(new Date(), 4));
  await page.getByTestId("project-step-nav").getByRole("link", { name: "排期" }).click();
  await page.getByLabel("发布平台").selectOption("xiaohongshu");
  await fillDateTime(page, "计划发布时间", `${futureDayKey}T10:30`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();

  const tokenColor = await cssColor(page, "--platform-xiaohongshu");

  await page.goto("/workspace");
  const card = page.getByTestId("current-project-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText(title);
  await expect(card.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  await expect(card.getByRole("button", { name: /项目状态：计划中/ })).toBeVisible();
  const cardDot = card.getByRole("img", { name: "小红书" }).first();
  await expect(cardDot).toBeVisible();
  expect(await cardDot.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
    tokenColor,
  );
  await expect(card).toContainText("下次排期");
  for (const testId of [
    "current-project-week-count",
    "current-project-pending-count",
    "current-project-reminder-count",
  ]) {
    await expect(card.getByTestId(testId)).toHaveText(/^\d+$/);
  }
  await expect(card.locator("dt")).toHaveText(["本周发布", "待发布", "待处理提醒"]);

  const list = page.getByRole("list", { name: "内容项目列表" });
  const item = list.getByRole("article", { name: title });
  await expect(item).toBeVisible();
  await expect(item.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  await expect(item.getByRole("img", { name: "小红书" }).first()).toBeVisible();
  await expect(item).toContainText(`下次排期`);

  await page.goto(`/calendar?date=${futureDayKey}`);
  const dateCell = page.getByRole("button", { name: `选择日期 ${futureDayKey}` });
  const gridEntry = dateCell.getByTestId(/^calendar-entry-/).filter({ hasText: title });
  await expect(gridEntry).toBeVisible();
  await expect(gridEntry).toContainText("10:30");
  await expect(gridEntry).toContainText("小红书");
  await expect(gridEntry.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  const calendarDot = gridEntry.getByRole("img", { name: "小红书" });
  await expect(calendarDot).toBeVisible();
  expect(await calendarDot.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
    tokenColor,
  );

  const drawer = page.getByTestId("calendar-drawer");
  const drawerEntry = drawer.getByRole("listitem").filter({ hasText: title });
  await expect(drawerEntry).toBeVisible();
  await expect(drawerEntry.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  await expect(drawerEntry).toContainText("小红书");
  await expect(drawerEntry).toContainText("计划中");
});

test("数据页演示模式按序展示 KPI、占比条、堆叠趋势、数据结论、平台对比表与内容矩阵，且无假数据建议区块", async ({
  page,
}) => {
  await page.goto("/data");
  await expect(page.getByTestId("demo-mode-notice")).toHaveCount(1);
  await expect(page.getByTestId("demo-overview")).toBeVisible();
  await expect(page.getByTestId("real-data-overview")).toHaveCount(0);
  await expect(page.getByText("运营提示")).toHaveCount(0);
  await expect(page.getByText("演示建议")).toHaveCount(0);

  const kpiRow = page.getByTestId("data-kpi-row");
  await expect(kpiRow).toBeVisible();
  await expect(kpiRow.locator("article")).toHaveCount(4);
  for (const key of ["fans", "views", "engagement", "posts"]) {
    const kpiCard = page.getByTestId(`kpi-card-${key}`);
    await expect(kpiCard).toBeVisible();
    for (const range of ["today", "week", "month"]) {
      await expect(page.getByTestId(`kpi-delta-${key}-${range}`)).toHaveText(
        /^(0|[+-]\d[\d.,]*(%|pp)?)$/,
      );
    }
  }
  await expect(kpiRow).toContainText("粉丝总量");
  await expect(kpiRow).toContainText("播放 / 阅读总量");
  await expect(kpiRow).toContainText("互动率");
  await expect(kpiRow).toContainText("发布数");

  const shareBar = page.getByTestId("platform-share-bar");
  await expect(shareBar).toBeVisible();
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`platform-share-segment-${platform}`)).toBeVisible();
    await expect(page.getByTestId(`platform-share-${platform}`)).toContainText(/\d+\.\d%/);
  }
  const xhsSegment = page.getByTestId("platform-share-segment-xiaohongshu");
  expect(
    await xhsSegment.evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe(await cssColor(page, "--platform-xiaohongshu"));

  const trendChart = page.getByTestId("platform-trend-chart");
  await expect(trendChart).toBeVisible();
  await expect(trendChart).toHaveAttribute("aria-label", /近 7 天/);
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`trend-legend-${platform}`)).toContainText(/\d+\.\d%/);
  }
  await page.getByRole("link", { name: "近 30 天" }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(page.getByTestId("platform-trend-chart")).toHaveAttribute("aria-label", /近 30 天/);
  await page.getByRole("link", { name: "近 7 天" }).click();
  await expect(page).toHaveURL(/range=7/);
  await expect(page.getByTestId("platform-trend-chart")).toHaveAttribute("aria-label", /近 7 天/);
  await page.getByTestId("platform-trend-chart").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("platform-trend-chart")).toHaveAttribute("aria-label", /合计/);
  await page.keyboard.press("Escape");

  const conclusions = page.getByTestId("data-conclusions");
  await expect(conclusions).toBeVisible();
  const conclusionItems = conclusions.locator("li");
  const conclusionCount = await conclusionItems.count();
  expect(conclusionCount).toBeGreaterThanOrEqual(3);
  expect(conclusionCount).toBeLessThanOrEqual(4);
  expect(await conclusions.locator("strong").count()).toBeGreaterThanOrEqual(3);
  await expect(conclusions).toContainText("涨粉最多的是");
  await expect(conclusions).toContainText("互动率最高的是");

  const compareTable = page.getByTestId("platform-compare-table");
  await expect(compareTable).toBeVisible();
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`demo-platform-row-${platform}`)).toBeVisible();
    await expect(page.getByTestId(`demo-platform-share-${platform}`)).toContainText(/\d+\.\d%/);
  }
  await expect(compareTable.getByRole("img", { name: "小红书 播放趋势" })).toBeVisible();
  await page.getByTestId("platform-compare-toggle-xiaohongshu").click();
  const profile = page.getByTestId("platform-profile-xiaohongshu");
  await expect(profile).toBeVisible();
  await expect(profile).toContainText("年龄分布");
  await expect(profile).toContainText("城市分布");
  await page.getByTestId("platform-compare-toggle-xiaohongshu").click();
  await expect(page.getByTestId("platform-profile-xiaohongshu")).toHaveCount(0);

  const matrix = page.getByTestId("content-matrix");
  await expect(matrix).toBeVisible();
  await expect(page.getByTestId("content-matrix-table")).toBeVisible();
  await expect(page.getByTestId("matrix-cell-0-xiaohongshu")).toBeVisible();
  await expect(page.getByTestId("matrix-total-0")).not.toHaveText("");
  await expect(page.getByTestId("matrix-rate-0")).toContainText("%");
  await page.getByTestId("content-matrix-toggle-list").click();
  await expect(page.getByTestId("content-matrix-table")).toHaveCount(0);
  await expect(page.getByTestId("content-matrix-list")).toBeVisible();
  await expect(page.getByTestId("matrix-list-row-0")).toBeVisible();
  await page.getByTestId("content-matrix-toggle-matrix").click();
  await expect(page.getByTestId("content-matrix-table")).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test("数据页真实模式复用同一布局，展示真实流量、暂无粉丝画像且不混入演示数据", async ({
  page,
}) => {
  await useRealSpace(page);
  const platforms = ["xiaohongshu", "wechat", "douyin", "shipinhao"] as const;
  const baselineViews: Record<string, number> = {};
  const baselineInteractions: Record<string, number> = {};

  await page.goto("/data");
  for (const platform of platforms) {
    baselineViews[platform] = await readNumberText(page, `traffic-views-${platform}`);
    baselineInteractions[platform] = await readNumberText(page, `traffic-interactions-${platform}`);
  }
  const baselineFollowers = await readTargetNumber(page, "dashboard-total-followers");
  const baselineHasData = (await page.getByTestId("data-kpi-row").count()) > 0;

  const todayKey = shanghaiDateKey(new Date());
  const titleA = uniqueTitle("真实作品A");
  const titleB = uniqueTitle("真实作品B");
  await page.goto("/settings/data");
  const csvText = [
    "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题",
    `${todayKey},小红书,1000,50,10,5,20,${titleA}`,
    `${todayKey},抖音,500,10,2,1,10,${titleB}`,
  ].join("\n");
  await page.getByTestId("csv-file-input").setInputFiles({
    name: "visual-upgrade-real.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csvText, "utf8"),
  });
  await expect(page.getByTestId("csv-valid-rows")).toContainText("2");
  await page.getByTestId("csv-import-button").click();
  await expect(page.getByTestId("csv-import-message")).toContainText("已导入 2 条有效记录");

  const expectedViews: Record<string, number> = {
    xiaohongshu: baselineViews.xiaohongshu + 1000,
    wechat: baselineViews.wechat,
    douyin: baselineViews.douyin + 500,
    shipinhao: baselineViews.shipinhao,
  };
  const totalViews = Object.values(expectedViews).reduce((sum, value) => sum + value, 0);
  const totalInteractions =
    Object.values(baselineInteractions).reduce((sum, value) => sum + value, 0) + 65 + 13;
  const expectedFollowers = baselineFollowers + 30;
  const expectedEngagement = `${((totalInteractions / totalViews) * 100).toFixed(1)}%`;
  const shareOf = (platform: string) =>
    `${((expectedViews[platform] / totalViews) * 100).toFixed(1)}%`;

  await page.goto("/data");
  await expect(page.getByTestId("real-data-overview")).toBeVisible();
  await expect(page.getByTestId("demo-overview")).toHaveCount(0);
  await expect(page.getByTestId("demo-mode-notice")).toHaveCount(0);
  await expect(page.getByTestId("data-kpi-row")).toBeVisible();
  await expect(page.getByTestId("kpi-card-fans")).toContainText("粉丝净增");
  await expect(page.getByTestId("dashboard-total-followers").locator("..")).toHaveAttribute(
    "data-target",
    String(expectedFollowers),
  );
  await expect(page.getByTestId("dashboard-total-views").locator("..")).toHaveAttribute(
    "data-target",
    totalViews.toLocaleString("en-US"),
  );
  await expect(page.getByTestId("dashboard-engagement-rate").locator("..")).toHaveAttribute(
    "data-target",
    expectedEngagement,
  );
  await expect(page.getByTestId("kpi-delta-views-week")).toHaveText(/^[+-]\d/);

  await expect(page.getByTestId("platform-share-bar")).toBeVisible();
  await expect(page.getByTestId("platform-share-xiaohongshu")).toContainText(shareOf("xiaohongshu"));
  await expect(page.getByTestId("platform-share-douyin")).toContainText(shareOf("douyin"));

  const trendChart = page.getByTestId("platform-trend-chart");
  await expect(trendChart).toBeVisible();
  await page.getByRole("link", { name: "近 30 天" }).click();
  await expect(page.getByTestId("platform-trend-chart")).toBeVisible();
  await page.getByRole("link", { name: "近 7 天" }).click();

  const conclusions = page.getByTestId("data-conclusions");
  const conclusionCount = await conclusions.locator("li").count();
  if (baselineHasData) {
    expect(conclusionCount).toBeGreaterThan(0);
  } else {
    expect(conclusionCount).toBeGreaterThanOrEqual(3);
    await expect(conclusions).toContainText("近 7 天涨粉最多的是");
    await expect(conclusions).toContainText("互动率最高的是");
  }
  await expect(conclusions).toContainText("小红书");
  await expect(conclusions).not.toContainText("+239");

  await expect(page.getByTestId("platform-compare-table")).toBeVisible();
  await expect(page.getByTestId("traffic-views-xiaohongshu")).toHaveText(
    expectedViews.xiaohongshu.toLocaleString("en-US"),
  );
  await expect(page.getByTestId("traffic-views-douyin")).toHaveText(
    expectedViews.douyin.toLocaleString("en-US"),
  );
  await expect(page.getByTestId("traffic-source-xiaohongshu")).toContainText("CSV");
  await expect(page.getByRole("img", { name: "小红书 播放趋势" })).toBeVisible();
  await page.getByTestId("platform-compare-toggle-douyin").click();
  const profile = page.getByTestId("platform-profile-douyin");
  await expect(profile).toBeVisible();
  await expect(profile).toContainText("暂无粉丝画像数据");

  await expect(page.getByTestId("content-matrix")).toBeVisible();
  const matrixRows = page.getByTestId("content-matrix-table").locator("tbody tr");
  const rowA = matrixRows.filter({ hasText: titleA });
  await expect(rowA).toHaveCount(1);
  await expect(rowA).toContainText("1,000");
  await expect(rowA).toContainText("6.5%");
  const rowB = matrixRows.filter({ hasText: titleB });
  await expect(rowB).toHaveCount(1);
  await expect(rowB).toContainText("500");
  await expect(rowB).toContainText("2.6%");
  await page.getByTestId("content-matrix-toggle-list").click();
  await expect(page.getByTestId("content-matrix-list")).toBeVisible();
  await expect(page.getByTestId("content-matrix-list")).toContainText(titleA);

  await expect(page.getByTestId("demo-kpi-fans")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("128,460");
  await assertNoHorizontalOverflow(page);
});

test.describe("多宽度逐页检查", () => {
  const widths = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ];
  const pages = [
    { path: "/workspace", name: "workspace" },
    { path: "/calendar", name: "calendar" },
    { path: "/data", name: "data" },
    { path: "/hot", name: "hot" },
    { path: "/settings/model", name: "settings-model" },
  ];

  test("1440 / 1280 / 390 逐页无横向滚动、无竖排文字，并输出截图", async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const viewport of widths) {
      await page.setViewportSize(viewport);
      for (const target of pages) {
        await page.goto(target.path);
        await expect(page.locator("main, [role='main']").first()).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(
          overflow,
          `${viewport.width}px 宽度下 ${target.path} 出现横向滚动`,
        ).toBe(false);
        const vertical = await page.evaluate(() => {
          const badWritingMode: string[] = [];
          const squeezedText: string[] = [];
          for (const element of Array.from(document.querySelectorAll("body *"))) {
            const style = getComputedStyle(element);
            if (style.writingMode && style.writingMode.startsWith("vertical")) {
              const rect = element.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                badWritingMode.push(element.tagName);
              }
            }
          }
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            const text = (node.textContent ?? "").trim();
            if (text.length < 2) continue;
            const parent = node.parentElement;
            if (!parent) continue;
            const style = getComputedStyle(parent);
            if (style.visibility === "hidden" || style.display === "none") continue;
            const rect = parent.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (
              rect.height > rect.width * 2.5 &&
              rect.width < 28 &&
              style.whiteSpace !== "nowrap"
            ) {
              squeezedText.push(text.slice(0, 12));
            }
          }
          return { badWritingMode, squeezedText };
        });
        expect(
          vertical.badWritingMode,
          `${viewport.width}px 宽度下 ${target.path} 存在竖排 writing-mode`,
        ).toEqual([]);
        expect(
          vertical.squeezedText,
          `${viewport.width}px 宽度下 ${target.path} 存在被挤成竖排的文字`,
        ).toEqual([]);
        await page.screenshot({
          path: testInfo.outputPath(`${viewport.width}-${target.name}.png`),
          fullPage: true,
        });
      }
    }
  });
});
