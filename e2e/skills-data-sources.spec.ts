import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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

test.beforeAll(async () => {
  await startWorker();
});

test.afterAll(async () => {
  await stopWorker();
});

async function sendChat(page: import("@playwright/test").Page, message: string) {
  const openButton = page.getByRole("button", { name: "打开助手" });
  if (await openButton.isVisible()) {
    await openButton.click();
  }
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await page.getByLabel("给 Agent 的消息").fill(message);
  await page.getByRole("button", { name: "发送", exact: true }).click();
}

test("运营技能：内置列表、自定义技能版本、启用注入 PromptPlan、停用后新运行不含", async ({
  page,
}) => {
  await page.goto("/settings/skills");
  await expect(page.getByRole("heading", { name: "运营技能", level: 1 })).toBeVisible();
  for (const name of ["小红书运营", "公众号长文", "多平台适配", "运营周报", "发布前合规检查"]) {
    await expect(
      page.getByTestId("skill-item").filter({ hasText: name }),
   ).toBeVisible();
  }
  await assertNoHorizontalOverflow(page);

  const createForm = page.getByTestId("skill-create-form");
  await createForm.getByLabel("技能名称").fill("E2E 标记技能");
  await createForm.getByLabel("技能标识（slug，可选）").fill("e2e-marker-skill");
  await createForm.getByLabel("描述").fill("E2E 注入测试");
  await createForm
    .getByLabel("技能正文（Markdown 提示词）")
    .fill("请始终用一句话回答。E2E_SKILL_MARKER_SKILL_123");
  await createForm.getByRole("button", { name: "保存技能" }).click();
  await expect(createForm.getByText(/已创建/)).toBeVisible();

  const item = page.getByTestId("skill-item").filter({ hasText: "e2e-marker-skill" });
  await expect(item).toContainText("E2E 标记技能");
  await expect(item).toContainText("v1");
  await expect(item).toContainText("已启用");

  // 编辑自定义技能递增版本并保留版本历史
  const editForm = item.getByTestId("skill-edit-form");
  await item.locator("summary", { hasText: "编辑技能" }).click();
  await editForm.getByLabel("技能名称").fill("E2E 标记技能 v2");
  await editForm.getByLabel("技能正文（Markdown 提示词）").fill(
    "请始终用一句话回答。E2E_SKILL_MARKER_SKILL_123 v2",
  );
  await editForm.getByRole("button", { name: "保存修改" }).click();
  await expect(editForm.getByText(/已保存为 v2/)).toBeVisible();
  await expect(item).toContainText("v2");
  await item.locator("summary", { hasText: "版本历史" }).click();
  const history = item.getByLabel("技能版本历史");
  await expect(history).toContainText("v2");
  await expect(history).toContainText("v1");
  await expect(history).toContainText("E2E 注入测试");

  // 新建项目运行：PromptPlan 注入技能正文，假模型回显标记
  await createProject(page, "技能注入项目", "母稿正文。");
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await page.getByTestId("assistant-composer-plus").click();
  const skillPicker = page.getByTestId("assistant-skill-picker");
  await expect(skillPicker).toContainText("技能：自动");
  await skillPicker.click();
  await page.getByLabel("选择技能 E2E 标记技能 v2").check();
  await expect(skillPicker).toContainText("技能：1 项");
  await sendChat(page, "请按技能回复");
  await expect(page.getByText("已按技能执行：E2E_SKILL_MARKER_SKILL_123")).toBeVisible();

  // 停用技能后新运行不再注入
  await page.goto("/settings/skills");
  const disableItem = page.getByTestId("skill-item").filter({ hasText: "e2e-marker-skill" });
  await disableItem.getByRole("button", { name: "停用", exact: true }).click();
  await expect(disableItem).toContainText("已停用");

  await createProject(page, "技能停用项目", "另一篇母稿。");
  await sendChat(page, "请按技能回复");
  await expect(
    page.getByText("请告诉我需要适配平台、重生成版本还是检查内容。"),
  ).toBeVisible();
  await expect(page.getByText("已按技能执行：E2E_SKILL_MARKER_SKILL_123")).toHaveCount(0);
});

test("MCP 数据源：添加不回显 env、测试连接、保存授权、写入只生成待确认任务并人工确认执行一次", async ({
  page,
}) => {
  const secret = "e2e-secret-value-xyz";
  const logPath = path.join(os.tmpdir(), `workbench-e2e-mcp-${Date.now()}.log`);
  fs.rmSync(logPath, { force: true });
  const fixturePath = path.resolve(process.cwd(), "scripts/mcp-fixture-server.mjs");

  await page.goto("/settings/data-sources");
  await expect(page.getByRole("heading", { name: "外部数据源（MCP）", level: 1 })).toBeVisible();
  const createForm = page.getByTestId("data-source-create-form");
  await createForm.getByLabel("数据源名称").fill("E2E 夹具数据源");
  await createForm.getByLabel("启动命令").fill(process.execPath);
  await createForm.getByLabel("启动参数（每行一个）").fill(fixturePath);
  await createForm
    .getByLabel("环境变量（每行 KEY=VALUE，可选）")
    .fill(`FIXTURE_LOG_PATH=${logPath}\nFIXTURE_ACCOUNT_NOTE=${secret}\nFIXTURE_SLOW_MS=700`);
  await createForm.getByRole("button", { name: "添加数据源" }).click();
  await expect(createForm.getByText(/已添加/)).toBeVisible();

  const item = page.getByTestId("data-source-item").filter({ hasText: "E2E 夹具数据源" });
  await expect(item).toContainText("FIXTURE_ACCOUNT_NOTE");
  expect(await item.textContent()).not.toContain(secret);

  // 刷新后 env 值仍不回显
  await page.reload();
  expect(await page.content()).not.toContain(secret);
  await expect(item).toContainText("FIXTURE_ACCOUNT_NOTE");

  await item.getByRole("button", { name: "测试连接" }).click();
  await expect(item).toContainText("状态：已连接");
  const grantsForm = item.getByTestId("data-source-grants-form");
  await expect(grantsForm.getByTestId("grant-tool-item")).toHaveCount(4);
  await expect(grantsForm.getByLabel("启用 search_public_notes")).toBeChecked();
  await expect(grantsForm.getByLabel("启用 read_account_stats")).not.toBeChecked();
  await expect(grantsForm.getByLabel("启用 write_note")).not.toBeChecked();

  // 只开启写工具的提议授权（不开启账号只读）
  await grantsForm.getByLabel("启用 write_note").check();
  await grantsForm.getByRole("button", { name: "保存授权" }).click();
  await expect(grantsForm.getByText(/工具授权已保存/)).toBeVisible();

  await page.reload();
  expect(await page.content()).not.toContain(secret);
  await assertNoHorizontalOverflow(page);

  // 对话触发写入提议：只创建待执行任务，不调用 MCP
  await createProject(page, "MCP 任务项目", "母稿正文。");
  await page.getByRole("button", { name: "打开助手" }).click();
  await expect(page.getByRole("heading", { name: "Agent 助手" })).toBeVisible();
  await page.getByTestId("assistant-composer-plus").click();
  const mcpPicker = page.getByTestId("assistant-mcp-picker");
  await expect(mcpPicker).toContainText("MCP：自动");
  await mcpPicker.click();
  await page.getByLabel("选择 MCP E2E 夹具数据源").check();
  await expect(mcpPicker).toContainText("MCP：1 个");
  await sendChat(page, "请写一条 MCP 笔记");
  await expect(
    page.getByText("已创建待执行任务，请到数据源设置页人工确认后再执行。"),
  ).toBeVisible();
  expect(fs.existsSync(logPath)).toBe(false);

  // 人工逐条确认后服务端才执行一次
  await page.goto("/settings/data-sources");
  const actionItem = page
    .getByTestId("external-action-item")
    .filter({ hasText: "write_note" })
    .first();
  await expect(actionItem).toContainText("待确认");
  await expect(actionItem).toContainText("MCP 测试笔记");
  await actionItem.getByRole("button", { name: "确认执行" }).click();
  await expect(actionItem).toContainText("已执行");
  expect(fs.existsSync(logPath)).toBe(true);
  const lines = fs.readFileSync(logPath, "utf8").trim().split("\n");
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain("MCP 测试笔记");

  // 刷新后仍为已执行且未重复执行
  await page.reload();
  const reloadedAction = page
    .getByTestId("external-action-item")
    .filter({ hasText: "write_note" })
    .first();
  await expect(reloadedAction).toContainText("已执行");
  await expect(reloadedAction.getByRole("button", { name: "确认执行" })).toHaveCount(0);
  expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);

  fs.rmSync(logPath, { force: true });
});
