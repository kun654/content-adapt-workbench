import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E_FAKE_CONNECTOR_URL } from "./config";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function setFakeControl(
  request: APIRequestContext,
  data: Record<string, unknown>,
) {
  const response = await request.post(`${E2E_FAKE_CONNECTOR_URL}/__control`, { data });
  expect(response.ok()).toBe(true);
}

async function fakeControl(request: APIRequestContext) {
  const response = await request.get(`${E2E_FAKE_CONNECTOR_URL}/__control`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as {
    paired: boolean;
    lastPrefill: {
      platform?: string;
      projectId?: string;
      fields?: Record<string, unknown>;
      assets?: Array<Record<string, unknown>>;
    } | null;
    lastDetection: {
      platform?: string;
      projectId?: string;
      title?: string;
      link?: string | null;
      windowStart?: string;
      windowEnd?: string;
    } | null;
  };
}

async function pairFakeConnector(page: Page, request: APIRequestContext) {
  await page.goto("/settings/connections");
  await page.getByTestId("connector-advanced").locator("summary").click();
  await page.getByRole("button", { name: "生成配对码" }).click();
  const pairingCode = (await page.getByTestId("pairing-code").textContent())?.trim() ?? "";
  expect(pairingCode).toMatch(/^[0-9A-F]{8}$/);
  const pairResponse = await request.post(`${E2E_FAKE_CONNECTOR_URL}/pair`, {
    data: { code: pairingCode },
  });
  expect(pairResponse.ok()).toBe(true);
}

async function toggleCheckboxAndWait(
  page: Page,
  container: ReturnType<Page["getByTestId"]>,
  checkboxName: string,
) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().includes("/projects/"),
  );
  await container.getByRole("checkbox", { name: checkboxName }).click();
  await responsePromise;
  await page.waitForTimeout(300);
}

test("发布辅助 A 可复制字段并持久化核对清单，连接器预填成功/失败回退，检测回执唯一命中才写入", async ({
  page,
  request,
}) => {
  await setFakeControl(request, { reset: true });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

  const title = uniqueTitle("发布辅助");
  const masterBody = "第一，早睡。\n第二，少看手机。";
  await createProject(page, title, masterBody);

  await page.getByTestId("project-step-nav").getByRole("link", { name: "各平台内容" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/variants$/);
  const projectId = page.url().match(/projects\/([0-9a-f-]{36})\/variants/)![1];
  const projectUrl = `/projects/${projectId}`;

  await page.getByRole("tab", { name: /小红书/ }).click();
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await page.locator("#editor-title-xiaohongshu").fill("发布辅助标题一");
  await page.locator("#editor-body-xiaohongshu").fill("小红书正文：先早睡。");
  await page.locator("#editor-tags-xiaohongshu").fill("早起, 效率, 自律");
  await page.locator("#editor-intro-xiaohongshu").fill("小红书简介");
  await page.locator("#editor-cover-xiaohongshu").fill("早起封面");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  await page.goto(`${projectUrl}?step=master`);
  await page
    .getByLabel("上传图片或视频素材")
    .setInputFiles({ name: "cover-a.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByText("已上传 cover-a.png")).toBeVisible();

  await page.goto(`${projectUrl}?step=result`);
  await page.getByTestId("publish-assist-fold").locator("summary").click();
  const xhs = page.getByTestId("publish-assist-xiaohongshu");
  await expect(xhs).toBeVisible();
  await expect(xhs.getByTestId("go-publish-xiaohongshu")).toHaveAttribute(
    "href",
    "https://creator.xiaohongshu.com/publish/publish",
  );
  await expect(xhs.getByRole("link", { name: "去发布" })).toBeVisible();
  await expect(xhs).toContainText("需手动完成：位置、合集、原创声明、发布时间");

  // 发布辅助 A：逐字段复制与已复制状态。
  const titleItem = xhs.getByTestId("copy-item-xiaohongshu-title");
  await expect(titleItem).toContainText("发布辅助标题一");
  await expect(xhs.getByTestId("copy-item-xiaohongshu-tags")).toContainText("早起, 效率, 自律");
  await expect(xhs.getByTestId("copy-item-xiaohongshu-assets")).toContainText("1. cover-a.png");
  await titleItem.getByRole("button", { name: "复制选定标题" }).click();
  await expect(titleItem.getByText("已复制", { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("发布辅助标题一");

  // 核对清单与逐字段勾选持久化，重置后清空。
  await toggleCheckboxAndWait(page, titleItem, "已复制到平台发布页");
  await toggleCheckboxAndWait(
    page,
    xhs.getByTestId("checklist-xiaohongshu-fields-complete"),
    "已核对标题、正文、标签、简介与封面文案完整",
  );
  await page.reload();
  await page.getByTestId("publish-assist-fold").locator("summary").click();
  await expect(xhs.getByTestId("copy-item-xiaohongshu-title").getByRole("checkbox")).toBeChecked();
  await expect(
    xhs.getByTestId("checklist-xiaohongshu-fields-complete").getByRole("checkbox"),
  ).toBeChecked();

  const resetResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().includes("/projects/"),
  );
  await xhs.getByRole("button", { name: "重置核对清单" }).click();
  await resetResponse;
  await expect(xhs.getByTestId("copy-item-xiaohongshu-title").getByRole("checkbox")).not.toBeChecked();
  await expect(
    xhs.getByTestId("checklist-xiaohongshu-fields-complete").getByRole("checkbox"),
  ).not.toBeChecked();
  await page.reload();
  await page.getByTestId("publish-assist-fold").locator("summary").click();
  await expect(xhs.getByTestId("copy-item-xiaohongshu-title").getByRole("checkbox")).not.toBeChecked();

  // 连接器未配对：预填失败并回退发布辅助 A，去发布与复制引导仍可用。
  await xhs.getByRole("button", { name: "打开发布页并预填" }).click();
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText("预填未完成");
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText("尚未配对");
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText(
    "已回退到逐字段复制方式",
  );
  await expect(xhs.getByTestId("go-publish-xiaohongshu")).toBeVisible();

  await pairFakeConnector(page, request);
  await page.goto(`${projectUrl}?step=result`);
  await page.getByTestId("publish-assist-fold").locator("summary").click();

  // 预填成功：请求中提示、逐字段结果、需手动项、适配器版本与未实测核对说明。
  await setFakeControl(request, { platform: "xiaohongshu", prefillDelayMs: 800 });
  await xhs.getByRole("button", { name: "打开发布页并预填" }).click();
  await expect(xhs.getByTestId("prefill-pending-xiaohongshu")).toBeVisible();
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText(
    "已预填，请检查并手动发布",
    { timeout: 20_000 },
  );
  for (const key of ["title", "body", "tags", "intro", "coverText", "assets"]) {
    await expect(xhs.getByTestId(`prefill-field-xiaohongshu-${key}`)).toContainText("已填");
  }
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText("连接器不会点击发布或提交");
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText(
    "需手动完成：位置、合集、原创声明、发布时间",
  );
  await expect(xhs.getByTestId("prefill-adapter-xiaohongshu")).toContainText("v1.1.0");
  await expect(xhs.getByTestId("prefill-adapter-xiaohongshu")).toContainText("未实测核对");

  const prefillState = await fakeControl(request);
  expect(prefillState.lastPrefill?.platform).toBe("xiaohongshu");
  expect(prefillState.lastPrefill?.projectId).toBe(projectId);
  expect(prefillState.lastPrefill?.fields?.title).toBe("发布辅助标题一");
  expect(prefillState.lastPrefill?.fields?.body).toBe("小红书正文：先早睡。");
  expect(prefillState.lastPrefill?.fields?.tags).toEqual(["早起", "效率", "自律"]);
  expect(prefillState.lastPrefill?.fields?.intro).toBe("小红书简介");
  expect(prefillState.lastPrefill?.fields?.coverText).toBe("早起封面");
  expect(prefillState.lastPrefill?.assets).toHaveLength(1);
  expect(prefillState.lastPrefill?.assets?.[0]).toMatchObject({
    filename: "cover-a.png",
    mimeType: "image/png",
  });
  expect(String(prefillState.lastPrefill?.assets?.[0]?.storagePath)).toMatch(
    new RegExp(`^${projectId}/[0-9a-f-]+\\.png$`),
  );
  // 素材只传相对路径元数据，不携带文件内容。
  expect(JSON.stringify(prefillState.lastPrefill)).not.toMatch(/base64|buffer|iVBORw0KGgo/);

  // 预填失败（登录过期）：提示并回退发布辅助 A。
  await setFakeControl(request, {
    platform: "xiaohongshu",
    prefillMode: "login_required",
    prefillDelayMs: 0,
  });
  await xhs.getByRole("button", { name: "打开发布页并预填" }).click();
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText("预填未完成");
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText("登录已过期");
  await expect(xhs.getByTestId("prefill-result-xiaohongshu")).toContainText(
    "已回退到逐字段复制方式",
  );
  await expect(xhs.getByTestId("copy-item-xiaohongshu-body")).toContainText("小红书正文：先早睡。");

  // 发布后检测：未命中与歧义不写入回执。
  await setFakeControl(request, {
    platform: "xiaohongshu",
    prefillMode: "ok",
    receiptMode: "not_found",
  });
  await xhs.getByRole("button", { name: "检测发布结果" }).click();
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText("未找到匹配作品");
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await expect(receipt).toContainText("待发布");
  await expect(receipt).toContainText("尚未记录发布结果");
  await expect(receipt).not.toContainText("fake-published");

  await setFakeControl(request, { platform: "xiaohongshu", receiptMode: "ambiguous" });
  await xhs.getByRole("button", { name: "检测发布结果" }).click();
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText("存在多个候选作品");
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText("候选数量：2");
  await expect(receipt).toContainText("待发布");
  await expect(receipt).not.toContainText("fake-published");

  // 唯一命中：写回回执与链接（来源连接器），重复检测不产生重复回执。
  await setFakeControl(request, { platform: "xiaohongshu", receiptMode: "matched" });
  await xhs.getByRole("button", { name: "检测发布结果" }).click();
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText("已自动写回发布结果");
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText(
    "https://example.invalid/xiaohongshu/work/fake-published",
  );
  await expect(receipt).toHaveCount(1);
  await expect(receipt).toContainText("已发布");
  await expect(receipt).toContainText("来源：连接器");
  await expect(receipt).toContainText("https://example.invalid/xiaohongshu/work/fake-published");

  const secondDetectResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().includes("/projects/"),
  );
  await xhs.getByRole("button", { name: "检测发布结果" }).click();
  await secondDetectResponse;
  await expect(xhs.getByTestId("detect-result-xiaohongshu")).toContainText("已自动写回发布结果");
  await expect(receipt).toHaveCount(1);

  // 第二次检测复用了回执里的链接，说明首次写入已持久化。
  await expect
    .poll(async () => (await fakeControl(request)).lastDetection?.link)
    .toBe("https://example.invalid/xiaohongshu/work/fake-published");
  const detection = (await fakeControl(request)).lastDetection;
  expect(detection?.projectId).toBe(projectId);
  expect(detection?.title).toBe("发布辅助标题一");
  expect(new Date(detection!.windowStart!).getTime()).toBeLessThan(
    new Date(detection!.windowEnd!).getTime(),
  );

  // 刷新后回执与核对清单状态仍在；手机宽度无横向滚动。
  await page.reload();
  await expect(page.getByRole("region", { name: "小红书 发布结果" })).toContainText("来源：连接器");
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });

  // 手动保存发布结果依旧可用，可把来源改回手动并回退状态。
  await receipt.getByLabel("发布状态").selectOption("pending");
  await receipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    receipt.getByRole("status").filter({ hasText: "发布结果已保存。" }),
  ).toBeVisible();
  await expect(receipt).toContainText("待发布");
  await expect(receipt).toContainText("来源：手动");
});

test("没有各平台内容时发布辅助提示先去生成各平台内容", async ({ page }) => {
  await createProject(page, uniqueTitle("无各平台内容"), "尚未生成各平台内容的作品正文。");
  await expect(page.getByTestId("project-ai-entry")).toContainText("用 AI 生成各平台内容");
  await expect(page.getByRole("link", { name: "打开各平台内容" })).toBeVisible();
  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  await expect(page.getByTestId("result-empty")).toContainText("还没有各平台内容");
  await page.getByTestId("publish-assist-fold").locator("summary").click();
  await expect(
    page.getByText("还没有各平台内容，先生成各平台内容后再打开发布页。"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "生成各平台内容" })).toBeVisible();
});
