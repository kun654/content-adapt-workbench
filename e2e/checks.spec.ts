import { expect, test } from "@playwright/test";
import {
  assertNoHorizontalOverflow,
  createProject,
  openVariantsStep,
  uniqueTitle,
} from "./helpers";

test("检查面板展示硬上限拦截、规格与合规风险，编辑保存后重新检查结果更新", async ({ page }) => {
  const title = uniqueTitle("早起检查");
  await createProject(page, title, "第一，早睡。第二，少看手机。");
  await openVariantsStep(page);
  await expect(page.getByTestId("variant-check-fold")).toContainText("生成并保存内容后可查看规格与合规检查");

  await page.getByRole("button", { name: "批量生成所选内容" }).click();
  await expect(page.getByRole("status")).toContainText("已为 4 个平台生成基础内容");
  await page.getByRole("tab", { name: /小红书/ }).click();

  await page.locator("#editor-title-xiaohongshu").fill("早起一");
  await page.locator("#editor-body-xiaohongshu").fill("第一，早睡。第二，少看手机。");
  await page.locator("#editor-tags-xiaohongshu").fill("早起 效率");
  await page.locator("#editor-cover-xiaohongshu").fill("普通封面");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  const fold = page.getByTestId("variant-check-fold");
  await fold.locator("summary").click();
  await expect(fold.getByRole("heading", { name: "发布前检查" })).toBeVisible();
  await expect(fold.getByText("规则版检查 · 不调用模型、不创建 Agent 运行")).toBeVisible();
  await expect(fold.getByText("硬上限超限 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("软建议提醒 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("合规命中 0", { exact: true })).toBeVisible();
  await expect(fold.getByText(/以平台发布页实际提示为准/).first()).toBeVisible();
  await expect(fold.getByText("硬上限").first()).toBeVisible();
  await expect(fold.getByText("待核实").first()).toBeVisible();
  await expect(fold.getByText("来源：平台公开规则整理（待核实）").first()).toBeVisible();
  await expect(
    fold.getByText("来源：小红书创作服务平台发布页校验（2026-12-27 核对）").first(),
  ).toBeVisible();
  await expect(fold.getByText(/更新于/).first()).toBeVisible();
  await expect(fold.getByText("未命中词表规则。")).toBeVisible();
  await expect(fold.getByText("AI 生成内容标识提醒")).toBeVisible();
  await expect(fold.getByText("版权/水印提示")).toBeVisible();
  await expect(fold.getByText(/不是法律意见，也不承诺内容不会被处置/)).toBeVisible();
  await assertNoHorizontalOverflow(page);

  const recheckForm = fold.locator("form").first();
  const recheckButton = fold.getByRole("button", { name: "重新检查" });
  let previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await expect(fold.getByText("已重新检查")).toBeVisible();

  const titleRule = fold.locator("li").filter({ hasText: "标题长度" });
  await expect(titleRule).toContainText("硬上限");
  await expect(titleRule).toContainText("通过");
  await expect(titleRule).not.toContainText("待核实");
  await expect(titleRule).toContainText("来源：小红书创作服务平台发布页校验（2026-12-27 核对）");

  const longTitle = "这是一个超过二十个字的标题用来测试硬上限拦截效果";
  expect(Array.from(longTitle)).toHaveLength(24);
  await page.locator("#editor-title-xiaohongshu").fill(longTitle);
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(
    page.getByText("存在硬性规格超限，无法保存：标题长度当前 24、上限 20"),
  ).toBeVisible();
  await expect(page.getByText("各平台内容已保存。")).toHaveCount(0);
  await expect(fold.getByText("硬上限超限 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("合规命中 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();

  await page.locator("#editor-title-xiaohongshu").fill("早起一");
  await page.locator("#editor-body-xiaohongshu").fill("这是全网第一的早起方法，加我微信了解。");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  await expect(fold.getByText("硬上限超限 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("软建议提醒 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("合规命中 2", { exact: true })).toBeVisible();
  await expect(fold.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();
  await expect(titleRule).toContainText("硬上限");
  await expect(titleRule).toContainText("通过");

  await expect(fold.getByText("全网第一", { exact: true })).toBeVisible();
  const absoluteHit = fold.locator("li").filter({ hasText: "全网第一" });
  await expect(absoluteHit).toContainText("广告法极限词");
  await expect(absoluteHit).toContainText("高风险");
  await expect(absoluteHit).toContainText("正文/口播稿 第 3 个字");
  await expect(absoluteHit).toContainText("修改建议：删除或替换绝对化");
  await expect(absoluteHit).toContainText("来源：《广告法》第九条");
  await expect(absoluteHit).not.toContainText("待核实");

  await expect(fold.getByText("加我微信", { exact: true })).toBeVisible();
  const contactHit = fold.locator("li").filter({ hasText: "加我微信" });
  await expect(contactHit).toContainText("站外引流/联系方式");
  await expect(contactHit).toContainText("中风险");
  await expect(contactHit).toContainText("正文/口播稿 第 13 个字");
  await expect(contactHit).toContainText("修改建议：避免直接留联系方式");
  await expect(contactHit).toContainText("来源：抖音社区自律公约（恶意导流）等平台规则整理");
  await expect(contactHit).toContainText("待核实");

  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await expect(fold.getByText("已重新检查")).toBeVisible();

  await page.locator("#editor-title-xiaohongshu").fill("早起一");
  await page.locator("#editor-body-xiaohongshu").fill("第一，早睡。第二，少看手机。");
  await page.getByRole("button", { name: "保存内容" }).click();
  await expect(page.getByRole("status").filter({ hasText: "各平台内容已保存。" })).toBeVisible();

  await expect(fold.getByText("硬上限超限 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("软建议提醒 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("合规命中 0", { exact: true })).toBeVisible();
  await expect(fold.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();
  await expect(fold.getByText("未命中词表规则。")).toBeVisible();
  await expect(fold.getByText("全网第一")).toHaveCount(0);
  await expect(fold.getByText("加我微信")).toHaveCount(0);

  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  await expect(fold.getByText("已重新检查")).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
