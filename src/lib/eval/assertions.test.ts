import { describe, expect, it } from "vitest";
import { evaluateExpectations } from "./assertions";
import type { EvalCaseExpected } from "./schema";
import type { EvalObservation } from "./types";

function baseObservation(overrides: Partial<EvalObservation> = {}): EvalObservation {
  return {
    runStatus: "done",
    errorKind: null,
    errorMessage: null,
    output: "已完成",
    steps: 1,
    promptTokens: 10,
    completionTokens: 5,
    totalCalls: 1,
    pricedCalls: 0,
    unpricedCalls: 1,
    costMicros: null,
    toolCalls: [],
    approvals: [],
    promptPlan: null,
    project: null,
    memories: [],
    reports: [],
    preferences: null,
    ...overrides,
  };
}

describe("评测断言纯函数", () => {
  it("满足全部期望时返回空失败列表", () => {
    const expected: EvalCaseExpected = {
      runStatus: "done",
      errorKind: undefined,
      outputIncludes: ["已完成"],
      outputExcludes: ["失败"],
      toolCalls: {
        sequence: ["save_master_draft"],
        includes: ["save_master_draft"],
        excludes: ["generate_platform_variants"],
        statuses: { save_master_draft: "completed" },
      },
      approvals: { requested: ["save_master_draft"], statuses: ["completed"] },
      promptPlan: {
        includes: ["## 相关长期记忆", "显式偏好优先"],
        excludes: ["## 已启用运营技能"],
        order: ["## 用户显式风格偏好", "## 相关长期记忆"],
        injectedMemoryKeys: ["m1"],
        skillIncludes: ["xiaohongshu-ops"],
        skillExcludes: ["pre-publish-compliance"],
        dataSourceTools: [],
      },
      memory: { created: [{ contentIncludes: "虚构经验", source: "agent" }] },
      project: {
        masterTitle: "标题",
        masterBody: "正文",
        status: "draft",
        variantPlatforms: ["xiaohongshu", "wechat"],
        variantCount: 2,
        variantTitleCandidateCount: 3,
      },
      report: {
        count: 1,
        generationMethod: "agent",
        views: 1500,
        narrativeIncludes: "确定性汇总",
      },
      preferences: { tone: "专业克制", lengthPreference: "short", emojiUsage: "avoid" },
    };
    const observation = baseObservation({
      toolCalls: [{ name: "save_master_draft", status: "completed", errorMessage: null }],
      approvals: [{ toolName: "save_master_draft", status: "completed", reason: null }],
      promptPlan: {
        systemPrompt: "## 用户显式风格偏好\n语气：专业克制\n显式偏好优先\n## 相关长期记忆\n内容",
        injectedMemoryIds: ["mem-1"],
        skillSlugs: ["xiaohongshu-ops"],
        dataSourceTools: [],
        availableTools: ["save_master_draft"],
      },
      memories: [
        {
          id: "mem-2",
          key: null,
          scope: "project",
          kind: "lesson",
          content: "Agent 写入的虚构经验",
          source: "agent",
          deletedAt: null,
        },
      ],
      project: {
        masterTitle: "标题",
        masterBody: "正文",
        status: "draft",
        variants: [
          { platform: "wechat", batch: 1, titleCandidates: ["a", "b", "c"] },
          { platform: "xiaohongshu", batch: 1, titleCandidates: ["a", "b", "c"] },
        ],
      },
      reports: [{ id: "r1", generationMethod: "agent", views: 1500, narrative: "来自确定性汇总" }],
      preferences: { tone: "专业克制", lengthPreference: "short", emojiUsage: "avoid", revision: 1 },
    });
    expect(
      evaluateExpectations({ expected, observation, memoryAliases: { m1: "mem-1" } }),
    ).toEqual([]);
  });

  it("汇总运行状态、工具、审批、记忆、项目、周报与偏好失败原因", () => {
    const expected: EvalCaseExpected = {
      runStatus: "done",
      errorKind: "model_error",
      outputIncludes: ["应出现"],
      outputExcludes: ["已完成"],
      toolCalls: {
        sequence: ["a", "b"],
        includes: ["missing_tool"],
        excludes: ["x"],
        statuses: { save_master_draft: "completed", other: "completed" },
      },
      approvals: { requested: ["save"], statuses: ["completed"] },
      promptPlan: {
        includes: ["缺失内容"],
        excludes: ["存在内容"],
        order: ["## 后", "## 前"],
        injectedMemoryKeys: ["m1", "unknown"],
        skillIncludes: ["missing-skill"],
        skillExcludes: ["present-skill"],
        dataSourceTools: ["wanted"],
      },
      memory: { created: [{ contentIncludes: "不存在", source: "agent" }] },
      project: {
        masterTitle: "应为标题",
        masterBody: "应为正文",
        status: "published",
        variantPlatforms: ["wechat"],
        variantCount: 3,
        variantTitleCandidateCount: 2,
      },
      report: {
        count: 2,
        generationMethod: "manual",
        views: 100,
        narrativeIncludes: "应含叙述",
      },
      preferences: { tone: "专业克制", lengthPreference: "long", emojiUsage: "free" },
    };
    const observation = baseObservation({
      runStatus: "failed",
      errorKind: "other_error",
      toolCalls: [
        { name: "x", status: "failed", errorMessage: "err" },
        { name: "save_master_draft", status: "rejected", errorMessage: null },
      ],
      approvals: [{ toolName: "other", status: "rejected", reason: "no" }],
      promptPlan: {
        systemPrompt: "## 前 存在内容 ## 后",
        injectedMemoryIds: [],
        skillSlugs: ["present-skill"],
        dataSourceTools: ["actual"],
        availableTools: [],
      },
      project: {
        masterTitle: "实际标题",
        masterBody: "实际正文",
        status: "draft",
        variants: [{ platform: "xiaohongshu", batch: 1, titleCandidates: ["only"] }],
      },
      reports: [{ id: "r1", generationMethod: "agent", views: 200, narrative: "没有" }],
      preferences: { tone: "轻松", lengthPreference: "short", emojiUsage: "avoid", revision: 1 },
    });

    const failures = evaluateExpectations({
      expected,
      observation,
      memoryAliases: { m1: "mem-1" },
    });
    const joined = failures.join("\n");
    expect(joined).toContain("运行状态应为 done，实际为 failed");
    expect(joined).toContain("错误类型应为 model_error，实际为 other_error");
    expect(joined).toContain("最终输出应包含「应出现」");
    expect(joined).toContain("最终输出不应包含「已完成」");
    expect(joined).toContain("工具调用序列应为 [a, b]，实际为 [x, save_master_draft]");
    expect(joined).toContain("工具调用应包含 missing_tool");
    expect(joined).toContain("工具调用不应包含 x");
    expect(joined).toContain("工具 save_master_draft 状态应为 completed，实际为 rejected");
    expect(joined).toContain("工具调用缺少 other（期望状态 completed）");
    expect(joined).toContain("审批请求应为 [save]，实际为 [other]");
    expect(joined).toContain("审批状态应为 [completed]，实际为 [rejected]");
    expect(joined).toContain("PromptPlan 应包含「缺失内容」");
    expect(joined).toContain("PromptPlan 不应包含「存在内容」");
    expect(joined).toContain("PromptPlan 中「## 前」应出现在前一项之后");
    expect(joined).toContain("PromptPlan 应注入记忆 m1");
    expect(joined).toContain("未找到初始记忆别名 unknown");
    expect(joined).toContain("PromptPlan 应包含技能 missing-skill");
    expect(joined).toContain("PromptPlan 不应包含技能 present-skill");
    expect(joined).toContain("PromptPlan MCP 数据源工具应为 [wanted]，实际为 [actual]");
    expect(joined).toContain("应存在记忆（内容包含「不存在」）");
    expect(joined).toContain("母稿标题应为「应为标题」，实际为「实际标题」");
    expect(joined).toContain("母稿正文不符合预期");
    expect(joined).toContain("项目状态应为 published，实际为 draft");
    expect(joined).toContain("平台版本数量应为 3，实际为 1");
    expect(joined).toContain("平台版本平台应为 [wechat]，实际为 [xiaohongshu]");
    expect(joined).toContain("每个平台版本应有 2 个标题候选");
    expect(joined).toContain("周报数量应为 2，实际为 1");
    expect(joined).toContain("周报生成方式应为 manual，实际为 agent");
    expect(joined).toContain("周报流量合计应为 100，实际为 200");
    expect(joined).toContain("周报叙述应包含「应含叙述」");
    expect(joined).toContain("风格偏好语气应为「专业克制」，实际为「轻松」");
    expect(joined).toContain("风格偏好篇幅应为 long，实际为 short");
    expect(joined).toContain("风格偏好 emoji 应为 free，实际为 avoid");
  });

  it("缺少 PromptPlan、项目、周报与偏好时给出明确失败", () => {
    const expected: EvalCaseExpected = {
      runStatus: "done",
      outputIncludes: [],
      outputExcludes: [],
      promptPlan: {
        includes: [],
        excludes: [],
        order: [],
        injectedMemoryKeys: [],
        skillIncludes: [],
        skillExcludes: [],
      },
      project: { masterTitle: "标题" },
      report: { count: 1 },
      preferences: { tone: "专业克制" },
    };
    const failures = evaluateExpectations({ expected, observation: baseObservation() });
    expect(failures).toEqual([
      "缺少 PromptPlan 快照",
      "缺少项目",
      "周报数量应为 1，实际为 0",
      "缺少风格偏好",
    ]);
  });

  it("已软删除的记忆不算创建成功", () => {
    const expected: EvalCaseExpected = {
      runStatus: "done",
      outputIncludes: [],
      outputExcludes: [],
      memory: { created: [{ contentIncludes: "经验" }] },
    };
    const observation = baseObservation({
      memories: [
        {
          id: "m",
          key: null,
          scope: "project",
          kind: "lesson",
          content: "经验",
          source: "agent",
          deletedAt: "2026-12-30T00:00:00.000Z",
        },
      ],
    });
    expect(evaluateExpectations({ expected, observation })).toEqual([
      "应存在记忆（内容包含「经验」）",
    ]);
  });
});
