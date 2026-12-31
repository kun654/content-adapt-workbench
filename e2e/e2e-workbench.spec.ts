import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DB_PATH } from "./config";
import {
  assertNoHorizontalOverflow,
  createProject,
  fillDateTime,
  selectOnlyPlatform,
  uniqueTitle,
} from "./helpers";

const SHANGHAI_TZ = "Asia/Shanghai";

let workerProcess: ChildProcess | null = null;

async function startWorker(): Promise<void> {
  const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
  const child = spawn(process.execPath, [tsxCli, "src/worker.ts"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_PATH: E2E_DB_PATH,
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-workbench",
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

function shanghaiDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

test.beforeAll(async () => {
  await startWorker();
});

test.afterAll(async () => {
  await stopWorker();
});

test("业务工具与 AI 增强：侧边栏审批适配 4 平台→编辑与重生成→检查→排期回执→AI 增强周报并刷新保留", async ({
  page,
}) => {
  const title = uniqueTitle("早起工作法");
  await createProject(page, title, "第一，早睡。\n第二，少看手机。");
  const projectUrl = page.url();

  await expect(page.getByTestId("project-ai-entry")).toBeVisible();
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByRole("heading", { name: "AI 助手" })).toBeVisible();
  const messageInput = page.getByLabel("给 AI 助手的消息");
  await messageInput.fill("请把母稿适配到 4 个平台");
  await page.getByRole("button", { name: "发送", exact: true }).click();

  const approval = page
    .locator('section[aria-label="审批：generate_platform_variants"]')
    .first();
  await expect(approval).toContainText("待处理");
  await expect(approval).toContainText("write");
  await approval.getByRole("button", { name: "批准", exact: true }).click();
  await expect(approval).toContainText("已完成");
  await expect(
    page.getByText("已完成平台版本的生成或更新", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "收起助手" }).click();

  await page.getByTestId("project-step-nav").getByRole("link", { name: "各平台内容" }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/variants$/);
  await page.getByRole("tab", { name: /小红书/ }).click();
  await expect(page.locator("#editor-title-xiaohongshu")).toHaveValue("小红书标题一");

  // 手动编辑，验证 AI 入口未破坏手动编辑路径
  await page.locator("#editor-title-xiaohongshu").fill("手动编辑标题");
  await page.locator("#editor-body-xiaohongshu").fill("手动编辑后的正文。");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  // 单平台重生成
  await page.getByTestId("ai-variant-fold").locator("summary").click();
  await expect(page.getByTestId("ai-unavailable-hint")).toHaveCount(0);
  await page.getByRole("button", { name: "重新生成小红书版本" }).click();
  await expect(page.getByTestId("ai-variant-message")).toContainText(
    "已重新生成小红书版本（批次 2）",
  );
  await expect(page.locator("#editor-title-xiaohongshu")).toHaveValue("小红书新版标题一");
  await expect(page.locator("#editor-body-xiaohongshu")).toHaveValue(/重生成版/);

  // 规格与合规规则检查仍在，AI 辅助建议可加载并展示
  const checkFold = page.getByTestId("variant-check-fold");
  await checkFold.locator("summary").click();
  await expect(checkFold.getByText("硬上限超限 0", { exact: true })).toBeVisible();
  await expect(checkFold.getByText(/不是法律意见，也不承诺内容不会被处置/).first()).toBeVisible();

  await page.getByRole("button", { name: "获取 AI 合规建议" }).click();
  const aiResult = page.getByTestId("ai-compliance-result");
  await expect(aiResult).toBeVisible();
  await expect(aiResult).toContainText("AI 合规建议");
  await expect(aiResult).toContainText("建议人工核对是否存在绝对化表述或站外引流表达。");
  await expect(aiResult).toContainText("不是法律意见，也不承诺内容不会被处置");

  // 加入日历并更新回执
  await page.goto(`${projectUrl}?step=schedule`);
  const todayKey = shanghaiDateKey(new Date());
  await selectOnlyPlatform(page, "小红书");
  await fillDateTime(page, "计划发布时间", `${todayKey}T10:00`);
  await page.getByRole("button", { name: "加入发布日历" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "已加入发布日历。" }),
  ).toBeVisible();

  await page.getByTestId("project-step-nav").getByRole("link", { name: "发布结果" }).click();
  const receipt = page.getByRole("region", { name: "小红书 发布结果" });
  await receipt.getByLabel("发布状态").selectOption("published");
  await fillDateTime(receipt, "发布时间（可选）", `${todayKey}T11:00`);
  await receipt
    .getByLabel("发布链接（可选）")
    .fill("https://www.xiaohongshu.com/explore/e2e-workbench");
  await receipt.getByRole("button", { name: "保存发布结果" }).click();
  await expect(
    receipt.getByRole("status").filter({ hasText: "发布结果已保存。" }),
  ).toBeVisible();
  await expect(receipt.getByText("来源：手动")).toBeVisible();

  // AI 增强周报并导出，刷新后仍在
  await page.goto("/reports");
  await expect(page.getByTestId("ai-report-unavailable-hint")).toHaveCount(0);
  await page.getByRole("button", { name: "AI 增强周报" }).click();
  await expect(page.getByTestId("ai-report-message")).toContainText("已生成 Agent 增强周报");
  const card = page.getByTestId("report-card");
  await expect(card).toContainText("Agent 生成");
  await expect(page.getByTestId("report-markdown")).toContainText("AI 增强（agent）");
  await expect(page.getByTestId("report-markdown")).toContainText("## 六、AI 叙述与下周建议");
  await expect(page.getByTestId("report-markdown")).toContainText(title);
  await expect(page.getByTestId("report-export-link")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("report-card")).toContainText("Agent 生成");
  await expect(page.getByTestId("report-markdown")).toContainText("AI 增强（agent）");
  await expect(page.getByTestId("report-markdown")).toContainText(title);
  await assertNoHorizontalOverflow(page);
});
