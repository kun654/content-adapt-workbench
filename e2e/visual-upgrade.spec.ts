import { expect, test, type Page } from "@playwright/test";
import {
  assertNoHorizontalOverflow,
  createProject,
  fillDateTime,
  selectOnlyPlatform,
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

test("内容列表项与日历排期项含缩略图、平台标识与状态", async ({ page }) => {
  const title = uniqueTitle("视觉列表项目");
  await createProject(page, title, "用于验证内容列表与日历排期的视觉标识。");

  await page.getByTestId("project-step-nav").getByRole("link", { name: "各平台内容" }).click();
  await page.getByRole("tab", { name: /小红书/ }).click();
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await page.locator("#editor-title-xiaohongshu").fill("视觉标题");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  const futureDayKey = shanghaiDateKey(addDays(new Date(), 4));
  await page.getByTestId("project-step-nav").getByRole("link", { name: "时间与发布" }).click();
  await selectOnlyPlatform(page, "小红书");
  await fillDateTime(page, "计划发布时间", `${futureDayKey}T10:30`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();

  await page.goto("/workspace");
  const item = page.getByRole("article", { name: title });
  await expect(item).toBeVisible();
  await expect(item.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  await expect(item).toContainText("小红书");
  await expect(item).toContainText("自动发布");
  await expect(item).toContainText("待发布");

  await page.goto(`/calendar?date=${futureDayKey}`);
  const dateCell = page.getByRole("button", { name: `选择日期 ${futureDayKey}` });
  const gridEntry = dateCell.getByTestId(/^calendar-entry-/).filter({ hasText: title });
  await expect(gridEntry).toBeVisible();
  await expect(gridEntry).toContainText("10:30");
  await expect(gridEntry).toContainText("小红书");
  await expect(gridEntry).toContainText("自动");
  await expect(gridEntry.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();

  const agendaEntry = page
    .getByTestId("calendar-agenda")
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(agendaEntry).toBeVisible();
  await expect(agendaEntry.getByRole("img", { name: `${title} 缩略图` })).toBeVisible();
  await expect(agendaEntry).toContainText("小红书");
  await expect(agendaEntry).toContainText("待发布");
  await expect(agendaEntry).toContainText("自动");
});

test("数据页演示模式展示趋势大卡、指标卡、平台翻牌卡与数据结论，且不展示内容表现 Top 5", async ({
  page,
}) => {
  await page.goto("/data");
  await expect(page.getByTestId("demo-mode-notice")).toHaveCount(1);
  await expect(page.getByTestId("demo-overview")).toBeVisible();
  await expect(page.getByTestId("real-data-overview")).toHaveCount(0);
  await expect(page.getByText("运营提示")).toHaveCount(0);
  await expect(page.getByText("演示建议")).toHaveCount(0);

  const overview = page.getByTestId("demo-overview");
  for (const id of ["fans", "views", "engagement", "posts"]) {
    await expect(page.getByTestId(`demo-kpi-card-${id}`)).toBeVisible();
  }
  await expect(overview).toContainText("全平台粉丝总量");
  await expect(overview).toContainText("播放 / 阅读总量");
  await expect(overview).toContainText("互动率");
  await expect(overview).toContainText("发布内容");

  await expect(page.getByTestId("demo-platform-cards")).toBeVisible();
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    const card = page.getByTestId(`demo-platform-card-${platform}`);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-flipped", "false");
    await expect(page.getByTestId(`demo-platform-share-${platform}`)).toContainText(/\d+\.\d%/);
    await expect(page.getByTestId(`demo-platform-views-${platform}`)).not.toHaveText("");
  }
  const xhsCard = page.getByTestId("demo-platform-card-xiaohongshu");
  await xhsCard.click();
  await expect(xhsCard).toHaveAttribute("data-flipped", "true");
  await expect(page.getByTestId("demo-platform-profile-xiaohongshu")).toContainText("年龄分布");
  await expect(page.getByTestId("demo-platform-profile-xiaohongshu")).toContainText("城市 Top 4");
  await xhsCard.click();
  await expect(xhsCard).toHaveAttribute("data-flipped", "false");

  await expect(page.getByTestId("demo-top-content-views")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "内容表现 Top 5" })).toHaveCount(0);
  const demoConclusions = page.getByTestId("data-conclusions");
  await expect(demoConclusions).toBeVisible();
  await expect(demoConclusions).toContainText("近 7 天涨粉最多的是");
  await page.getByRole("link", { name: "近 30 天" }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(page.getByTestId("demo-kpi-card-fans")).toBeVisible();
  await page.getByRole("link", { name: "近 7 天" }).click();
  await expect(page).toHaveURL(/range=7/);
  await assertNoHorizontalOverflow(page);
});

test("数据页真实模式展示真实流量、平台翻牌卡与数据结论，且不混入演示数据", async ({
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
  const baselineHasData = (await page.getByTestId("real-kpi-card-fans").count()) > 0;

  const todayKey = shanghaiDateKey(new Date());
  const titleA = uniqueTitle("真实作品A");
  const titleB = uniqueTitle("真实作品B");
  await page.goto("/settings/data");
  const csvText = [
    "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题",
    `${todayKey},小红书,80000,50,10,5,20,${titleA}`,
    `${todayKey},抖音,60000,10,2,1,10,${titleB}`,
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
    xiaohongshu: baselineViews.xiaohongshu + 80000,
    wechat: baselineViews.wechat,
    douyin: baselineViews.douyin + 60000,
    shipinhao: baselineViews.shipinhao,
  };
  const totalViews = Object.values(expectedViews).reduce((sum, value) => sum + value, 0);
  const totalInteractions =
    Object.values(baselineInteractions).reduce((sum, value) => sum + value, 0) + 65 + 13;
  const expectedFollowers = baselineFollowers + 30;
  const expectedEngagement = `${((totalInteractions / totalViews) * 100).toFixed(1)}%`;

  await page.goto("/data");
  await expect(page.getByTestId("real-data-overview")).toBeVisible();
  await expect(page.getByTestId("demo-overview")).toHaveCount(0);
  await expect(page.getByTestId("demo-mode-notice")).toHaveCount(0);
  if (baselineHasData) {
    await expect(page.getByTestId("real-kpi-card-fans")).toBeVisible();
    await expect(page.getByTestId("real-kpi-card-views")).toBeVisible();
  }
  await expect
    .poll(() => readTargetNumber(page, "dashboard-total-views"))
    .toBe(totalViews);
  await expect
    .poll(() => readTargetNumber(page, "dashboard-total-followers"))
    .toBe(expectedFollowers);
  await expect(page.getByTestId("real-data-overview")).toContainText(expectedEngagement);

  await expect(page.getByTestId("dashboard-traffic-xiaohongshu")).toBeVisible();
  await expect
    .poll(() => readNumberText(page, "traffic-views-xiaohongshu"))
    .toBe(expectedViews.xiaohongshu);
  await expect
    .poll(() => readNumberText(page, "traffic-views-douyin"))
    .toBe(expectedViews.douyin);
  await expect(page.getByTestId("traffic-source-xiaohongshu")).toContainText("CSV");
  await expect(page.getByTestId("traffic-time-xiaohongshu")).toContainText(todayKey);

  await expect(page.getByTestId("real-platform-cards")).toBeVisible();
  const realXhsCard = page.getByTestId("real-platform-card-xiaohongshu");
  await expect(realXhsCard).toBeVisible();
  await expect(realXhsCard).toHaveAttribute("data-flipped", "false");
  await realXhsCard.getByRole("button").first().click();
  await expect(realXhsCard).toHaveAttribute("data-flipped", "true");
  await expect(page.getByTestId("real-platform-profile-xiaohongshu")).toContainText(
    "暂无粉丝画像数据",
  );
  await realXhsCard.getByRole("button").last().click();
  await expect(realXhsCard).toHaveAttribute("data-flipped", "false");
  await expect(page.getByTestId("data-conclusions")).toBeVisible();
  await expect(page.getByRole("heading", { name: "内容表现 Top 5" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Top 5 内容" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "平台对比" })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(titleA);

  await page.getByRole("link", { name: "近 30 天" }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(page.getByTestId("real-data-overview")).toBeVisible();
  await page.getByRole("link", { name: "近 7 天" }).click();
  await expect(page).toHaveURL(/range=7/);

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
        const layout = await page.evaluate(() => {
          const width = window.innerWidth;
          const offenders: string[] = [];
          for (const element of Array.from(document.querySelectorAll("body *"))) {
            if (element.closest(".overflow-x-auto")) continue;
            const rect = element.getBoundingClientRect();
            if (rect.width > 0 && (rect.right > width + 1 || rect.left < -1)) {
              offenders.push(
                `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} [${Math.round(rect.left)},${Math.round(rect.right)}]`,
              );
              if (offenders.length >= 12) break;
            }
          }
          return {
            overflow: document.documentElement.scrollWidth > width,
            offenders: [
              `inner=${width} docScroll=${document.documentElement.scrollWidth} bodyScroll=${document.body.scrollWidth}`,
              ...offenders,
            ],
          };
        });
        expect(
          layout.overflow,
          `${viewport.width}px 宽度下 ${target.path} 出现横向滚动：\n${layout.offenders.join("\n")}`,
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
