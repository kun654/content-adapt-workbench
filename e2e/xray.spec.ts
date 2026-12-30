import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DB_PATH } from "./config";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

let workerProcess: ChildProcess | null = null;

async function startWorker(): Promise<void> {
  const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
  const child = spawn(process.execPath, [tsxCli, "src/worker.ts"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_PATH: E2E_DB_PATH,
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-writing",
      WORKER_POLL_MS: "150",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Worker 启动超时：${output}`));
    }, 30_000);
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes('"event":"worker_started"')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Worker 提前退出（code=${code}）：${output}`));
    });
  });
  workerProcess = child;
}

async function stopWorker(): Promise<void> {
  const child = workerProcess;
  workerProcess = null;
  if (!child || child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      if (process.platform === "win32" && child.pid) {
        execFileSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
        });
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      // 进程可能已退出。
    }
  });
}

test.beforeAll(async () => {
  await startWorker();
});

test.afterAll(async () => {
  await stopWorker();
});

test("运行带工具调用与审批后，可在 /xray 查看时间线、PromptPlan、审批、用量与截断展开", async ({
  page,
}) => {
  const title = uniqueTitle("观测项目");
  const longTail = "长文结尾唯一标记";
  const longBody = `${"这是一段用于验证截断展开的长正文。".repeat(24)}${longTail}`;
  await createProject(page, title, "观测用母稿正文。");
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();

  await page.getByLabel("给 Agent 的消息").fill(`请写一篇母稿\n标题：${title}\n正文：${longBody}`);
  await page.getByRole("button", { name: "发送", exact: true }).click();
  const approvalSection = page.locator('section[aria-label="审批：save_master_draft"]');
  await expect(approvalSection).toHaveCount(1);
  await approvalSection.getByRole("button", { name: "批准", exact: true }).click();
  await expect(approvalSection).toContainText("已完成");
  await expect(page.getByText("已保存为母稿，主内容区已更新。")).toBeVisible();

  const xrayLink = page.getByTestId("run-xray-link").first();
  await expect(xrayLink).toBeVisible();
  await xrayLink.click();
  await expect(page).toHaveURL(/\/xray\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "运行详情" })).toBeVisible();
  await expect(page.getByTestId("xray-detail-status")).toHaveText("已完成");

  // 头部汇总：token、成本、总延迟、模型提供方，以及两类延迟分开显示
  const summary = page.getByTestId("xray-run-summary");
  await expect(summary.getByTestId("xray-total-latency")).toBeVisible();
  await expect(summary.getByTestId("xray-model-provider")).toHaveText("fake");
  await expect(summary.getByTestId("xray-prompt-tokens")).not.toHaveText("0");
  await expect(summary.getByTestId("xray-completion-tokens")).not.toHaveText("0");
  await expect(summary.getByTestId("xray-admission-wait-total")).toBeVisible();
  await expect(summary.getByTestId("xray-provider-latency-total")).toBeVisible();
  await expect(summary.getByTestId("xray-cost-summary")).toContainText("未定价（2 次调用）");
  await expect(summary.getByTestId("xray-call-pricing-counts")).toHaveText("0 / 2");

  // 时间线包含消息、模型调用、工具、审批与运行生命周期
  await expect(page.locator('[data-testid="xray-timeline"] [data-event-type="message.user"]')).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="usage.recorded"]'),
  ).toHaveCount(2);
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="tool.started"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="tool.completed"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="approval.requested"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="approval.approved"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="approval.completed"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-testid="xray-timeline"] [data-event-type="run.completed"]'),
  ).toBeVisible();
  await expect(page.getByTestId("xray-timeline").getByTestId("xray-admission-wait").first()).toContainText(
    "准入等待",
  );
  await expect(
    page.getByTestId("xray-timeline").getByTestId("xray-provider-latency").first(),
  ).toContainText("提供方耗时");
  await expect(page.getByTestId("xray-timeline").getByTestId("xray-timeline-duration").first()).toContainText(
    "耗时",
  );

  // 工具参数超过 300 字符时截断并可展开
  const payloadDetails = page.getByTestId("xray-payload-details").first();
  await expect(payloadDetails.locator("summary")).toContainText("展开完整参数");
  await expect(payloadDetails).not.toHaveAttribute("open", "");
  await payloadDetails.locator("summary").click();
  await expect(payloadDetails).toHaveAttribute("open", "");
  await expect(payloadDetails.locator("pre")).toContainText(longTail);

  // 审批记录与决定时间
  const approvalItem = page.getByTestId("xray-approval-item").first();
  await expect(approvalItem).toContainText("save_master_draft");
  await expect(approvalItem.getByTestId("xray-approval-decided-at")).not.toContainText("尚未决定");

  // 每次模型调用的两项延迟分开展示，未定价成本不显示为 0
  const usageRows = page.getByTestId("xray-usage-row");
  await expect(usageRows).toHaveCount(2);
  await expect(usageRows.first().getByTestId("xray-usage-admission-wait")).toContainText("ms");
  await expect(usageRows.first().getByTestId("xray-usage-provider-latency")).toContainText("ms");
  await expect(usageRows.first().getByTestId("xray-usage-cost")).toHaveText("未定价");

  // PromptPlan 脱敏快照
  const promptPlan = page.getByTestId("xray-prompt-plan");
  await expect(promptPlan).toBeVisible();
  await expect(promptPlan).toContainText("PromptPlan 快照");
  await expect(promptPlan).toContainText("系统规则");
  await expect(promptPlan).toContainText("可用工具");

  // 运行列表与筛选
  await page.goto("/xray");
  await expect(page.getByRole("heading", { name: "运行观测" })).toBeVisible();
  await expect(page.getByTestId("xray-budget-panel")).toBeVisible();
  const runItem = page.locator('[data-testid="xray-run-item"]', { hasText: title }).first();
  await expect(runItem).toBeVisible();
  await expect(runItem).toContainText("已完成");
  await expect(runItem).toContainText("接地 Agent 循环");
  await expect(runItem).toContainText("Ask · 写操作需审批");
  await expect(runItem).toContainText("fake");
  await expect(runItem.getByTestId("xray-run-cost")).toContainText("未定价（2 次调用）");

  await page.getByLabel("状态").selectOption("done");
  await page.getByLabel("内容项目").selectOption({ label: title });
  await page.getByRole("button", { name: "筛选" }).click();
  await expect(page).toHaveURL(/status=done/);
  await expect(page).toHaveURL(/project=/);
  await expect(page.locator('[data-testid="xray-run-item"]', { hasText: title })).toHaveCount(1);

  await page.getByLabel("状态").selectOption("queued");
  await page.getByRole("button", { name: "筛选" }).click();
  await expect(page.getByText("当前筛选条件下没有运行记录", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "清除筛选" }).click();
  await expect(page.locator('[data-testid="xray-run-item"]', { hasText: title })).toHaveCount(1);

  await assertNoHorizontalOverflow(page);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("/xray 列表与详情在 390px 无横向溢出", async ({ page }) => {
    const title = uniqueTitle("手机观测项目");
    await createProject(page, title, "手机端观测母稿。");
    await page.getByRole("button", { name: "打开助手" }).click();
    await page.getByLabel("给 Agent 的消息").fill(`请写一篇母稿\n标题：${title}`);
    await page.getByRole("button", { name: "发送", exact: true }).click();
    const approvalSection = page.locator('section[aria-label="审批：save_master_draft"]');
    await expect(approvalSection).toHaveCount(1);
    await approvalSection.getByRole("button", { name: "批准", exact: true }).click();
    await expect(approvalSection).toContainText("已完成");

    await page.goto("/xray");
    await expect(page.getByRole("heading", { name: "运行观测" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    const runItem = page.locator('[data-testid="xray-run-item"]', { hasText: title }).first();
    await expect(runItem).toBeVisible();
    await runItem.getByTestId("xray-run-link").click();
    await expect(page.getByRole("heading", { name: "运行详情" })).toBeVisible();
    await expect(page.getByTestId("xray-timeline")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});
