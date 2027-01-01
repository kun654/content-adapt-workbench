import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { fillDateTime } from "./helpers";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

type ExtensionJobPayload = {
  jobId: string;
  projectId: string;
  platform: string;
  mode: string;
  mediaKind: string;
  fields: { title: string; body: string; tags: string; intro: string; coverText: string };
  assets: Array<{
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    downloadUrl: string;
  }>;
};

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function connectExtension(
  page: Page,
  request: APIRequestContext,
  name: string,
): Promise<{ token: string; deviceId: string }> {
  await page.goto("/settings/connections");
  const panel = page.getByTestId("extension-settings-panel");
  await expect(panel).toBeVisible();
  // 开箱即用：不再展示或要求配对码，扩展自动连接本机工作台。
  await expect(page.getByTestId("extension-generate-code")).toHaveCount(0);

  const response = await request.post("/api/extension/connect", {
    headers: { "x-workbench-extension-client": "1" },
    data: { name, extensionVersion: "1.0.0" },
  });
  expect(response.ok()).toBe(true);
  const payload = (await response.json()) as { token: string; deviceId: string };
  expect(payload.token).toMatch(/^wbex_/);
  expect(payload.deviceId).toMatch(/^[0-9a-f-]{36}$/);
  return payload;
}

async function pollOnce(
  request: APIRequestContext,
  token: string,
): Promise<ExtensionJobPayload | null> {
  const response = await request.post("/api/extension/poll", {
    headers: authHeaders(token),
    data: { waitSeconds: 0, extensionVersion: "1.0.0" },
  });
  expect(response.ok()).toBe(true);
  const payload = (await response.json()) as { job: ExtensionJobPayload | null };
  return payload.job;
}

async function createProjectWithImage(
  page: Page,
  title: string,
  body: string,
): Promise<string> {
  await page.goto("/projects/new");
  await page.getByLabel("作品标题").fill(title);
  await page.getByLabel("作品正文或口播稿").fill(body);
  await page
    .getByLabel("选择作品素材")
    .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(page.getByRole("img", { name: "cover.png" })).toBeVisible();
  await page.getByRole("button", { name: /下一步：选择平台/ }).click();
  await expect(page.getByRole("heading", { name: "各平台内容" })).toBeVisible();
  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");

  const response = await page.request.get("/api/projects");
  const payload = (await response.json()) as {
    projects: Array<{ id: string; title: string }>;
  };
  const project = payload.projects.find((item) => item.title === title);
  expect(project).toBeTruthy();
  await page.goto(`/projects/${project!.id}?step=schedule`);
  await expect(page.getByTestId("extension-publish-panel")).toBeVisible();
  return project!.id;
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

test("浏览器扩展自动连接、填好待确认并手动确认发布后写回执，撤销设备后令牌失效", async ({
  page,
  request,
}) => {
  const { token, deviceId } = await connectExtension(page, request, "E2E 浏览器一号");
  expect(await pollOnce(request, token)).toBeNull();

  await page.reload();
  await expect(page.getByTestId("extension-settings-status")).toContainText("扩展在线");

  const title = "扩展一号";
  const body = "用于浏览器扩展发布流程的测试正文。";
  const projectId = await createProjectWithImage(page, title, body);
  await expect(page.getByTestId("extension-connection-status")).toContainText("浏览器扩展在线");

  await page.getByTestId("extension-fill-xiaohongshu").click();
  await expect(page.getByTestId("extension-action-message")).toContainText("已加入队列");
  const jobCard = page.getByTestId("extension-job-xiaohongshu");
  await expect(jobCard).toHaveAttribute("data-job-status", "queued");
  const jobId = await jobCard.getAttribute("data-job-id");
  expect(jobId).toMatch(/^[0-9a-f-]{36}$/);

  const job = await pollOnce(request, token);
  expect(job).toBeTruthy();
  expect(job!.jobId).toBe(jobId);
  expect(job!.projectId).toBe(projectId);
  expect(job!.platform).toBe("xiaohongshu");
  expect(job!.mode).toBe("fill");
  expect(job!.mediaKind).toBe("image");
  expect(job!.fields.title).toBe(title);
  expect(job!.fields.body).toContain(body);
  expect(job!.assets).toHaveLength(1);
  expect(job!.assets[0].filename).toBe("cover.png");
  expect(job!.assets[0].mimeType).toBe("image/png");

  const assetResponse = await request.get(job!.assets[0].downloadUrl, {
    headers: authHeaders(token),
  });
  expect(assetResponse.ok()).toBe(true);
  expect(assetResponse.headers()["content-type"]).toContain("image/png");
  const assetBytes = await assetResponse.body();
  expect(assetBytes.byteLength).toBe(PNG_1X1.byteLength);

  const heartBeat = await request.post(`/api/extension/jobs/${jobId}/events`, {
    headers: authHeaders(token),
    data: { heartbeat: true },
  });
  expect(heartBeat.ok()).toBe(true);
  const stepEvent = await request.post(`/api/extension/jobs/${jobId}/events`, {
    headers: authHeaders(token),
    data: { step: "fill_title", message: "已填写标题" },
  });
  expect(stepEvent.ok()).toBe(true);
  const filledResult = await request.post(`/api/extension/jobs/${jobId}/result`, {
    headers: authHeaders(token),
    data: { status: "filled" },
  });
  expect(filledResult.ok()).toBe(true);

  await expect(jobCard).toHaveAttribute("data-job-status", "filled", { timeout: 15_000 });
  await page.getByTestId("extension-complete-xiaohongshu").click();
  await expect(page.getByTestId("extension-action-message")).toContainText(
    "已标记为已发布并写入回执",
  );
  await expect(jobCard).toHaveAttribute("data-job-status", "published");

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await expect(receipt.getByLabel("发布状态")).toHaveValue("published");
  await expect(receipt.getByText("来源：浏览器扩展")).toBeVisible();

  await page.goto("/settings/connections");
  const deviceRow = page.getByTestId(`extension-device-${deviceId}`);
  await expect(deviceRow).toBeVisible();
  await page.getByTestId(`extension-revoke-${deviceId}`).click();
  await expect(deviceRow).toContainText("已撤销");

  const revokedPoll = await request.post("/api/extension/poll", {
    headers: authHeaders(token),
    data: { waitSeconds: 0, extensionVersion: "1.0.0" },
  });
  expect(revokedPoll.status()).toBe(401);
});

test("扩展任务可取消排队，失败可重试，结果不确定需确认未发布后重试，发布后写回执", async ({
  page,
  request,
}) => {
  const { token } = await connectExtension(page, request, "E2E 浏览器二号");

  const title = "扩展二号";
  const body = "用于验证取消、失败重试与结果不确定流程的正文。";
  await createProjectWithImage(page, title, body);

  await page.getByTestId("extension-fill-xiaohongshu").click();
  const xhsCard = page.getByTestId("extension-job-xiaohongshu");
  await expect(xhsCard).toHaveAttribute("data-job-status", "queued");
  await page.getByTestId("extension-cancel-xiaohongshu").click();
  await expect(page.getByTestId("extension-action-message")).toContainText("发布任务已取消");
  await expect(xhsCard).toHaveAttribute("data-job-status", "cancelled");
  expect(await pollOnce(request, token)).toBeNull();

  await page.getByTestId("extension-publish-douyin").click();
  const douyinCard = page.getByTestId("extension-job-douyin");
  await expect(douyinCard).toHaveAttribute("data-job-status", "queued");
  const firstJobId = await douyinCard.getAttribute("data-job-id");
  const firstJob = await pollOnce(request, token);
  expect(firstJob?.jobId).toBe(firstJobId);
  expect(firstJob?.platform).toBe("douyin");
  expect(firstJob?.mode).toBe("publish");

  const failedResult = await request.post(`/api/extension/jobs/${firstJobId}/result`, {
    headers: authHeaders(token),
    data: {
      status: "failed",
      errorKind: "selector_missing",
      errorMessage: "找不到标题输入框",
    },
  });
  expect(failedResult.ok()).toBe(true);
  await expect(douyinCard).toHaveAttribute("data-job-status", "failed", { timeout: 15_000 });
  await expect(douyinCard).toContainText("页面结构不匹配：找不到标题输入框");

  await page.getByTestId("extension-retry-douyin").click();
  await expect(page.getByTestId("extension-action-message")).toContainText("已重新加入发布队列");
  await expect(douyinCard).toHaveAttribute("data-job-status", "queued");
  const retryJobId = await douyinCard.getAttribute("data-job-id");
  expect(retryJobId).not.toBe(firstJobId);

  const retryJob = await pollOnce(request, token);
  expect(retryJob?.jobId).toBe(retryJobId);
  expect(retryJob?.mode).toBe("publish");

  const submitEvent = await request.post(`/api/extension/jobs/${retryJobId}/events`, {
    headers: authHeaders(token),
    data: { step: "click_publish", message: "已点击发布按钮" },
  });
  expect(submitEvent.ok()).toBe(true);
  const unknownResult = await request.post(`/api/extension/jobs/${retryJobId}/result`, {
    headers: authHeaders(token),
    data: {
      status: "submission_unknown",
      errorKind: "submit_unconfirmed",
      errorMessage: "等待发布结果超时",
    },
  });
  expect(unknownResult.ok()).toBe(true);
  await expect(douyinCard).toHaveAttribute("data-job-status", "submission_unknown", {
    timeout: 15_000,
  });
  await expect(douyinCard).toContainText("提交结果未确认：等待发布结果超时");

  await page.getByTestId("extension-retry-confirm-douyin").click();
  await expect(page.getByTestId("extension-action-message")).toContainText("已重新加入发布队列");
  await expect(douyinCard).toHaveAttribute("data-job-status", "queued");
  const confirmedRetryId = await douyinCard.getAttribute("data-job-id");
  expect(confirmedRetryId).not.toBe(retryJobId);

  const confirmedRetry = await pollOnce(request, token);
  expect(confirmedRetry?.jobId).toBe(confirmedRetryId);
  const publishedUrl = "https://www.douyin.com/video/e2e-extension-publish";
  const publishedResult = await request.post(
    `/api/extension/jobs/${confirmedRetryId}/result`,
    {
      headers: authHeaders(token),
      data: { status: "published", resultUrl: publishedUrl, externalId: "e2e-ext-2" },
    },
  );
  expect(publishedResult.ok()).toBe(true);
  await expect(douyinCard).toHaveAttribute("data-job-status", "published", { timeout: 15_000 });
  await expect(douyinCard.getByRole("link", { name: publishedUrl })).toBeVisible();

  const jobsResponse = await request.get(`/api/extension/jobs?projectId=`, {
    headers: authHeaders(token),
  });
  expect(jobsResponse.ok()).toBe(true);

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "抖音 发布结果" });
  await expect(receipt.getByLabel("发布状态")).toHaveValue("published");
  await expect(receipt.getByText("来源：浏览器扩展")).toBeVisible();
  await expect(receipt.getByRole("link", { name: publishedUrl })).toBeVisible();
});

test("到期自动发布排期由扩展轮询触发并入队，且同一排期不会重复入队，发布后写回执", async ({
  page,
  request,
}) => {
  const { token } = await connectExtension(page, request, "E2E 浏览器三号");

  const title = "扩展三号";
  const body = "用于验证到期排期自动发布的测试正文。";
  const projectId = await createProjectWithImage(page, title, body);

  const overdueDate = new Date(Date.now() - 90 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(overdueDate);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  const overdueInput = `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;

  await selectOnlyPlatform(page, "小红书");
  await fillDateTime(page, "计划发布时间", overdueInput);
  await expect(page.getByRole("checkbox", { name: /到点自动发布/ })).toBeChecked();
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已加入发布日历。" })).toBeVisible();

  const scheduledJob = await pollOnce(request, token);
  expect(scheduledJob).toBeTruthy();
  expect(scheduledJob!.platform).toBe("xiaohongshu");
  expect(scheduledJob!.mode).toBe("publish");
  expect(scheduledJob!.projectId).toBe(projectId);
  expect(scheduledJob!.mediaKind).toBe("image");

  const listResponse = await request.get(`/api/extension/jobs?projectId=${projectId}`);
  expect(listResponse.ok()).toBe(true);
  const listed = (await listResponse.json()) as {
    jobs: Array<{ id: string; source: string; calendarEntryId: string | null }>;
  };
  const listedJob = listed.jobs.find((item) => item.id === scheduledJob!.jobId);
  expect(listedJob?.source).toBe("schedule");
  expect(listedJob?.calendarEntryId).toMatch(/^[0-9a-f-]{36}$/);

  expect(await pollOnce(request, token)).toBeNull();

  const resultUrl = "https://www.xiaohongshu.com/explore/e2e-extension-schedule";
  const publishedResult = await request.post(
    `/api/extension/jobs/${scheduledJob!.jobId}/result`,
    {
      headers: authHeaders(token),
      data: { status: "published", resultUrl },
    },
  );
  expect(publishedResult.ok()).toBe(true);

  const projectPanel = page.getByTestId("extension-publish-panel");
  await expect(projectPanel.getByTestId("extension-job-xiaohongshu")).toHaveAttribute(
    "data-job-status",
    "published",
    { timeout: 15_000 },
  );

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await expect(receipt.getByLabel("发布状态")).toHaveValue("published");
  await expect(receipt.getByText("来源：浏览器扩展")).toBeVisible();
  await expect(receipt.getByRole("link", { name: resultUrl })).toBeVisible();

  await page.goto(`/projects/${projectId}?step=schedule`);
  const scheduleItem = page
    .getByRole("list", { name: "排期列表" })
    .getByRole("listitem")
    .filter({ hasText: "小红书" });
  await expect(scheduleItem).toContainText("已发布");
});
