import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  type ModelRuntime,
} from "@/lib/ai";
import { getDb } from "@/lib/db";
import { weeklyReports } from "@/lib/db/schema";
import { getVariant, listVariants } from "@/lib/content/service";
import { checkVariantCompliance } from "@/lib/content/rules/service";
import { createManualMemory, listMemoryEntries } from "@/lib/memory/entries";
import { getStylePreferences, updateStylePreferences } from "@/lib/memory/preferences";
import { setupAgentDatabase, type AgentTestDatabase } from "@/lib/agent/test-helpers";
import { createProject } from "@/lib/projects/service";
import { prepareWeeklyReport } from "@/lib/report/service";
import {
  generatePlatformVariants,
  generateWeeklyReportWithAi,
  regeneratePlatformVariant,
  selectVariantTitleWithLearning,
  suggestCompliance,
  updateVariantWithLearning,
} from "./index";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-ai-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(async () => {
  testDb.reset();
  const db = await getDb();
  db.delete(weeklyReports).run();
});

function draft(platform: string, suffix = "") {
  const names: Record<string, string> = {
    xiaohongshu: "小红书",
    wechat: "公众号",
    douyin: "抖音",
    shipinhao: "视频号",
  };
  const name = names[platform] ?? platform;
  return {
    platform,
    titleCandidates: [`${name}标题一${suffix}`, `${name}标题二${suffix}`, `${name}标题三${suffix}`],
    body: `第一，早睡。\n第二，少刷手机。${suffix}`,
    tags: ["早起", "效率"],
    intro: `${name}简介${suffix}`,
    coverText: `${name}封面${suffix}`,
  };
}

function captureRuntime(responseText: string): {
  runtime: ModelRuntime;
  requests: Array<{ system: string; user: string }>;
} {
  const requests: Array<{ system: string; user: string }> = [];
  const base = createFakeModelRuntime({
    responses: [fauxAssistantMessage(responseText)],
  });
  const runtime: ModelRuntime = {
    ...base,
    async complete(context, options) {
      const system = [
        context.systemPrompt ?? "",
        ...context.messages
          .filter((message) => message.role === "system")
          .map((message) => (typeof message.content === "string" ? message.content : "")),
      ].join("\n");
      const user = context.messages
        .filter((message) => message.role === "user")
        .map((message) => (typeof message.content === "string" ? message.content : ""))
        .join("\n");
      requests.push({ system, user });
      return base.complete(context, options);
    },
  };
  return { runtime, requests };
}

describe("AI 平台版本生成与重生成", () => {
  it("默认生成 4 个平台版本，注入平台调性、显式偏好与相关记忆，结果经校验并写入批次 1", async () => {
    const project = await createProject({ title: "早起方法", body: "早睡、少刷手机、固定起床时间。" });
    const prefs = await getStylePreferences();
    await updateStylePreferences({
      expectedRevision: prefs.revision,
      tone: "克制冷静",
      bannedWords: ["绝对"],
    });
    const memory = await createManualMemory({
      scope: "global",
      kind: "lesson",
      content: "早起方法标题用具体生活场景切入",
      idempotency_key: "wb-ai-memory-1",
    });
    expect(memory.ok).toBe(true);

    const { runtime, requests } = captureRuntime(
      JSON.stringify({
        variants: ["xiaohongshu", "wechat", "douyin", "shipinhao"].map((platform) =>
          draft(platform),
        ),
      }),
    );
    const result = await generatePlatformVariants({
      projectId: project.id,
      runtime,
    });
    expect(result.variants).toHaveLength(4);
    expect(result.variants.map((variant) => variant.platform).sort()).toEqual([
      "douyin",
      "shipinhao",
      "wechat",
      "xiaohongshu",
    ]);
    expect(result.variants.every((variant) => variant.batch === 1)).toBe(true);
    expect(result.variants.every((variant) => variant.selectedTitleIndex === 0)).toBe(true);
    expect(result.variants.every((variant) => variant.titleCandidates.length === 3)).toBe(true);
    expect(requests[0]?.system).toContain("平台适配助手");
    expect(requests[0]?.user).toContain("小红书");
    expect(requests[0]?.user).toContain("公众号");
    expect(requests[0]?.user).toContain("抖音");
    expect(requests[0]?.user).toContain("视频号");
    expect(requests[0]?.user).toContain("克制冷静");
    expect(requests[0]?.user).toContain("绝对");
    expect(requests[0]?.user).toContain("早起方法标题用具体生活场景切入");
    expect(requests[0]?.user).toContain("标题长度 ≤ 20 字（已核实硬上限）");

    const stored = await listVariants(project.id);
    expect(stored).toHaveLength(4);
    const xhs = await getVariant(project.id, "xiaohongshu");
    expect(xhs).toMatchObject({
      batch: 1,
      selectedTitleIndex: 0,
      titleCandidates: ["小红书标题一", "小红书标题二", "小红书标题三"],
    });
  });

  it("单平台重生成只递增该平台批次，其他平台保持不变", async () => {
    const project = await createProject({ title: "早起方法", body: "早睡、少刷手机。" });
    const four = JSON.stringify({
      variants: ["xiaohongshu", "wechat", "douyin", "shipinhao"].map((platform) => draft(platform)),
    });
    await generatePlatformVariants({
      projectId: project.id,
      runtime: captureRuntime(four).runtime,
    });
    const wechatBefore = await getVariant(project.id, "wechat");

    const { runtime, requests } = captureRuntime(
      JSON.stringify({ variants: [draft("xiaohongshu", "新版")] }),
    );
    const regenerated = await regeneratePlatformVariant({
      projectId: project.id,
      platform: "xiaohongshu",
      runtime,
    });
    expect(regenerated.platform).toBe("xiaohongshu");
    expect(regenerated.batch).toBe(2);
    expect(regenerated.titleCandidates[0]).toBe("小红书标题一新版");
    expect(requests[0]?.system).toContain("只重生成指定平台");
    expect(requests[0]?.user).toContain("当前版本");
    expect(await getVariant(project.id, "wechat")).toEqual(wechatBefore);
    expect((await getVariant(project.id, "douyin"))?.batch).toBe(1);
  });

  it("畸形输出与平台集合不匹配时报明确错误且旧版本保持不变", async () => {
    const project = await createProject({ title: "早起方法", body: "早睡、少刷手机。" });
    const initial = await regeneratePlatformVariant({
      projectId: project.id,
      platform: "xiaohongshu",
      runtime: captureRuntime(JSON.stringify({ variants: [draft("xiaohongshu")] })).runtime,
    });
    expect(initial.batch).toBe(1);

    await expect(
      regeneratePlatformVariant({
        projectId: project.id,
        platform: "xiaohongshu",
        runtime: captureRuntime("not-json-at-all").runtime,
      }),
    ).rejects.toThrow(/模型输出格式无效/);
    expect(await getVariant(project.id, "xiaohongshu")).toMatchObject({
      batch: 1,
      titleCandidates: initial.titleCandidates,
    });

    await expect(
      generatePlatformVariants({
        projectId: project.id,
        platforms: ["xiaohongshu", "wechat"],
        runtime: captureRuntime(JSON.stringify({ variants: [draft("xiaohongshu")] })).runtime,
      }),
    ).rejects.toThrow(/模型输出平台不匹配/);
    expect((await getVariant(project.id, "xiaohongshu"))?.batch).toBe(1);
    expect(await getVariant(project.id, "wechat")).toBeNull();
  });

  it("任一平台超出硬性规格时整批拒绝，不写入任何平台", async () => {
    const project = await createProject({ title: "早起方法", body: "早睡、少刷手机。" });
    const existing = await regeneratePlatformVariant({
      projectId: project.id,
      platform: "wechat",
      runtime: captureRuntime(JSON.stringify({ variants: [draft("wechat")] })).runtime,
    });
    const badXhs = { ...draft("xiaohongshu"), titleCandidates: ["这是一个超过二十个字的标题用来测试硬上限拦截效果", "备选二", "备选三"] };
    await expect(
      generatePlatformVariants({
        projectId: project.id,
        platforms: ["xiaohongshu", "wechat"],
        runtime: captureRuntime(
          JSON.stringify({
            variants: [badXhs, { ...draft("wechat", "新版") }],
          }),
        ).runtime,
      }),
    ).rejects.toThrow(/硬性规格/);
    expect(await getVariant(project.id, "xiaohongshu")).toBeNull();
    expect(await getVariant(project.id, "wechat")).toMatchObject({
      batch: existing.batch,
      titleCandidates: existing.titleCandidates,
    });
  });
});

describe("编辑与切换标题复用领域服务", () => {
  it("更新字段、校验硬上限与切换选定标题，并在开启编辑学习时记录学习", async () => {
    const project = await createProject({ title: "早起方法", body: "早睡。" });
    await regeneratePlatformVariant({
      projectId: project.id,
      platform: "xiaohongshu",
      runtime: captureRuntime(JSON.stringify({ variants: [draft("xiaohongshu")] })).runtime,
    });
    const prefs = await getStylePreferences();
    await updateStylePreferences({
      expectedRevision: prefs.revision,
      learnFromEdits: true,
    });

    const switched = await selectVariantTitleWithLearning({
      projectId: project.id,
      platform: "xiaohongshu",
      selectedTitleIndex: 2,
    });
    expect(switched.selectedTitleIndex).toBe(2);
    expect(switched.batch).toBe(1);

    const updated = await updateVariantWithLearning({
      projectId: project.id,
      platform: "xiaohongshu",
      patch: { body: "更新后的正文内容。" },
    });
    expect(updated.body).toBe("更新后的正文内容。");

    await expect(
      updateVariantWithLearning({
        projectId: project.id,
        platform: "xiaohongshu",
        patch: {
          titleCandidates: [
            "这是一个超过二十个字的标题用来测试硬上限拦截效果",
            "二",
            "三",
          ],
          selectedTitleIndex: 0,
        },
      }),
    ).rejects.toThrow();
    expect((await getVariant(project.id, "xiaohongshu"))?.selectedTitleIndex).toBe(2);

    const entries = await listMemoryEntries({ projectId: project.id, source: "edit_learning" });
    expect(entries.length).toBeGreaterThan(0);
  });
});

describe("AI 合规建议", () => {
  it("成功时返回结构化建议；模型输出畸形或未配置时降级并保留规则结果", async () => {
    const project = await createProject({ title: "早起方法", body: "全网第一的早起方法，加我微信了解。" });
    await regeneratePlatformVariant({
      projectId: project.id,
      platform: "xiaohongshu",
      runtime: captureRuntime(JSON.stringify({ variants: [draft("xiaohongshu")] })).runtime,
    });
    await updateVariantWithLearning({
      projectId: project.id,
      platform: "xiaohongshu",
      patch: { body: "全网第一的早起方法，加我微信了解。" },
    });
    const report = await checkVariantCompliance(project.id, "xiaohongshu");
    expect(report.hits.length).toBeGreaterThan(0);

    const ok = await suggestCompliance({
      projectId: project.id,
      platform: "xiaohongshu",
      report,
      runtime: createFakeModelRuntime({
        responses: [
          fauxAssistantMessage(
            JSON.stringify({
              suggestions: [
                {
                  field: "body",
                  riskLevel: "high",
                  issue: "包含绝对化用语",
                  suggestion: "删除绝对化表述",
                },
              ],
            }),
          ),
        ],
      }),
    });
    expect(ok.status).toBe("ok");
    if (ok.status === "ok") {
      expect(ok.suggestions).toHaveLength(1);
      expect(ok.suggestions[0]).toMatchObject({ field: "body", riskLevel: "high" });
      expect(ok.suggestions[0]!.suggestion).toContain("删除绝对化表述");
    }

    const malformed = await suggestCompliance({
      projectId: project.id,
      platform: "xiaohongshu",
      report,
      runtime: createFakeModelRuntime({ responses: [fauxAssistantMessage("{bad")] }),
    });
    expect(malformed.status).toBe("fallback");
    if (malformed.status === "fallback") {
      expect(malformed.error).toContain("已降级为仅规则检查结果");
      expect(malformed.error).toContain("模型输出格式无效");
      expect(malformed.suggestions).toEqual([]);
    }

    const missing = await suggestCompliance({
      projectId: project.id,
      platform: "xiaohongshu",
      report,
      env: { MODEL_PROVIDER: "openai-compatible" },
    });
    expect(missing.status).toBe("fallback");
    if (missing.status === "fallback") {
      expect(missing.error).toContain("模型配置不完整");
    }
  });
});

describe("AI 增强周报", () => {
  it("无流量数据时成功生成并保存 agent 周报，不编造流量数字", async () => {
    const now = new Date("2026-12-23T06:00:00.000Z");
    const result = await generateWeeklyReportWithAi({
      now,
      runtime: createFakeModelRuntime({
        responses: [
          fauxAssistantMessage(
            JSON.stringify({
              narrative: "本周四个平台均无流量数据，无法评估表现，请先补充数据。",
              nextWeekSuggestions: ["先为缺少数据的平台补充流量数据。"],
            }),
          ),
        ],
      }),
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.report.generationMethod).toBe("agent");
      expect(result.report.summary.aiNarrative).toContain("无流量数据");
      expect(result.report.summary.aiSuggestions).toEqual(["先为缺少数据的平台补充流量数据。"]);
      expect(result.report.contentMarkdown).toContain("Agent 增强（agent）");
      expect(result.report.contentMarkdown).toContain("## 六、AI 叙述与下周建议");
      expect(result.report.contentMarkdown).toContain("无法评估表现");
      expect((await prepareWeeklyReport({ now })).summary.traffic.hasData).toBe(false);
    }
    const db = await getDb();
    expect(db.select().from(weeklyReports).all()).toHaveLength(1);
  });

  it("无流量数据时模型编造流量数字被拒绝并降级，不写入半成品", async () => {
    const now = new Date("2026-12-23T06:00:00.000Z");
    const result = await generateWeeklyReportWithAi({
      now,
      runtime: createFakeModelRuntime({
        responses: [
          fauxAssistantMessage(
            JSON.stringify({
              narrative: "本周播放 1234 次，点赞 56 次。",
              nextWeekSuggestions: ["继续保持。"],
            }),
          ),
        ],
      }),
    });
    expect(result.status).toBe("fallback");
    if (result.status === "fallback") {
      expect(result.fallback).toBe(true);
      expect(result.error).toContain("包含具体流量数字");
      expect(result.summary.traffic.hasData).toBe(false);
      expect(result.markdown).toContain("本周四个平台均无流量数据");
      expect(result.markdown).not.toContain("1234");
    }
    const db = await getDb();
    expect(db.select().from(weeklyReports).all()).toHaveLength(0);
  });

  it("模型失败时保留确定性结果与明确错误，已有基础周报不受影响", async () => {
    const now = new Date("2026-12-23T06:00:00.000Z");
    const result = await generateWeeklyReportWithAi({
      now,
      runtime: createFakeModelRuntime({ responses: [fauxAssistantMessage("not-json")] }),
    });
    expect(result.status).toBe("fallback");
    if (result.status === "fallback") {
      expect(result.error).toContain("已保留确定性周报");
      expect(result.error).toContain("模型输出格式无效");
      expect(result.markdown).toContain("确定性汇总（manual），不调用模型");
    }
    const db = await getDb();
    expect(db.select().from(weeklyReports).all()).toHaveLength(0);
  });
});
