import { expect, test, type Page } from "@playwright/test";
import {
  assertNoHorizontalOverflow,
  createProject,
  fillDateTime,
  openVariantsStep,
  uniqueTitle,
} from "./helpers";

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

function receiptRegion(page: Page, platformName: string) {
  return page.getByRole("region", { name: `${platformName} 发布结果` });
}

async function openStep(page: Page, step: "时间与发布" | "发布结果") {
  await page.getByTestId("project-step-nav").getByRole("link", { name: step }).click();
}

async function initVariant(page: Page, platformName: string, platformId: string) {
  await openVariantsStep(page);
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await page.getByRole("tab", { name: new RegExp(platformName) }).click();
  await page.locator(`#editor-title-${platformId}`).fill(`${platformName}标题`);
  await page.locator(`#editor-body-${platformId}`).fill(`${platformName}正文内容`);
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();
}

async function selectOnlyPlatform(
  scope: Page | ReturnType<Page["getByTestId"]>,
  platformName: string,
) {
  const group = scope.getByRole("group", { name: "发布平台" });
  for (const name of ["小红书", "公众号", "抖音", "视频号"]) {
    const box = group.getByRole("checkbox", { name: new RegExp(name) });
    if (name === platformName) {
      if (!(await box.isChecked())) await box.check();
    } else if (await box.isChecked()) {
      await box.uncheck();
    }
  }
}

test("自动化面板可持久化开关并立即检查", async ({ page }) => {
  await page.goto("/calendar");
  const panel = page.getByTestId("automation-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("automation-enabled-count")).toContainText("已启用 3 项");

  const precheck = panel.getByRole("switch", { name: "发布前检查" });
  await expect(precheck).toBeChecked();
  await precheck.uncheck();
  await expect(panel.getByRole("status")).toContainText("自动化设置已保存");
  await page.reload();
  await expect(page.getByTestId("automation-panel").getByRole("switch", { name: "发布前检查" })).not.toBeChecked();
  await page.getByTestId("automation-panel").getByRole("switch", { name: "发布前检查" }).check();
  await expect(page.getByTestId("automation-panel").getByRole("status")).toContainText(
    "自动化设置已保存",
  );

  const master = page.getByTestId("automation-panel").getByRole("switch", { name: "自动化总开关" });
  await master.uncheck();
  await expect(page.getByTestId("automation-panel").getByRole("status")).toContainText(
    "自动化设置已保存",
  );
  await page.reload();
  await expect(
    page.getByTestId("automation-panel").getByRole("switch", { name: "自动化总开关" }),
  ).not.toBeChecked();
  await page.getByTestId("automation-panel").getByRole("switch", { name: "自动化总开关" }).check();
  await expect(page.getByTestId("automation-panel").getByRole("status")).toContainText(
    "自动化设置已保存",
  );

  await page.getByTestId("automation-panel").getByRole("button", { name: "立即检查" }).click();
  await expect(page.getByTestId("automation-panel").getByRole("status")).toBeVisible();
});

test("项目加入日历，日历议程/月周视图可见；填写发布结果并更新项目状态，刷新后仍在且发布结果可回退", async ({
  page,
}) => {
  const title = uniqueTitle("日历发布会结果项目");
  await createProject(page, title, "用于验证日历、发布结果与库存状态的作品正文。");
  const projectUrl = page.url();
  await initVariant(page, "小红书", "xiaohongshu");

  const futureDate = addDays(new Date(), 5);
  const futureDayKey = shanghaiDateKey(futureDate);
  const scheduleInput = shanghaiLocalInput(futureDayKey, "10:30");
  const scheduleTimeText = expectedDateTime(futureDayKey, "10:30");

  await openStep(page, "时间与发布");
  await selectOnlyPlatform(page, "小红书");
  await fillDateTime(page, "计划发布时间", scheduleInput);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已加入发布日历。" })).toBeVisible();

  const scheduleList = page.getByRole("list", { name: "排期列表" });
  const projectEntry = scheduleList.getByRole("listitem").filter({ hasText: title });
  await expect(projectEntry).toContainText("小红书");
  await expect(projectEntry).toContainText("计划中");
  await expect(projectEntry).toContainText(`计划时间：${scheduleTimeText}`);

  await projectEntry.getByRole("link", { name: "在日历查看" }).click();
  await expect(page).toHaveURL(new RegExp(`/calendar\\?date=${futureDayKey}$`));
  await expect(page.getByTestId("calendar-drawer")).toHaveCount(0);

  const agenda = page.getByTestId("calendar-agenda");
  const agendaEntry = agenda.getByRole("listitem").filter({ hasText: title });
  await expect(agendaEntry).toContainText("小红书");
  await expect(agendaEntry).toContainText("10:30");
  await expect(agendaEntry).toContainText("待发布");
  await expect(agendaEntry).toContainText("自动");

  const dateCell = page.getByRole("button", { name: `选择日期 ${futureDayKey}` });
  await expect(dateCell).toHaveAttribute("aria-current", "date");
  const gridEntry = dateCell.getByTestId(/^calendar-entry-/).filter({ hasText: title });
  await expect(gridEntry).toBeVisible();
  await expect(gridEntry).toContainText("10:30");
  await expect(gridEntry).toContainText("小红书");
  await expect(gridEntry).toContainText("自动");

  const viewGroup = page.getByRole("group", { name: "日历视图" });
  await viewGroup.getByRole("link", { name: "周视图" }).click();
  await expect(page).toHaveURL(new RegExp(`view=week.*date=${futureDayKey}`));
  await expect(viewGroup.getByRole("link", { name: "周视图" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("button", { name: `选择日期 ${futureDayKey}` })).toBeVisible();
  await expect(
    page.getByTestId("calendar-agenda").getByRole("listitem").filter({ hasText: title }),
  ).toBeVisible();

  await viewGroup.getByRole("link", { name: "月视图" }).click();
  await expect(page).toHaveURL(new RegExp(`view=month.*date=${futureDayKey}`));
  await expect(viewGroup.getByRole("link", { name: "月视图" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.goto(`${projectUrl}?step=result`);
  const xhsReceipt = receiptRegion(page, "小红书");
  const link = "https://www.xiaohongshu.com/explore/e2e-calendar-receipt";

  await xhsReceipt.getByLabel("发布状态").selectOption("published");
  await fillDateTime(xhsReceipt, "发布时间（可选）", shanghaiLocalInput(futureDayKey, "11:00"));
  await xhsReceipt.getByLabel("发布链接（可选）").fill("javascript:alert(1)");
  await xhsReceipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    xhsReceipt.getByText("发布链接必须是 http/https 开头的有效 URL"),
  ).toBeVisible();

  await xhsReceipt.getByLabel("发布链接（可选）").fill(link);
  await xhsReceipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    xhsReceipt.getByRole("status").filter({ hasText: "发布结果已保存。" }),
  ).toBeVisible();
  await expect(xhsReceipt.getByLabel("发布状态")).toHaveValue("published");
  await expect(xhsReceipt.getByRole("link", { name: link })).toBeVisible();
  await expect(xhsReceipt.getByText("来源：手动")).toBeVisible();
  await expect(xhsReceipt.getByText(/发布时间：/)).toBeVisible();

  await page.goto(`${projectUrl}?step=schedule`);
  await expect(
    page
      .getByRole("list", { name: "排期列表" })
      .getByRole("listitem")
      .filter({ hasText: title }),
  ).toContainText("已发布");

  await page.goto(projectUrl);
  const statusPill = page.getByTestId("project-status-pill");
  await statusPill.getByRole("button", { name: /项目状态：计划中/ }).click();
  const statusMenu = page.getByRole("menu", { name: "选择项目状态" });
  await statusMenu.getByRole("menuitemradio", { name: "已发布" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "项目状态已更新。" }),
  ).toBeAttached();
  await expect(
    statusPill.getByRole("button", { name: /项目状态：已发布/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "← 返回内容" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  const projectCard = page.getByRole("article", { name: title });
  await expect(projectCard).toContainText("已发布");

  await page.reload();
  await expect(projectCard).toContainText("已发布");

  await page.goto(`${projectUrl}?step=result`);
  const persistedReceipt = receiptRegion(page, "小红书");
  await expect(persistedReceipt.getByRole("link", { name: link })).toBeVisible();
  await expect(persistedReceipt.getByText("来源：手动")).toBeVisible();

  await persistedReceipt.getByLabel("发布状态").selectOption("pending");
  await persistedReceipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    persistedReceipt.getByRole("status").filter({ hasText: "发布结果已保存。" }),
  ).toBeVisible();
  await expect(persistedReceipt.getByLabel("发布状态")).toHaveValue("pending");
  await expect(persistedReceipt.getByRole("link", { name: link })).toHaveCount(0);

  await page.goto(`${projectUrl}?step=schedule`);
  await expect(
    page
      .getByRole("list", { name: "排期列表" })
      .getByRole("listitem")
      .filter({ hasText: title }),
  ).toContainText("计划中");
  await page.goto(projectUrl);
  await expect(
    page.getByTestId("project-status-pill").getByRole("button", { name: /项目状态：已发布/ }),
  ).toBeVisible();
});

test("首页显示逾期与 24 小时内提醒，可快捷标记已发布；日历抽屉可新建排期，项目里可改期和删除排期", async ({
  page,
}) => {
  const title = uniqueTitle("发布提醒项目");
  await createProject(page, title, "用于验证站内提醒与日历排期管理的作品正文。");
  const projectUrl = page.url();
  await initVariant(page, "抖音", "douyin");

  const overdueDate = addHours(new Date(), -2);
  const upcomingDate = addHours(new Date(), 6);
  const overdueInput = shanghaiInputValue(overdueDate);
  const upcomingInput = shanghaiInputValue(upcomingDate);

  await openStep(page, "时间与发布");
  await selectOnlyPlatform(page, "抖音");
  await fillDateTime(page, "计划发布时间", overdueInput);
  await page.getByRole("checkbox", { name: /到点自动发布/ }).uncheck();
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(page.getByText("已加入发布日历。")).toBeVisible();

  await selectOnlyPlatform(page, "视频号");
  await fillDateTime(page, "计划发布时间", upcomingInput);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  const scheduleList = page.getByRole("list", { name: "排期列表" });
  await expect(scheduleList.getByRole("listitem").filter({ hasText: title })).toHaveCount(2);

  await page.goto("/workspace");
  const reminders = page.getByRole("region", { name: "发布提醒" });
  const overdueItem = reminders.getByText("已逾期", { exact: true }).locator("..");
  const upcomingItem = reminders.getByText("24 小时内", { exact: true }).locator("..");
  await expect(overdueItem).toContainText(title);
  await expect(overdueItem).toContainText("抖音");
  await expect(overdueItem).toContainText("发布状态：待发布");
  await expect(upcomingItem).toContainText(title);
  await expect(upcomingItem).toContainText("视频号");
  await expect(upcomingItem).toContainText("发布状态：待发布");

  await overdueItem.getByRole("button", { name: "标记已发布" }).click();
  await expect(reminders.getByText("已逾期", { exact: true })).toHaveCount(0);
  await expect(upcomingItem).toBeVisible();

  await page.goto(`${projectUrl}?step=result`);
  const douyinReceipt = receiptRegion(page, "抖音");
  await expect(douyinReceipt.getByLabel("发布状态")).toHaveValue("published");
  await expect(douyinReceipt.getByText("来源：手动")).toBeVisible();
  await expect(douyinReceipt.getByText(/发布时间：/)).toBeVisible();
  await page.goto(`${projectUrl}?step=schedule`);
  await expect(
    page
      .getByRole("list", { name: "排期列表" })
      .getByRole("listitem")
      .filter({ hasText: "抖音" }),
  ).toContainText("已发布");
  await page.goto(projectUrl);
  await expect(
    page.getByTestId("project-status-pill").getByRole("button", { name: /项目状态：计划中/ }),
  ).toBeVisible();

  const farFuture = addDays(new Date(), 10);
  const farDayKey = shanghaiDateKey(farFuture);
  const createInput = shanghaiLocalInput(farDayKey, "09:00");
  const updateInput = shanghaiLocalInput(farDayKey, "18:45");

  await page.goto(`/calendar?date=${farDayKey}&view=month`);
  // 点击日期只切换议程，不自动打开抽屉
  await page.getByRole("button", { name: `选择日期 ${farDayKey}` }).click();
  await expect(page.getByTestId("calendar-drawer")).toHaveCount(0);
  await page.getByTestId("calendar-new-button").click();
  const drawer = page.getByTestId("calendar-drawer");
  await expect(drawer).toBeVisible();
  await drawer.getByLabel("作品", { exact: true }).selectOption({ label: title });
  await selectOnlyPlatform(drawer, "公众号");
  await fillDateTime(drawer, "计划发布时间", createInput);
  await drawer.getByRole("button", { name: "加入日历" }).click();
  await expect(page.getByTestId("calendar-drawer")).toHaveCount(0);

  const agendaEntry = page
    .getByTestId("calendar-agenda")
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(agendaEntry).toContainText("公众号");
  await expect(agendaEntry).toContainText("09:00");
  await expect(agendaEntry).toContainText("自动");
  const gridCell = page.getByRole("button", { name: `选择日期 ${farDayKey}` });
  const gridEntry = gridCell.getByTestId(/^calendar-entry-/).filter({ hasText: title });
  await expect(gridEntry).toContainText("09:00");

  await page.goto(`${projectUrl}?step=schedule`);
  const list = page.getByRole("list", { name: "排期列表" });
  const wechatEntry = list.getByRole("listitem").filter({ hasText: "公众号" });
  await expect(wechatEntry).toContainText(`计划时间：${expectedDateTime(farDayKey, "09:00")}`);
  await fillDateTime(wechatEntry, "修改排期时间", updateInput);
  await wechatEntry.getByRole("button", { name: "保存排期" }).click();
  await expect(wechatEntry.getByText("排期已更新。")).toBeVisible();
  await expect(wechatEntry).toContainText(`计划时间：${expectedDateTime(farDayKey, "18:45")}`);

  await wechatEntry.getByRole("button", { name: "删除排期" }).click();
  await expect(list.getByRole("listitem").filter({ hasText: "公众号" })).toHaveCount(0);
  await page.goto(`/calendar?date=${farDayKey}`);
  await expect(page.getByTestId("calendar-drawer")).toHaveCount(0);
  await expect(
    page.getByTestId("calendar-agenda").getByRole("listitem").filter({ hasText: title }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: `选择日期 ${farDayKey}` }),
  ).not.toContainText(title);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("日历页、项目详情页与工作台在手机宽度下无横向溢出", async ({ page }) => {
    const title = uniqueTitle("手机日历项目");
    await createProject(page, title, "手机端排期与发布结果表单排版检查。");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const futureDate = addDays(new Date(), 3);
    const futureDayKey = shanghaiDateKey(futureDate);
    await openStep(page, "时间与发布");
    await selectOnlyPlatform(page, "小红书");
    await fillDateTime(page, "计划发布时间", shanghaiLocalInput(futureDayKey, "10:30"));
    await page.getByRole("button", { name: "加入发布日历" }).click();
    await expect(page.getByText("已加入发布日历。")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.goto(`/calendar?date=${futureDayKey}`);
    await expect(page.getByRole("heading", { name: "日历", level: 1 })).toBeVisible();
    await expect(page.getByTestId("calendar-agenda")).toContainText(title);
    await expect(page.getByTestId("automation-panel")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByTestId("calendar-new-button").click();
    await expect(page.getByTestId("calendar-drawer")).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "关闭抽屉" }).click();

    await page.goto("/workspace");
    await expect(page.getByRole("heading", { name: "内容", level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
