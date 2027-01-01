import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

const SETTINGS_TABS = [
  { href: "/settings/model", label: "AI 助手", heading: "AI 助手" },
  { href: "/settings/connections", label: "平台与同步", heading: "平台与同步" },
  { href: "/settings/data-sources", label: "MCP 服务", heading: "MCP 服务" },
  { href: "/settings/skills", label: "技能", heading: "技能" },
  { href: "/settings/data", label: "数据与导入", heading: "数据与导入" },
  { href: "/settings/developer", label: "开发者选项", heading: "开发者选项" },
];

test("设置六分区导航、模型配置保存不回显 Key、助手偏好持久化", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/model$/);
  await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "设置导航" });
  for (const tab of SETTINGS_TABS) {
    await expect(nav.getByRole("link", { name: tab.label, exact: true })).toBeVisible();
  }

  for (const tab of SETTINGS_TABS) {
    await nav.getByRole("link", { name: tab.label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${tab.href.replaceAll("/", "\\/")}$`));
    await expect(page.getByRole("heading", { name: tab.heading, level: 2 })).toBeVisible();
    await expect(
      nav.getByRole("link", { name: tab.label, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }

  // 模型配置：保存后刷新仍生效，Key 只写不读
  await page.goto("/settings/model");
  const secret = "sk-settings-e2e-secret-987";
  await page.getByLabel("提供方").selectOption("deepseek");
  await page.getByLabel("模型名").fill("deepseek-chat");
  await page.getByLabel("API Key").fill(secret);
  await page.getByRole("button", { name: "保存模型配置" }).click();
  await expect(page.getByTestId("model-save-message")).toContainText("模型配置已保存");
  expect(await page.content()).not.toContain(secret);
  await page.reload();
  await expect(page.getByTestId("model-provider")).toHaveText("DeepSeek");
  await expect(page.getByTestId("model-name")).toHaveText("deepseek-chat");
  await expect(page.getByTestId("model-api-key-status")).toHaveText("已配置");
  expect(await page.content()).not.toContain(secret);
  await expect(page.getByLabel("API Key")).toHaveValue("");

  // 恢复演示模型，避免影响其他用例
  await page.getByLabel("提供方").selectOption("demo");
  await page.getByRole("button", { name: "保存模型配置" }).click();
  await expect(page.getByTestId("model-save-message")).toContainText("模型配置已保存");
  await page.reload();
  await expect(page.getByTestId("model-provider")).toContainText("演示模型");
  await expect(page.getByTestId("model-name")).toHaveText("fake-model");
  await expect(page.getByTestId("model-api-key-status")).toHaveText("未配置");
  await page.getByTestId("model-test-button").click();
  await expect(page.getByTestId("model-test-result")).toContainText("连接成功");

  // 助手偏好：持久化；发布前确认强制开启不可关闭
  const showPoints = page.getByRole("switch", { name: "生成前先给要点" });
  await expect(showPoints).toHaveAttribute("aria-checked", "true");
  await showPoints.click();
  await expect(showPoints).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("assistant-prefs-message")).toContainText("助手偏好已保存");
  const confirmPublish = page.getByRole("switch", { name: "发布前始终让我确认" });
  await expect(confirmPublish).toHaveAttribute("aria-checked", "true");
  await confirmPublish.click();
  await expect(confirmPublish).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("assistant-prefs-message")).toContainText("不能关闭");
  await page.reload();
  await expect(page.getByRole("switch", { name: "生成前先给要点" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByRole("switch", { name: "发布前始终让我确认" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("switch", { name: "生成前先给要点" }).click();
  await expect(page.getByTestId("assistant-prefs-message")).toContainText("助手偏好已保存");
  await assertNoHorizontalOverflow(page);
});

test("平台与同步：同步方式、时间点、间隔与内容范围真实持久化", async ({ page }) => {
  await page.goto("/settings/connections");
  const modeGroup = page.getByRole("group", { name: "同步方式" });
  await expect(modeGroup.getByRole("button", { name: "每天定时" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("sync-time-chip-09:00")).toBeVisible();
  await expect(page.getByTestId("sync-time-chip-18:00")).toBeVisible();

  await page.getByLabel("新增同步时间").fill("21:30");
  await page.getByRole("button", { name: "添加时间" }).click();
  await expect(page.getByTestId("sync-time-chip-21:30")).toBeVisible();
  await expect(page.getByTestId("sync-settings-message")).toContainText("已添加同步时间 21:30");

  await page.getByLabel("新增同步时间").fill("21:30");
  await page.getByRole("button", { name: "添加时间" }).click();
  await expect(page.getByTestId("sync-settings-message")).toContainText("已经添加过了");

  const followersScope = page.getByRole("button", { name: "粉丝数据" });
  await expect(followersScope).toHaveAttribute("aria-pressed", "true");
  await followersScope.click();
  await expect(followersScope).toHaveAttribute("aria-pressed", "false");

  await page.reload();
  await expect(page.getByTestId("sync-time-chip-21:30")).toBeVisible();
  await expect(page.getByRole("button", { name: "粉丝数据" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByTestId("sync-next-label")).not.toHaveText("仅手动同步");

  // 间隔同步
  await modeGroup.getByRole("button", { name: "间隔同步" }).click();
  const intervalInput = page.getByLabel("同步间隔小时数");
  await expect(intervalInput).toHaveValue("4");
  await intervalInput.fill("6");
  await expect(page.getByTestId("sync-settings-message")).toContainText("每 6 小时");
  await page.reload();
  await expect(
    page.getByRole("group", { name: "同步方式" }).getByRole("button", { name: "间隔同步" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("同步间隔小时数")).toHaveValue("6");
  await expect(page.getByTestId("sync-next-label")).toContainText("约 6 小时后");

  // 仅手动
  await page.getByRole("group", { name: "同步方式" }).getByRole("button", { name: "仅手动" }).click();
  await expect(page.getByTestId("sync-next-label")).toHaveText("仅手动同步");
  await page.reload();
  await expect(page.getByTestId("sync-next-label")).toHaveText("仅手动同步");

  // 恢复默认：间隔 4 小时、每天 09:00/18:00、粉丝数据开启
  await page.getByRole("group", { name: "同步方式" }).getByRole("button", { name: "间隔同步" }).click();
  await page.getByLabel("同步间隔小时数").fill("4");
  await expect(page.getByTestId("sync-settings-message")).toContainText("每 4 小时");
  await page.getByRole("group", { name: "同步方式" }).getByRole("button", { name: "每天定时" }).click();
  await page.getByRole("button", { name: "移除 21:30" }).click();
  await expect(page.getByTestId("sync-time-chip-21:30")).toHaveCount(0);
  await page.getByRole("button", { name: "粉丝数据" }).click();
  await expect(page.getByRole("button", { name: "粉丝数据" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.getByTestId("sync-time-chip-21:30")).toHaveCount(0);
  await expect(page.getByTestId("sync-time-chip-09:00")).toBeVisible();
  await expect(page.getByTestId("sync-time-chip-18:00")).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test("MCP 服务：添加、编辑、刷新持久化并二次确认删除", async ({ page }) => {
  await page.goto("/settings/data-sources");
  await page.getByRole("button", { name: "添加 MCP", exact: true }).click();
  const createModal = page.getByTestId("mcp-create-modal");
  const createForm = createModal.getByTestId("data-source-create-form");
  await createForm.getByLabel("数据源名称").fill("设置页测试 MCP");
  await createForm.getByLabel("用途说明（可选）").fill("用于设置页持久化测试");
  await createForm.getByLabel("启动命令").fill(process.execPath);
  await createForm.getByLabel("启动参数（每行一个）").fill("scripts/mcp-fixture-server.mjs");
  await createForm.getByRole("button", { name: "添加数据源" }).click();
  await expect(createModal).toHaveCount(0);
  await expect(page.getByTestId("mcp-notice")).toContainText("已添加");

  const card = page.getByTestId("data-source-item").filter({ hasText: "设置页测试 MCP" });
  await expect(card).toContainText("用于设置页持久化测试");
  await expect(card).toContainText("stdio");
  await page.reload();
  await expect(card).toBeVisible();

  await card.getByRole("button", { name: "编辑", exact: true }).click();
  const editModal = page.getByTestId("mcp-edit-modal");
  const editForm = editModal.getByTestId("data-source-edit-form");
  await editForm.getByLabel("用途说明（可选）").fill("编辑后的用途说明");
  await editForm.getByRole("button", { name: "保存数据源" }).click();
  await expect(editModal).toHaveCount(0);
  await expect(page.getByTestId("mcp-notice")).toContainText("已保存");
  await page.reload();
  await expect(card).toContainText("编辑后的用途说明");

  await card.getByRole("button", { name: "删除", exact: true }).click();
  const deleteModal = page.getByTestId("mcp-delete-modal");
  await expect(deleteModal).toContainText("设置页测试 MCP");
  await deleteModal.getByTestId("mcp-delete-confirm").click();
  await expect(deleteModal).toHaveCount(0);
  await expect(page.getByTestId("mcp-notice")).toContainText("已移除");
  await expect(
    page.getByTestId("data-source-item").filter({ hasText: "设置页测试 MCP" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByTestId("data-source-item").filter({ hasText: "设置页测试 MCP" }),
  ).toHaveCount(0);
});

test("技能：筛选、查看内置、复制为自定义、导入 Markdown 与删除持久化", async ({ page }) => {
  await page.goto("/settings/skills");
  const filters = page.getByRole("group", { name: "技能筛选" });
  await expect(filters.getByRole("button", { name: /^全部/ })).toBeVisible();
  await expect(filters.getByRole("button", { name: /^内置/ })).toBeVisible();
  await expect(filters.getByRole("button", { name: /^自定义/ })).toBeVisible();

  const builtin = page.getByTestId("skill-item").filter({ hasText: "小红书运营" });
  await builtin.getByRole("button", { name: "查看", exact: true }).click();
  const viewModal = page.getByTestId("skill-view-modal");
  await expect(viewModal).toContainText("内置技能不能直接修改");
  await viewModal.getByRole("button", { name: "复制为自定义" }).click();
  const cloneModal = page.getByTestId("skill-clone-modal");
  const cloneForm = cloneModal.getByTestId("skill-create-form");
  await expect(cloneForm.getByLabel("技能名称")).toHaveValue("小红书运营 副本");
  await cloneForm.getByRole("button", { name: "保存技能" }).click();
  await expect(cloneModal).toHaveCount(0);
  await expect(page.getByTestId("skills-notice")).toContainText("已创建");
  const copied = page.getByTestId("skill-item").filter({ hasText: "小红书运营 副本" });
  await expect(copied).toBeVisible();
  await expect(copied).toContainText("自定义");

  await page.getByTestId("skill-import-input").setInputFiles({
    name: "imported-skill.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "---\nname: 导入测试技能\ndescription: 从文件导入\n---\n\n请始终用简洁语气回答。\n",
      "utf8",
    ),
  });
  await expect(page.getByTestId("skills-notice")).toContainText("已导入");
  const imported = page.getByTestId("skill-item").filter({ hasText: "导入测试技能" });
  await expect(imported).toContainText("从文件导入");
  await expect(imported).toContainText("v1");
  await imported.getByRole("button", { name: "编辑", exact: true }).click();
  const importedEditModal = page.getByTestId("skill-edit-modal");
  await expect(
    importedEditModal
      .getByTestId("skill-edit-form")
      .getByLabel("技能正文（Markdown 提示词）"),
  ).toHaveValue(/请始终用简洁语气回答/);
  await importedEditModal.getByRole("button", { name: "关闭" }).click();

  await page.reload();
  await expect(copied).toBeVisible();
  await expect(imported).toBeVisible();

  await filters.getByRole("button", { name: /^自定义/ }).click();
  await expect(page.getByTestId("skill-item").filter({ hasText: "小红书运营 副本" })).toBeVisible();
  await filters.getByRole("button", { name: /^内置/ }).click();
  await expect(page.getByTestId("skill-item").filter({ hasText: "小红书运营" })).toBeVisible();
  await expect(page.getByTestId("skill-item").filter({ hasText: "导入测试技能" })).toHaveCount(0);
  await filters.getByRole("button", { name: /^全部/ }).click();

  for (const name of ["小红书运营 副本", "导入测试技能"]) {
    const item = page.getByTestId("skill-item").filter({ hasText: name });
    await item.getByRole("button", { name: "删除", exact: true }).click();
    const modal = page.getByTestId("skill-delete-modal");
    await expect(modal).toContainText(name);
    await modal.getByTestId("skill-delete-confirm").click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId("skills-notice")).toContainText("已删除");
  }
  await page.reload();
  await expect(
    page.getByTestId("skill-item").filter({ hasText: "导入测试技能" }),
  ).toHaveCount(0);
});

test("数据与导入：导出范围与自动备份偏好持久化", async ({ page }) => {
  await page.goto("/settings/data");
  const prefs = page.getByTestId("export-scope-prefs");
  await expect(prefs).toHaveAttribute("aria-pressed", "false");
  await prefs.click();
  await expect(prefs).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("export-scope-message")).toContainText("导出范围已保存");

  const backup = page.getByRole("switch", { name: "每天自动备份" });
  await expect(backup).toHaveAttribute("aria-checked", "true");
  await backup.click();
  await expect(backup).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("auto-backup-message")).toContainText("已关闭自动备份偏好");

  await page.reload();
  await expect(page.getByTestId("export-scope-prefs")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch", { name: "每天自动备份" })).toHaveAttribute(
    "aria-checked",
    "false",
  );

  await page.getByTestId("export-scope-prefs").click();
  await expect(page.getByTestId("export-scope-message")).toContainText("导出范围已保存");
  await page.getByRole("switch", { name: "每天自动备份" }).click();
  await expect(page.getByTestId("auto-backup-message")).toContainText("已开启自动备份偏好");
  await page.reload();
  await expect(page.getByTestId("export-scope-prefs")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("switch", { name: "每天自动备份" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await assertNoHorizontalOverflow(page);
});

test("开发者选项：实时状态、日志说明、脱敏诊断信息与重置演示数据", async ({ page }) => {
  await page.goto("/settings/developer");
  await expect(page.getByTestId("developer-connector-status")).toHaveText("运行中");
  await expect(page.getByTestId("developer-assistant-status")).toHaveText("未运行");
  await expect(page.getByTestId("developer-app-version")).toHaveText("0.1.0");

  await page.getByRole("button", { name: "打开日志" }).click();
  const logsNote = page.getByTestId("developer-logs-note");
  await expect(logsNote).toContainText("npm run connector");
  await expect(logsNote).toContainText("npm run worker");

  await page.getByRole("button", { name: "复制诊断信息" }).click();
  await expect(page.getByTestId("developer-copy-message")).toBeVisible();
  const diagnostic = page.getByTestId("developer-diagnostic-output");
  await expect(diagnostic).toContainText("0.1.0");
  await expect(diagnostic).toContainText("data/workbench.db");
  expect(await diagnostic.textContent()).not.toMatch(/[A-Za-z]:\\\\/);
  expect(await diagnostic.textContent()).not.toContain("sk-");

  const resetButton = page.getByRole("button", { name: "重置演示数据" });
  await expect(resetButton).toBeEnabled();
  await resetButton.click();
  await expect(page.getByTestId("developer-demo-message")).toContainText("已加载演示数据");

  const memoryLink = page.getByRole("link", { name: "记忆管理", exact: true });
  await expect(memoryLink).toBeVisible();
  await memoryLink.click();
  await expect(page).toHaveURL(/\/settings\/memory$/);
});

test.describe("手机视口", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("设置六分区在手机宽度下无横向溢出", async ({ page }) => {
    for (const tab of SETTINGS_TABS) {
      await page.goto(tab.href);
      await expect(page.getByRole("heading", { name: "设置", level: 1 })).toBeVisible();
      await expect(page.getByRole("heading", { name: tab.heading, level: 2 })).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }
  });
});
