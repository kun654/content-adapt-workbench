import { expect, test, type Page } from "@playwright/test";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

const SHANGHAI_TZ = "Asia/Shanghai";

function shanghaiParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
  };
}

function shanghaiDateKey(date: Date): string {
  const parts = shanghaiParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function shanghaiInputValue(date: Date): string {
  const parts = shanghaiParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function shanghaiLocalInput(dateKey: string, time: string): string {
  return `${dateKey}T${time}`;
}

function expectedDateTime(dateKey: string, time: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return `${year}年${month}月${day}日 ${time}`;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function receiptRegion(page: Page, platformName: string) {
  return page.getByRole("region", { name: `${platformName} 回执` });
}

test("项目加入日历，日历月/周视图可见；填写回执发布链接并更新项目状态，刷新后仍在且回执可回退", async ({
  page,
}) => {
  const title = uniqueTitle("日历回执项目");
  await createProject(page, title, "用于验证日历、回执与库存状态的母稿。");
  const projectUrl = page.url();

  const futureDate = addDays(new Date(), 5);
  const futureDayKey = shanghaiDateKey(futureDate);
  const scheduleInput = shanghaiLocalInput(futureDayKey, "10:30");
  const scheduleTimeText = expectedDateTime(futureDayKey, "10:30");

  await page.getByLabel("发布平台").selectOption("xiaohongshu");
  await page.getByLabel("计划发布时间").fill(scheduleInput);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已加入发布日历。" })).toBeVisible();

  const scheduleList = page.getByRole("list", { name: "排期列表" });
  const projectEntry = scheduleList.getByRole("listitem").filter({ hasText: title });
  await expect(projectEntry).toContainText("小红书");
  await expect(projectEntry).toContainText("待发布");
  await expect(projectEntry).toContainText(`计划时间：${scheduleTimeText}`);

  await projectEntry.getByRole("link", { name: "在日历查看" }).click();
  await expect(page).toHaveURL(new RegExp(`/calendar\\?date=${futureDayKey}$`));

  const aside = page.getByRole("complementary", { name: "选中日期详情" });
  const selectedEntry = aside.getByRole("listitem").filter({ hasText: title });
  await expect(selectedEntry).toContainText("小红书");
  await expect(selectedEntry).toContainText("待发布");
  await expect(selectedEntry).toContainText(`计划时间：${scheduleTimeText}`);
  await expect(
    page.getByRole("link", { name: `选择日期 ${futureDayKey}` }),
  ).toHaveAttribute("aria-current", "date");
  await expect(
    page.getByRole("link", { name: new RegExp(`10:30\\s+${escapeRegex(title)}`) }).first(),
  ).toBeVisible();

  const viewGroup = page.getByRole("group", { name: "日历视图" });
  await viewGroup.getByRole("link", { name: "周视图" }).click();
  await expect(page).toHaveURL(new RegExp(`view=week.*date=${futureDayKey}`));
  await expect(viewGroup.getByRole("link", { name: "周视图" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("link", { name: `选择日期 ${futureDayKey}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "选中日期详情" }).getByText(title),
  ).toBeVisible();

  await viewGroup.getByRole("link", { name: "月视图" }).click();
  await expect(page).toHaveURL(new RegExp(`view=month.*date=${futureDayKey}`));
  await expect(viewGroup.getByRole("link", { name: "月视图" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.goto(projectUrl);
  const xhsReceipt = receiptRegion(page, "小红书");
  const link = "https://www.xiaohongshu.com/explore/e2e-calendar-receipt";

  await xhsReceipt.getByLabel("回执状态").selectOption("published");
  await xhsReceipt.getByLabel("发布时间（可选）").fill(shanghaiLocalInput(futureDayKey, "11:00"));
  await xhsReceipt.getByLabel("发布链接（可选）").fill("javascript:alert(1)");
  await xhsReceipt.getByRole("button", { name: "保存回执" }).click();
  await expect(
    xhsReceipt.getByText("发布链接必须是 http/https 开头的有效 URL"),
  ).toBeVisible();

  await xhsReceipt.getByLabel("发布链接（可选）").fill(link);
  await xhsReceipt.getByRole("button", { name: "保存回执" }).click();
  await expect(xhsReceipt.getByRole("status").filter({ hasText: "回执已保存。" })).toBeVisible();
  await expect(xhsReceipt.getByLabel("回执状态")).toHaveValue("published");
  await expect(xhsReceipt.getByRole("link", { name: link })).toBeVisible();
  await expect(xhsReceipt.getByText("来源：手动")).toBeVisible();
  await expect(xhsReceipt.getByText(/发布时间：/)).toBeVisible();

  const refreshedScheduleList = page.getByRole("list", { name: "排期列表" });
  await expect(
    refreshedScheduleList.getByRole("listitem").filter({ hasText: title }),
  ).toContainText("已发布");

  await page.getByLabel("项目状态").selectOption("published");
  await page.getByRole("button", { name: "更新状态" }).click();
  await expect(page.getByText("状态：已发布")).toBeVisible();
  await expect(page.getByText("项目状态已更新。")).toBeVisible();

  await page.getByRole("link", { name: "← 返回工作台" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  const projectCard = page.getByRole("article", { name: title });
  await expect(projectCard.getByText("状态：已发布")).toBeVisible();
  await expect(projectCard.getByLabel("项目状态")).toHaveValue("published");

  await page.reload();
  await expect(projectCard.getByText("状态：已发布")).toBeVisible();

  await page.goto(projectUrl);
  const persistedReceipt = receiptRegion(page, "小红书");
  await expect(persistedReceipt.getByRole("link", { name: link })).toBeVisible();
  await expect(persistedReceipt.getByText("来源：手动")).toBeVisible();

  await persistedReceipt.getByLabel("回执状态").selectOption("pending");
  await persistedReceipt.getByRole("button", { name: "保存回执" }).click();
  await expect(
    persistedReceipt.getByRole("status").filter({ hasText: "回执已保存。" }),
  ).toBeVisible();
  await expect(persistedReceipt.getByLabel("回执状态")).toHaveValue("pending");
  await expect(persistedReceipt.getByRole("link", { name: link })).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "排期列表" }).getByRole("listitem").filter({ hasText: title }),
  ).toContainText("待发布");
  await expect(page.getByText("状态：已发布")).toBeVisible();
});

test("首页显示逾期与 24 小时内提醒，可快捷标记已发布；日历页可新建、改期和删除排期", async ({
  page,
}) => {
  const title = uniqueTitle("发布提醒项目");
  await createProject(page, title, "用于验证站内提醒与日历排期管理的母稿。");
  const projectUrl = page.url();

  const overdueDate = addHours(new Date(), -2);
  const upcomingDate = addHours(new Date(), 6);
  const overdueInput = shanghaiInputValue(overdueDate);
  const upcomingInput = shanghaiInputValue(upcomingDate);

  await page.getByLabel("发布平台").selectOption("douyin");
  await page.getByLabel("计划发布时间").fill(overdueInput);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(page.getByText("已加入发布日历。")).toBeVisible();

  await page.getByLabel("发布平台").selectOption("shipinhao");
  await page.getByLabel("计划发布时间").fill(upcomingInput);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  const scheduleList = page.getByRole("list", { name: "排期列表" });
  await expect(scheduleList.getByRole("listitem").filter({ hasText: title })).toHaveCount(2);

  await page.goto("/workspace");
  const reminders = page.getByRole("region", { name: "发布提醒" });
  const overdueItem = reminders
    .locator("li")
    .filter({ hasText: title })
    .filter({ hasText: "已逾期" });
  const upcomingItem = reminders
    .locator("li")
    .filter({ hasText: title })
    .filter({ hasText: "24 小时内" });
  await expect(overdueItem).toContainText("抖音");
  await expect(overdueItem).toContainText("回执：待发布");
  await expect(upcomingItem).toContainText("视频号");
  await expect(upcomingItem).toContainText("回执：待发布");

  await overdueItem.getByRole("button", { name: "标记已发布" }).click();
  await expect(overdueItem).toHaveCount(0);
  await expect(upcomingItem).toBeVisible();

  await page.goto(projectUrl);
  const douyinReceipt = receiptRegion(page, "抖音");
  await expect(douyinReceipt.getByLabel("回执状态")).toHaveValue("published");
  await expect(douyinReceipt.getByText("来源：手动")).toBeVisible();
  await expect(douyinReceipt.getByText(/发布时间：/)).toBeVisible();
  await expect(
    page.getByRole("list", { name: "排期列表" }).getByRole("listitem").filter({ hasText: "抖音" }),
  ).toContainText("已发布");
  await expect(page.getByText("状态：草稿")).toBeVisible();

  const farFuture = addDays(new Date(), 10);
  const farDayKey = shanghaiDateKey(farFuture);
  const createInput = shanghaiLocalInput(farDayKey, "09:00");
  const updateInput = shanghaiLocalInput(farDayKey, "18:45");

  await page.goto(`/calendar?date=${farDayKey}&view=month`);
  await page.getByLabel("内容项目").selectOption({ label: title });
  await page.getByLabel("发布平台").selectOption("wechat");
  await page.getByLabel("计划发布时间").fill(createInput);
  await page.getByRole("button", { name: "新建排期" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已加入发布日历。" })).toBeVisible();

  const calendarAside = page.getByRole("complementary", { name: "选中日期详情" });
  const wechatEntry = calendarAside.getByRole("listitem").filter({ hasText: "公众号" });
  await expect(wechatEntry).toContainText(title);
  await expect(wechatEntry).toContainText("待发布");
  await expect(wechatEntry).toContainText(
    `计划时间：${expectedDateTime(farDayKey, "09:00")}`,
  );
  await expect(
    page.getByRole("link", { name: new RegExp(`09:00\\s+${escapeRegex(title)}`) }).first(),
  ).toBeVisible();

  await wechatEntry.getByLabel("修改排期时间").fill(updateInput);
  await wechatEntry.getByRole("button", { name: "保存排期" }).click();
  await expect(calendarAside.getByText("排期已更新。")).toBeVisible();
  await expect(
    calendarAside.getByText(`计划时间：${expectedDateTime(farDayKey, "18:45")}`),
  ).toBeVisible();

  await wechatEntry.getByRole("button", { name: "删除排期" }).click();
  await expect(calendarAside.getByText("这一天还没有排期。")).toBeVisible();
  await expect(calendarAside.getByText(title)).toHaveCount(0);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("日历页、项目详情页与工作台在手机宽度下无横向溢出", async ({ page }) => {
    const title = uniqueTitle("手机日历项目");
    await createProject(page, title, "手机端排期与回执表单排版检查。");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const futureDate = addDays(new Date(), 3);
    const futureDayKey = shanghaiDateKey(futureDate);
    await page.getByLabel("发布平台").selectOption("xiaohongshu");
    await page.getByLabel("计划发布时间").fill(shanghaiLocalInput(futureDayKey, "10:30"));
    await page.getByRole("button", { name: "加入发布日历" }).click();
    await expect(page.getByText("已加入发布日历。")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto(`/calendar?date=${futureDayKey}`);
    await expect(page.getByRole("heading", { name: "发布日历" })).toBeVisible();
    const agenda = page.getByRole("region", { name: "发布议程" });
    await expect(agenda).toBeVisible();
    await expect(agenda.getByRole("heading", { name: "发布议程" })).toBeVisible();
    await expect(agenda.getByText(title)).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "选中日期详情" }).getByText(title),
    ).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto("/workspace");
    await expect(page.getByRole("heading", { name: "发布", level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
