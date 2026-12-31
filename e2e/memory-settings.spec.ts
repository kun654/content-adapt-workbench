import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

test("风格偏好与记忆管理页可保存偏好、新建编辑软删除并查看版本历史", async ({ page }) => {
  await page.goto("/settings/memory");

  await expect(page.getByRole("link", { name: "记忆管理" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByTestId("preferences-revision")).toContainText("1");

  await page.getByLabel("语气").fill("克制冷静");
  await page.getByLabel("篇幅").selectOption("short");
  await page.getByLabel("emoji 使用").selectOption("avoid");
  await page.getByLabel("禁用词（每行一条）").fill("绝对");
  await page.getByRole("button", { name: "保存风格偏好" }).click();
  await expect(page.getByTestId("preferences-revision")).toContainText("2");
  await expect(page.getByTestId("preferences-message")).toContainText(
    "风格偏好已保存（版本 2）",
  );

  const content = "测试记忆：标题开头用具体生活场景切入";
  const editedContent = "测试记忆：标题开头用具体生活场景切入（已编辑）";
  await page.getByLabel("内容（一条只放一个结论）").fill(content);
  await page.getByLabel("重要度").selectOption("4");
  await page.getByRole("button", { name: "新建记忆" }).click();
  await expect(page.getByText("记忆已保存（版本 1）。")).toBeVisible();

  const entry = page.getByTestId("memory-entry").filter({ hasText: content }).first();
  await expect(entry).toBeVisible();
  await expect(entry).toContainText("来源：手动");
  await expect(entry).toContainText("重要度");

  await entry.getByText("编辑记忆").click();
  const editForm = entry.locator("form").filter({
    has: page.getByRole("button", { name: "保存修改" }),
  });
  await editForm.getByLabel("内容").fill(editedContent);
  await editForm.getByRole("button", { name: "保存修改" }).click();
  await expect(entry).toContainText(editedContent);
  await expect(entry).toContainText("记忆已更新（版本 2）。");

  await entry.getByText(/版本历史/).click();
  await expect(entry.getByLabel("版本历史")).toContainText("v2 · 更新");
  await expect(entry.getByLabel("版本历史")).toContainText("v1 · 创建");

  await entry.getByRole("button", { name: "删除", exact: true }).click();
  await expect(
    page.getByTestId("memory-entry").filter({ hasText: editedContent }),
  ).toHaveCount(0);
  const deleted = page
    .getByTestId("deleted-memory-entry")
    .filter({ hasText: editedContent });
  await expect(deleted).toHaveCount(1);
  await expect(deleted).toContainText("v3 · 删除");

  await page.reload();
  await expect(page.getByTestId("preferences-revision")).toContainText("2");
  await expect(page.getByLabel("语气")).toHaveValue("克制冷静");
  await assertNoHorizontalOverflow(page);
});
