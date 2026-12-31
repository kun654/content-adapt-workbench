import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow } from "./helpers";

test("模型设置在默认 fake 配置下正常渲染并可测试连接", async ({ page }) => {
  await page.goto("/settings/model");

  await expect(page.getByRole("link", { name: "AI 助手" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByTestId("model-provider")).toContainText("演示模型");
  await expect(page.getByTestId("model-name")).toHaveText("fake-model");
  await expect(page.getByTestId("model-base-url")).toContainText("不需要");
  await expect(page.getByTestId("model-api-key-status")).toHaveText("未配置");
  await expect(page.getByTestId("model-config-valid")).toContainText("模型配置完整");

  await page.getByTestId("model-test-button").click();
  await expect(page.getByTestId("model-test-result")).toContainText("连接成功");
  await expect(page.getByTestId("model-test-result")).toContainText("fake-model");

  await assertNoHorizontalOverflow(page);
});
