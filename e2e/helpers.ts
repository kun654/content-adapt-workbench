import { expect, type Locator, type Page } from "@playwright/test";
import { E2E_BASE_URL } from "./config";

/** E2E 开发服务器默认进入演示空间；真实数据用例需显式切到我的数据空间。 */
export async function useRealSpace(page: Page) {
  await page.context().addCookies([
    { name: "workbench-space-mode", value: "real", url: E2E_BASE_URL },
  ]);
}

export async function createProject(page: Page, title: string, body: string) {
  await page.goto("/projects/new");
  await page.getByLabel("作品标题").fill(title);
  await page.getByLabel("作品正文或口播稿").fill(body);
  await page.getByRole("button", { name: /下一步：选择平台/ }).click();
  await expect(page.getByRole("heading", { name: "各平台内容" })).toBeVisible();
  const response = await page.request.get("/api/projects");
  const payload = (await response.json()) as {
    projects: Array<{ id: string; title: string }>;
  };
  const project = payload.projects.find((item) => item.title === title);
  expect(project).toBeTruthy();
  await page.goto(`/projects/${project!.id}`);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

export async function openVariantsStep(page: Page) {
  await page.getByTestId("project-step-nav").getByRole("link", { name: "各平台内容" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/variants/);
}

export async function generateSelectedVariants(page: Page, buttonName = "批量生成所选内容") {
  await page.getByRole("button", { name: buttonName }).click();
  await expect(page.getByRole("status")).toContainText("已为");
}


export async function selectOnlyPlatform(
  scope: Page | Locator,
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

export async function assertNoHorizontalOverflow(page: Page) {
  const result = await page.evaluate(() => {
    const width = window.innerWidth;
    const offenders: string[] = [];
    for (const element of Array.from(document.querySelectorAll("body *"))) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && (rect.right > width + 1 || rect.left < -1)) {
        offenders.push(
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} [${Math.round(rect.left)},${Math.round(rect.right)}]`,
        );
        if (offenders.length >= 6) break;
      }
    }
    return { overflow: document.documentElement.scrollWidth > width, offenders };
  });
  expect(result.overflow, result.offenders.join("\n")).toBe(false);
}

/** 日期与时间拆成两个输入框的字段组，按日期时间字段的 legend 填写。 */
export async function fillDateTime(
  scope: Page | Locator,
  legend: string,
  value: string,
): Promise<void> {
  const [date = "", time = ""] = value.split("T");
  const group = scope.getByRole("group", { name: legend });
  await group.getByLabel("日期").fill(date);
  await group.getByLabel("时间").fill(time.slice(0, 5));
}

export function uniqueTitle(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
