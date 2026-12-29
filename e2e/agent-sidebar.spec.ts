import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { E2E_DB_PATH } from "./config";
import { assertNoHorizontalOverflow, createProject } from "./helpers";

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

test("桌面端 Agent 侧边栏：Ask 审批保存、拒绝不落库、刷新保留、待审批可跨刷新处理、Explore 只读拦截", async ({
  page,
}) => {
  await createProject(page, "原始标题", "原始母稿正文。");
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await expect(page.getByText("还没有对话。", { exact: false })).toBeVisible();
  await expect(page.getByText("模型未配置或配置无效", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Worker 未启动或暂不可用", { exact: false })).toHaveCount(0);

  const messageInput = page.getByLabel("给 Agent 的消息");
  const sendButton = page.getByRole("button", { name: "发送", exact: true });
  const approvals = page.locator('section[aria-label="审批：save_master_draft"]');

  await messageInput.fill("请写一篇关于早起的母稿");
  await sendButton.click();

  await expect(approvals).toHaveCount(1);
  const firstApproval = approvals.first();
  await expect(firstApproval).toContainText("待处理");
  await expect(firstApproval).toContainText("标题：早起的三件事");
  await expect(firstApproval).toContainText("第一，早睡。");
  await firstApproval.getByRole("button", { name: "批准", exact: true }).click();

  await expect(firstApproval).toContainText("已完成");
  await expect(page.getByRole("heading", { name: "早起的三件事", level: 1 })).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第三，固定起床时间。");
  await expect(page.getByText("已保存为母稿，主内容区已更新。")).toBeVisible();
  await expect(page.getByText("已更新母稿「早起的三件事」")).toBeVisible();

  await messageInput.fill("请把母稿修订一版");
  await sendButton.click();

  await expect(approvals).toHaveCount(2);
  const secondApproval = approvals.nth(1);
  await expect(secondApproval).toContainText("待处理");
  await expect(secondApproval).toContainText("标题：早起的三件事（修订版）");
  await secondApproval.getByRole("button", { name: "拒绝", exact: true }).click();

  await expect(secondApproval).toContainText("已拒绝");
  await expect(secondApproval).toContainText("用户拒绝。");
  await expect(page.getByRole("heading", { name: "早起的三件事", level: 1 })).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText(
    "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
  );
  await expect(page.getByText("已取消保存，母稿保持不变。", { exact: false })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await expect(page.getByText("请写一篇关于早起的母稿")).toBeVisible();
  await expect(page.getByText("请把母稿修订一版")).toBeVisible();
  await expect(approvals).toHaveCount(2);
  await expect(approvals.nth(0)).toContainText("已完成");
  await expect(approvals.nth(1)).toContainText("已拒绝");
  await expect(page.getByRole("heading", { name: "早起的三件事", level: 1 })).toBeVisible();

  await messageInput.fill("请再次修订母稿");
  await sendButton.click();
  await expect(approvals).toHaveCount(3);
  const thirdApproval = approvals.nth(2);
  await expect(thirdApproval).toContainText("待处理");
  await expect(thirdApproval).toContainText("早起的三件事（修订版）");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await expect(approvals).toHaveCount(3);
  const persistedApproval = approvals.nth(2);
  await expect(persistedApproval).toContainText("待处理");
  await expect(persistedApproval).toContainText("早起的三件事（修订版）");
  await expect(page.getByRole("heading", { name: "早起的三件事", level: 1 })).toBeVisible();

  await persistedApproval.getByRole("button", { name: "批准", exact: true }).click();
  await expect(persistedApproval).toContainText("已完成");
  await expect(
    page.getByRole("heading", { name: "早起的三件事（修订版）", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第一，早睡早起。");
  await expect(page.getByText("已更新母稿「早起的三件事（修订版）」")).toBeVisible();

  await page.getByLabel("权限模式").selectOption("explore");
  await messageInput.fill("请再修订一次母稿");
  await sendButton.click();
  await expect(
    page.getByText("Explore 只读模式不允许执行 write 风险级别的工具", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("当前为 Explore 只读模式，不能保存母稿", { exact: false }),
  ).toBeVisible();
  await expect(approvals).toHaveCount(3);
  await expect(
    page.getByRole("heading", { name: "早起的三件事（修订版）", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第一，早睡早起。");

  await assertNoHorizontalOverflow(page);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Agent 侧边栏默认收起，可展开与收起且无横向滚动", async ({ page }) => {
    await createProject(page, "手机端 Agent 项目", "手机端的母稿正文。");
    const toggle = page.getByRole("button", { name: /打开 Agent 助手|收起 Agent 助手/ });
    const heading = page.getByRole("heading", { name: "Agent 助手" });

    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveText("打开 Agent 助手");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(heading).toBeHidden();
    await assertNoHorizontalOverflow(page);

    await toggle.click();
    await expect(toggle).toHaveText("收起 Agent 助手");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(heading).toBeVisible();
    await expect(page.getByLabel("给 Agent 的消息")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await toggle.click();
    await expect(toggle).toHaveText("打开 Agent 助手");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(heading).toBeHidden();
  });
});
