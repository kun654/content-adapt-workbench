import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E_FAKE_CONNECTOR_URL } from "./config";
import { assertNoHorizontalOverflow } from "./helpers";

async function setFakeControl(
  request: APIRequestContext,
  data: Record<string, unknown>,
) {
  const response = await request.post(`${E2E_FAKE_CONNECTOR_URL}/__control`, { data });
  expect(response.ok()).toBe(true);
}

async function openAdvanced(page: Page) {
  const details = page.getByTestId("connector-advanced");
  await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
}

test("设置页生成配对码、假连接器配对、同步写入数据、登录过期中文提示持久化并撤销令牌", async ({
  page,
  request,
}) => {
  await setFakeControl(request, { reset: true });

  await page.goto("/settings/connections");
  await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "平台与同步", level: 2 })).toBeVisible();
  await expect(page.getByTestId("connector-status")).toHaveText("连接器运行中");
  await expect(page.getByTestId("connector-offline-note")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "平台与同步", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`platform-state-${platform}`)).toHaveText("未连接");
  }

  await openAdvanced(page);
  await page.getByRole("button", { name: "生成配对码" }).click();
  const pairingCode = (await page.getByTestId("pairing-code").textContent())?.trim() ?? "";
  expect(pairingCode).toMatch(/^[0-9A-F]{8}$/);

  const pairResponse = await request.post(`${E2E_FAKE_CONNECTOR_URL}/pair`, {
    data: { code: pairingCode },
  });
  expect(pairResponse.ok()).toBe(true);

  await page.reload();
  await openAdvanced(page);
  await expect(page.getByTestId(/^token-row-/)).toHaveCount(1);
  await expect(page.getByText("有效").first()).toBeVisible();
  await expect(page.getByTestId("connector-status")).toHaveText("连接器运行中");
  await expect(page.getByText(/^已配对 ·/)).toBeVisible();
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`platform-state-${platform}`)).toHaveText("已连接");
  }

  const xhsRow = page.getByTestId("platform-card-xiaohongshu");
  await xhsRow.getByRole("button", { name: "打开登录" }).click();
  await expect(
    xhsRow.getByRole("status").filter({ hasText: "本机连接器浏览器打开" }),
  ).toBeVisible();
  const fakeState = (await (
    await request.get(`${E2E_FAKE_CONNECTOR_URL}/__control`)
  ).json()) as { openedLogins: string[] };
  expect(fakeState.openedLogins).toContain("xiaohongshu");

  await xhsRow.getByRole("button", { name: "立即同步" }).click();
  await expect(
    xhsRow.getByRole("status").filter({ hasText: "同步完成：写入 2 条流量记录。" }),
  ).toBeVisible();
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("已连接");
  await expect(page.getByTestId("connector-advanced")).toContainText("小红书同步样例作品一");
  await expect(page.getByTestId("connector-advanced")).toContainText("小红书同步样例作品二");
  await expect(page.getByTestId("connector-advanced")).toContainText("来源：连接器");
  await expect(xhsRow).not.toContainText("尚无成功同步记录");
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(1);
  await expect(page.getByTestId(/^traffic-record-/)).toHaveCount(2);

  await setFakeControl(request, { platform: "douyin", mode: "login_required" });
  const douyinRow = page.getByTestId("platform-card-douyin");
  await douyinRow.getByRole("button", { name: "立即同步" }).click();
  await expect(
    douyinRow.getByRole("alert").filter({ hasText: "需重新登录" }),
  ).toBeVisible();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("登录过期");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("手动扫码/登录");
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("已连接");
  await expect(page.getByTestId("connector-advanced")).toContainText("小红书同步样例作品一");
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(2);
  await expect(page.getByTestId(/^traffic-record-/)).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("登录过期");
  await openAdvanced(page);
  await expect(page.getByTestId("connector-advanced")).toContainText("小红书同步样例作品一");
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(2);

  // 平台禁用/启用：连接器持久化、禁用后按钮禁用、刷新仍保持
  const douyinCard = page.getByTestId("platform-card-douyin");
  await douyinCard.getByTestId("platform-toggle-douyin").click();
  await expect(
    douyinCard.getByRole("status").filter({ hasText: "已禁用" }),
  ).toBeVisible();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("已禁用");
  await expect(douyinCard.getByRole("button", { name: "打开登录" })).toBeDisabled();
  await expect(douyinCard.getByRole("button", { name: "立即同步" })).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("已禁用");
  await expect(page.getByTestId("platform-toggle-douyin")).toHaveText("启用");
  await page.getByTestId("platform-toggle-douyin").click();
  await expect(
    douyinCard.getByRole("status").filter({ hasText: "已启用" }),
  ).toBeVisible();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("platform-toggle-douyin")).toHaveText("禁用");

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await openAdvanced(page);
  await page.getByRole("button", { name: "撤销令牌" }).click();
  await expect(page.getByTestId(/^token-status-/).first()).toHaveText("已撤销");
  await expect(page.getByText(/访问令牌已撤销/)).toBeVisible();
  await expect(page.getByText(/需重新配对/)).toBeVisible();
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("未连接");

  const wechatCard = page.getByTestId("platform-card-wechat");
  await expect(wechatCard.getByRole("button", { name: "立即同步" })).toBeDisabled();
  await expect(page.getByText("请先确认风险告知并完成配对，再登录与同步平台。")).toBeVisible();
});
