import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import Database from "better-sqlite3";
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

function projectIdFromUrl(url: string): string {
  const match = url.match(/\/projects\/([0-9a-f-]{36})/);
  if (!match?.[1]) throw new Error(`无法从 URL 解析项目 ID：${url}`);
  return match[1];
}

function seedAutoMemory(projectId: string, content: string) {
  const db = new Database(path.resolve(process.cwd(), E2E_DB_PATH));
  try {
    db.pragma("busy_timeout = 5000");
    const now = Date.now();
    db.prepare(
      `INSERT INTO memory_entries
        (id, project_id, scope, kind, content, source, source_ref, confidence, importance, revision, created_at, updated_at)
       VALUES (?, ?, 'project', 'lesson', ?, 'auto_extracted', 'run-seed', 0.8, 3, 1, ?, ?)`,
    ).run(randomUUID(), projectId, content, now, now);
  } finally {
    db.close();
  }
}

async function openAssistant(page: import("@playwright/test").Page) {
  const openButton = page.getByRole("button", { name: "打开助手" });
  if (await openButton.isVisible()) {
    await openButton.click();
  }
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
}

test.beforeAll(async () => {
  await startWorker();
});

test.afterAll(async () => {
  await stopWorker();
});

test("全局助手侧栏：默认新会话、记忆置顶撤销、会话切换、审批跨刷新与执行模式默认值", async ({
  page,
}) => {
  await createProject(page, "原始标题", "原始母稿正文。");
  const projectUrl = page.url();
  const projectId = projectIdFromUrl(projectUrl);
  const seedMemory = "测试自动记忆：标题用具体场景开头";
  seedAutoMemory(projectId, seedMemory);

  const sidebar = page.getByTestId("assistant-sidebar");
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeHidden();
  await openAssistant(page);
  await expect(sidebar).toBeVisible();
  await expect(page.getByRole("button", { name: "打开助手" })).toHaveCount(0);

  // 顶部记忆入口按钮打开面板后可撤销
  const rememberedSection = page.getByTestId("remembered-section");
  await expect(rememberedSection).toHaveCount(0);
  await page.getByTestId("assistant-memory-button").click();
  await expect(rememberedSection).toContainText(seedMemory);
  const rememberedItem = page.getByTestId("remembered-memory").filter({ hasText: seedMemory });
  await expect(rememberedItem).toHaveCount(1);
  await rememberedItem.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(page.getByTestId("remembered-memory").filter({ hasText: seedMemory })).toHaveCount(0);
  await expect(rememberedSection).toContainText("暂无自动记忆");

  // 默认每次打开都是新会话；顶部项目/会话按钮先选项目再选该项目的对话
  await expect(page.getByText("新会话还没有对话", { exact: false })).toBeVisible();
  const composer = sidebar.locator("form").filter({ has: page.getByLabel("给 Agent 的消息") });
  await expect(composer.getByRole("button")).toHaveCount(2);
  const plusButton = page.getByTestId("assistant-composer-plus");
  await expect(plusButton).toBeVisible();
  await expect(composer.getByRole("button", { name: "发送", exact: true })).toBeVisible();
  await expect(composer.locator("select")).toHaveCount(0);
  const sessionsPanel = page.getByTestId("assistant-sessions-panel");
  const projectSessionButton = page.getByTestId("assistant-project-session-button");
  await expect(projectSessionButton).toContainText("原始标题");
  await projectSessionButton.click();
  await expect(page.getByTestId("assistant-sessions-title")).toHaveText("项目");
  await page.getByRole("button", { name: "选择项目 原始标题" }).click();
  await expect(sessionsPanel).toContainText("暂无对话");
  await projectSessionButton.click();
  await expect(sessionsPanel).toHaveCount(0);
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

  // 新会话先选择绑定项目，选定后重置为空会话
  await page.getByTestId("assistant-new-session-button").click();
  await expect(page.getByTestId("assistant-sessions-title")).toHaveText("项目");
  await page.getByRole("button", { name: "选择项目 原始标题" }).click();
  await expect(sessionsPanel).toHaveCount(0);
  await expect(approvals).toHaveCount(0);

  await messageInput.fill("请把母稿修订一版");
  await sendButton.click();
  await expect(approvals).toHaveCount(1);
  const secondApproval = approvals.first();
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

  // 顶部面板按日期分组列出该项目最近对话，可切回历史会话查看对应消息与审批
  await plusButton.click();
  await expect(page.getByTestId("assistant-execution-mode")).toContainText("Ask");
  await plusButton.click();
  await projectSessionButton.click();
  await page.getByRole("button", { name: "选择项目 原始标题" }).click();
  await expect(sessionsPanel).toContainText("今天");
  await expect(sessionsPanel).toContainText("请写一篇关于早起的母稿");
  await expect(sessionsPanel).toContainText("请把母稿修订一版");
  await page.getByRole("button", { name: "选择会话 请写一篇关于早起的母稿" }).click();
  await expect(sessionsPanel).toHaveCount(0);
  await expect(approvals).toHaveCount(1);
  await expect(approvals.first()).toContainText("已完成");
  const runSection = sidebar.locator('section[aria-label^="对话运行"]');
  await expect(runSection).toContainText("请写一篇关于早起的母稿");
  await expect(runSection).not.toContainText("请把母稿修订一版");

  // 进行中/待审批会话：刷新后重新打开默认新会话，提示并可一键切回审批
  await page.getByTestId("assistant-new-session-button").click();
  await page.getByRole("button", { name: "选择项目 原始标题" }).click();
  await messageInput.fill("请再次修订母稿");
  await sendButton.click();
  await expect(approvals).toHaveCount(1);
  await expect(approvals.first()).toContainText("待处理");
  const pendingTitle = await approvals.first().textContent();

  await page.reload();
  await openAssistant(page);
  await expect(page.getByText("新会话还没有对话", { exact: false })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "当前项目有一个进行中的会话" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "查看进行中的会话" }).click();
  await expect(approvals).toHaveCount(1);
  await expect(approvals.first()).toContainText("待处理");
  await expect(approvals.first()).toContainText("早起的三件事（修订版）");
  expect(pendingTitle).toContain("待处理");
  await approvals.first().getByRole("button", { name: "批准", exact: true }).click();
  await expect(approvals.first()).toContainText("已完成");
  await expect(
    page.getByRole("heading", { name: "早起的三件事（修订版）", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("master-draft-body")).toContainText("第一，早睡早起。");
  await expect(page.getByText("已更新母稿「早起的三件事（修订版）」")).toBeVisible();

  // 执行模式默认值移到设置页并保存在浏览器，侧栏只读展示
  await page.goto("/settings/model");
  await expect(page.getByRole("heading", { name: "模型设置", level: 1 })).toBeVisible();
  await page.getByLabel("默认执行模式").selectOption("explore");
  expect(
    await page.evaluate(() =>
      window.localStorage.getItem("workbench:agent-execution-mode"),
    ),
  ).toBe("explore");

  await page.goto(projectUrl);
  await openAssistant(page);
  await plusButton.click();
  await expect(page.getByTestId("assistant-execution-mode")).toContainText("Explore");
  await plusButton.click();
  await expect(page.getByRole("heading", { name: "早起的三件事（修订版）", level: 1 })).toBeVisible();

  await messageInput.fill("请再修订一次母稿");
  await sendButton.click();
  await expect(
    page.getByText("Explore 只读模式不允许执行 write 风险级别的工具", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("当前为 Explore 只读模式，不能保存母稿", { exact: false }),
  ).toBeVisible();
  await expect(approvals).toHaveCount(0);
  await expect(page.getByTestId("master-draft-body")).toContainText("第一，早睡早起。");

  await assertNoHorizontalOverflow(page);
});

test("默认会话（不绑定任何项目）：可选默认、发送消息、审批拒绝全局记忆与查看历史", async ({
  page,
}) => {
  await createProject(page, "默认会话项目", "项目正文。");
  await openAssistant(page);
  const sidebar = page.getByTestId("assistant-sidebar");
  const sessionsPanel = page.getByTestId("assistant-sessions-panel");
  const projectSessionButton = page.getByTestId("assistant-project-session-button");
  const messageInput = page.getByLabel("给 Agent 的消息");
  const sendButton = page.getByRole("button", { name: "发送", exact: true });

  // 面板顶部列出「默认会话（不绑定任何项目）」，选中后进入默认会话
  await projectSessionButton.click();
  await expect(sessionsPanel).toContainText("默认会话");
  await expect(sessionsPanel).toContainText("默认会话");
  await page.getByRole("button", { name: "选择默认会话", exact: true }).click();
  await expect(sessionsPanel).toContainText("暂无对话");
  await projectSessionButton.click();
  await expect(sessionsPanel).toHaveCount(0);
  await expect(projectSessionButton).toContainText("默认会话");
  await expect(page.getByText("新会话还没有对话，直接输入消息开始。")).toBeVisible();

  // 默认会话可发送消息并得到回复，运行归入默认会话
  await messageInput.fill("先聊聊选题");
  await sendButton.click();
  await expect(page.getByText("这是默认会话的回复：已收到「先聊聊选题」。", { exact: false })).toBeVisible();
  const runSection = sidebar.locator('section[aria-label^="对话运行"]');
  await expect(runSection).toContainText("先聊聊选题");
  await expect(runSection).toContainText("已完成");

  // 新会话可再次选择默认；默认会话的全局记忆写入仍需审批
  await page.getByTestId("assistant-new-session-button").click();
  await expect(page.getByTestId("assistant-sessions-title")).toHaveText("项目");
  await page.getByRole("button", { name: "选择默认会话", exact: true }).click();
  await expect(sessionsPanel).toHaveCount(0);
  await expect(page.getByText("新会话还没有对话", { exact: false })).toBeVisible();

  await messageInput.fill("请记住我喜欢口语化表达");
  await sendButton.click();
  const memoryApprovals = page.locator('section[aria-label="审批：save_memory"]');
  await expect(memoryApprovals).toHaveCount(1);
  await expect(memoryApprovals.first()).toContainText("待处理");
  await expect(memoryApprovals.first()).toContainText("save_memory");
  // 拒绝后不写入记忆，避免影响后续记忆管理用例的全局数据
  await memoryApprovals.first().getByRole("button", { name: "拒绝", exact: true }).click();
  await expect(page.getByText("已取消保存，记忆保持不变。", { exact: false })).toBeVisible();

  // 默认会话历史按日期分组，可切回之前的对话
  await projectSessionButton.click();
  await page.getByRole("button", { name: "选择默认会话", exact: true }).click();
  await expect(sessionsPanel).toContainText("今天");
  await expect(sessionsPanel).toContainText("先聊聊选题");
  await expect(sessionsPanel).toContainText("请记住我喜欢口语化表达");
  await page.getByRole("button", { name: "选择会话 先聊聊选题" }).click();
  await expect(sessionsPanel).toHaveCount(0);
  await expect(sidebar.locator('section[aria-label^="对话运行"]')).toContainText("先聊聊选题");
  await expect(sidebar.locator('section[aria-label^="对话运行"]')).not.toContainText(
    "请记住我喜欢口语化表达",
  );
  await assertNoHorizontalOverflow(page);
});

test("助手侧栏可拖拽与键盘调节宽度、持久化并为主内容预留空间", async ({ page }) => {
  await createProject(page, "缩放测试项目", "缩放测试母稿正文。");
  await openAssistant(page);
  const sidebar = page.getByTestId("assistant-sidebar");
  const handle = page.getByRole("separator", { name: "调整助手侧栏宽度" });

  await expect(handle).toBeVisible();
  await expect(handle).toHaveAttribute("aria-orientation", "vertical");
  await expect(handle).toHaveAttribute("aria-valuemin", "360");
  await expect(handle).toHaveAttribute("aria-valuemax", "760");

  const initialBox = await sidebar.boundingBox();
  expect(initialBox?.width ?? 0).toBeCloseTo(440, 0);
  await expect
    .poll(async () => {
      const padding = await page
        .locator(".app-content")
        .evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingRight));
      return Math.round(padding);
    })
    .toBeGreaterThanOrEqual(452);

  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const startX = box!.x + box!.width / 2;
  const startY = box!.y + box!.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX - 160, startY, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(600);
  await expect(handle).toHaveAttribute("aria-valuenow", "600");
  expect(
    Number(await page.evaluate(() => window.localStorage.getItem("workbench:assistant-width"))),
  ).toBe(600);

  await page.reload();
  await openAssistant(page);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(600);

  await handle.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(560);
  await page.keyboard.press("Home");
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(360);
  await page.keyboard.press("End");
  await expect.poll(async () => Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(760);
  await expect(handle).toHaveAttribute("aria-valuenow", "760");
  expect(
    Number(await page.evaluate(() => window.localStorage.getItem("workbench:assistant-width"))),
  ).toBe(760);

  await assertNoHorizontalOverflow(page);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("助手按钮唤出全屏侧栏，默认新会话，可收起且无横向滚动", async ({ page }) => {
    await createProject(page, "手机端 Agent 项目", "手机端的母稿正文。");
    const openButton = page.getByRole("button", { name: "打开助手" });
    const heading = page.getByRole("heading", { name: "Agent 助手" });

    await expect(openButton).toBeVisible();
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await expect(heading).toBeHidden();
    await assertNoHorizontalOverflow(page);

    await openButton.click();
    await expect(openButton).toHaveCount(0);
    await expect(heading).toBeVisible();
    const sidebar = page.getByTestId("assistant-sidebar");
    const box = await sidebar.boundingBox();
    expect(box?.x ?? -1).toBeCloseTo(0, 0);
    expect(box?.width ?? 0).toBeCloseTo(390, 0);
    await expect(page.getByRole("separator", { name: "调整助手侧栏宽度" })).toBeHidden();
    await expect(page.getByTestId("assistant-project-session-button")).toContainText(
      "手机端 Agent 项目",
    );
    await page.getByTestId("assistant-project-session-button").click();
    await expect(page.getByTestId("assistant-sessions-title")).toHaveText("项目");
    await expect(page.getByTestId("assistant-sessions-panel")).toContainText("默认会话");
    await page.getByTestId("assistant-project-session-button").click();
    await expect(page.getByText("新会话还没有对话", { exact: false })).toBeVisible();
    await expect(page.getByLabel("给 Agent 的消息")).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "收起助手" }).click();
    await expect(heading).toBeHidden();
    await expect(openButton).toBeVisible();
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await assertNoHorizontalOverflow(page);
  });
});
