import { expect, test, type APIRequestContext } from "@playwright/test";
import { E2E_FAKE_CONNECTOR_URL } from "./config";
import { assertNoHorizontalOverflow } from "./helpers";

async function setFakeControl(
  request: APIRequestContext,
  data: Record<string, unknown>,
) {
  const response = await request.post(`${E2E_FAKE_CONNECTOR_URL}/__control`, { data });
  expect(response.ok()).toBe(true);
}

test("设置页生成配对码、假连接器配对、同步写入数据、登录过期中文提示持久化并撤销令牌", async ({
  page,
  request,
}) => {
  await setFakeControl(request, { reset: true });

  await page.goto("/settings/connections");
  await expect(page.getByTestId("connector-status")).toHaveText("连接器运行中");
  await expect(page.getByTestId("connector-offline-note")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "平台", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`platform-state-${platform}`)).toHaveText("未连接");
    await expect(page.getByTestId(`adapter-version-${platform}`)).toHaveText("v1.1.0");
    await expect(page.getByTestId(`verified-at-${platform}`)).toContainText("未实测核对");
  }

  await page.getByRole("button", { name: "生成配对码" }).click();
  const pairingCode = (await page.getByTestId("pairing-code").textContent())?.trim() ?? "";
  expect(pairingCode).toMatch(/^[0-9A-F]{8}$/);

  const pairResponse = await request.post(`${E2E_FAKE_CONNECTOR_URL}/pair`, {
    data: { code: pairingCode },
  });
  expect(pairResponse.ok()).toBe(true);

  await page.reload();
  await expect(page.getByTestId(/^token-row-/)).toHaveCount(1);
  await expect(page.getByText("有效").first()).toBeVisible();
  for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"]) {
    await expect(page.getByTestId(`platform-state-${platform}`)).toHaveText("已连接");
  }

  await page
    .getByTestId("platform-card-xiaohongshu")
    .getByRole("button", { name: "打开登录" })
    .click();
  await expect(page.getByTestId("open-login-message-xiaohongshu")).toContainText(
    "本机连接器浏览器打开",
  );
  const fakeState = (await (
    await request.get(`${E2E_FAKE_CONNECTOR_URL}/__control`)
  ).json()) as { openedLogins: string[] };
  expect(fakeState.openedLogins).toContain("xiaohongshu");

  await page
    .getByTestId("platform-card-xiaohongshu")
    .getByRole("button", { name: "立即同步" })
    .click();
  await expect(page.getByTestId("sync-message-xiaohongshu")).toContainText(
    "同步完成：写入 2 条流量记录。",
  );
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("已连接");
  await expect(page.getByText("小红书同步样例作品一")).toBeVisible();
  await expect(page.getByText("小红书同步样例作品二")).toBeVisible();
  await expect(page.getByText(/适配器 v1\.1\.0/)).toBeVisible();
  await expect(page.getByTestId("platform-card-xiaohongshu")).not.toContainText(
    "尚无成功同步记录",
  );
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(1);
  await expect(page.getByTestId(/^traffic-record-/)).toHaveCount(2);

  await setFakeControl(request, { platform: "douyin", mode: "login_required" });
  await page
    .getByTestId("platform-card-douyin")
    .getByRole("button", { name: "立即同步" })
    .click();
  await expect(page.getByTestId("sync-message-douyin")).toContainText("需重新登录");
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("登录过期");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("手动扫码/登录");
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("已连接");
  await expect(page.getByText("小红书同步样例作品一")).toBeVisible();
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(2);
  await expect(page.getByTestId(/^traffic-record-/)).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("failure-reason-douyin")).toContainText("登录过期");
  await expect(page.getByText("小红书同步样例作品一")).toBeVisible();
  await expect(page.getByTestId(/^sync-batch-/)).toHaveCount(2);

  // 平台禁用/启用：连接器持久化、禁用后按钮禁用、刷新仍保持
  const douyinCard = page.getByTestId("platform-card-douyin");
  await douyinCard.getByTestId("platform-toggle-douyin").click();
  await expect(page.getByTestId("platform-toggle-message-douyin")).toContainText("已禁用");
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("已禁用");
  await expect(douyinCard.getByRole("button", { name: "打开登录" })).toBeDisabled();
  await expect(douyinCard.getByRole("button", { name: "立即同步" })).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("已禁用");
  await expect(page.getByTestId("platform-toggle-douyin")).toHaveText("启用");
  await page.getByTestId("platform-toggle-douyin").click();
  await expect(page.getByTestId("platform-toggle-message-douyin")).toContainText("已启用");
  await expect(page.getByTestId("platform-state-douyin")).toHaveText("需重新登录");
  await expect(page.getByTestId("platform-toggle-douyin")).toHaveText("禁用");

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.getByRole("button", { name: "撤销令牌" }).click();
  await expect(page.getByText("已撤销").first()).toBeVisible();
  await expect(page.getByText(/访问令牌已撤销/)).toBeVisible();
  await expect(page.getByText("令牌已撤销，需重新配对")).toBeVisible();
  await expect(page.getByTestId("platform-state-xiaohongshu")).toHaveText("未连接");

  const wechatCard = page.getByTestId("platform-card-wechat");
  await expect(wechatCard.getByRole("button", { name: "立即同步" })).toBeDisabled();
  await expect(wechatCard).toContainText("请先生成配对码并完成连接器配对");
});
