import { expect, test } from "@playwright/test";
import { assertNoHorizontalOverflow, createProject, uniqueTitle } from "./helpers";

test("检查面板展示硬上限拦截、规格软建议与合规风险，编辑保存后重新检查结果更新", async ({ page }) => {
  const title = uniqueTitle("早起检查");
  await createProject(page, title, "第一，早睡。第二，少看手机。");
  await page.getByTestId("project-step-nav").getByRole("link", { name: "平台版本" }).click();
  await expect(page.getByRole("heading", { name: "小红书版本" })).toBeVisible();
  await expect(
    page.getByText("初始化并保存该平台版本后，这里会显示规格与合规检查结果。"),
  ).toBeVisible();

  await page.getByRole("button", { name: "从主稿初始化" }).click();
  await page.getByLabel("标题候选 1").fill("早起一");
  await page.getByLabel("标题候选 2").fill("早起二");
  await page.getByLabel("标题候选 3").fill("早起三");
  await page.getByLabel("正文/口播稿").fill("第一，早睡。第二，少看手机。");
  await page.getByLabel("标签").fill("早起\n效率");
  await page.getByLabel("简介").fill("普通简介");
  await page.getByLabel("封面文案").fill("普通封面");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  const panel = page.getByRole("complementary", { name: "发布前检查面板" });
  await expect(panel.getByRole("heading", { name: "发布前检查" })).toBeVisible();
  await expect(panel.getByText("规则版检查 · 不调用模型、不创建 Agent 运行")).toBeVisible();
  await expect(panel.getByText("硬上限超限 0")).toBeVisible();
  await expect(panel.getByText("软建议提醒 0")).toBeVisible();
  await expect(panel.getByText("合规命中 0")).toBeVisible();
  await expect(panel.getByText(/以平台发布页实际提示为准/).first()).toBeVisible();
  await expect(panel.getByText("硬上限").first()).toBeVisible();
  await expect(panel.getByText("软建议").first()).toBeVisible();
  await expect(panel.getByText("待核实").first()).toBeVisible();
  await expect(panel.getByText("来源：平台公开规则整理（待核实）").first()).toBeVisible();
  await expect(
    panel.getByText("来源：小红书创作服务平台发布页校验（2026-12-27 核对）").first(),
  ).toBeVisible();
  await expect(panel.getByText(/更新于/).first()).toBeVisible();
  await expect(panel.getByText("未命中词表规则。")).toBeVisible();
  await expect(panel.getByText("AI 生成内容标识提醒")).toBeVisible();
  await expect(panel.getByText("版权/水印提示")).toBeVisible();
  await expect(panel.getByText(/不是法律意见，也不承诺内容不会被处置/)).toBeVisible();
  await assertNoHorizontalOverflow(page);

  const recheckForm = panel.locator("form");
  const recheckButton = panel.getByRole("button", { name: "重新检查" });
  let previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await expect(panel.getByText("已重新检查")).toBeVisible();

  const titleRule = panel.locator("li").filter({ hasText: "标题长度" });
  await expect(titleRule).toContainText("硬上限");
  await expect(titleRule).toContainText("通过");
  await expect(titleRule).not.toContainText("待核实");
  await expect(titleRule).toContainText("来源：小红书创作服务平台发布页校验（2026-12-27 核对）");

  const longTitle = "这是一个超过二十个字的标题用来测试硬上限拦截效果";
  expect(Array.from(longTitle)).toHaveLength(24);
  await page.getByLabel("标题候选 1").fill(longTitle);
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(
    page.getByText("存在硬性规格超限，无法保存：标题长度当前 24、上限 20"),
  ).toBeVisible();
  await expect(page.getByText("平台版本已保存。")).toHaveCount(0);
  await expect(panel.getByText("硬上限超限 0")).toBeVisible();
  await expect(panel.getByText("合规命中 0")).toBeVisible();
  await expect(panel.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();

  const longIntro = "简".repeat(101);
  await page.getByLabel("标题候选 1").fill("早起一");
  await page.getByLabel("正文/口播稿").fill("这是全网第一的早起方法，加我微信了解。");
  await page.getByLabel("简介").fill(longIntro);
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  await expect(panel.getByText("硬上限超限 0")).toBeVisible();
  await expect(panel.getByText("软建议提醒 1")).toBeVisible();
  await expect(panel.getByText("合规命中 2")).toBeVisible();
  await expect(panel.getByText("当前 101 字 / 上限 100 字", { exact: true })).toBeVisible();
  await expect(panel.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();

  const introRule = panel.locator("li").filter({ hasText: "简介长度" });
  await expect(introRule).toContainText("软建议");
  await expect(introRule).toContainText("待核实");
  await expect(introRule).toContainText("警告");
  await expect(introRule).toContainText("超出软建议上限");
  await expect(introRule).toContainText("来源：平台公开规则整理（待核实）");
  await expect(introRule).toContainText("更新于");
  await expect(titleRule).toContainText("硬上限");
  await expect(titleRule).toContainText("通过");

  await expect(panel.getByText("全网第一", { exact: true })).toBeVisible();
  const absoluteHit = panel.locator("li").filter({ hasText: "全网第一" });
  await expect(absoluteHit).toContainText("广告法极限词");
  await expect(absoluteHit).toContainText("高风险");
  await expect(absoluteHit).toContainText("正文/口播稿 第 3 个字");
  await expect(absoluteHit).toContainText("修改建议：删除或替换绝对化");
  await expect(absoluteHit).toContainText("来源：《广告法》第九条");
  await expect(absoluteHit).not.toContainText("待核实");

  await expect(panel.getByText("加我微信", { exact: true })).toBeVisible();
  const contactHit = panel.locator("li").filter({ hasText: "加我微信" });
  await expect(contactHit).toContainText("站外引流/联系方式");
  await expect(contactHit).toContainText("中风险");
  await expect(contactHit).toContainText("正文/口播稿 第 13 个字");
  await expect(contactHit).toContainText("修改建议：避免直接留联系方式");
  await expect(contactHit).toContainText("来源：抖音社区自律公约（恶意导流）等平台规则整理");
  await expect(contactHit).toContainText("待核实");

  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  previousCheckedAt = (await recheckForm.getAttribute("data-checked-at")) ?? "initial";
  await expect(panel.getByText("已重新检查")).toBeVisible();

  await page.getByLabel("标题候选 1").fill("早起一");
  await page.getByLabel("正文/口播稿").fill("第一，早睡。第二，少看手机。");
  await page.getByLabel("简介").fill("普通简介");
  await page.getByRole("button", { name: "保存平台版本" }).click();
  await expect(page.getByText("平台版本已保存。")).toBeVisible();

  await expect(panel.getByText("硬上限超限 0")).toBeVisible();
  await expect(panel.getByText("软建议提醒 0")).toBeVisible();
  await expect(panel.getByText("合规命中 0")).toBeVisible();
  await expect(panel.getByText("当前 3 字 / 上限 20 字", { exact: true })).toBeVisible();
  await expect(panel.getByText("当前 4 字 / 上限 100 字", { exact: true })).toBeVisible();
  await expect(panel.getByText("未命中词表规则。")).toBeVisible();
  await expect(panel.getByText("全网第一")).toHaveCount(0);
  await expect(panel.getByText("加我微信")).toHaveCount(0);

  await recheckButton.click();
  await expect(recheckForm).not.toHaveAttribute("data-checked-at", previousCheckedAt);
  await expect(panel.getByText("已重新检查")).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
