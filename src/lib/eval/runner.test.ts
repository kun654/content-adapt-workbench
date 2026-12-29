import { describe, expect, it } from "vitest";
import { runEvalCase } from "./runner";
import { evalCaseSchema } from "./schema";

describe("评测运行器", () => {
  it("在临时 SQLite 上跑通 Ask 审批保存母稿并隔离用例数据", async () => {
    const def = evalCaseSchema.parse({
      id: "runner-save-draft",
      name: "保存母稿",
      description: "虚构运行器测试",
      initial: {
        project: { title: "旧标题", body: "旧正文" },
      },
      input: "请保存母稿。",
      script: [
        {
          type: "tool_calls",
          calls: [
            {
              id: "call-save",
              name: "save_master_draft",
              arguments: {
                projectId: "{{projectId}}",
                title: "新标题",
                body: "新正文",
              },
            },
          ],
        },
        { type: "text", text: "已保存新母稿。" },
      ],
      approvalDecisions: [{ action: "approve" }],
      expected: {
        runStatus: "done",
        toolCalls: {
          sequence: ["save_master_draft"],
          statuses: { save_master_draft: "completed" },
        },
        approvals: { requested: ["save_master_draft"], statuses: ["completed"] },
        project: { masterTitle: "新标题", masterBody: "新正文" },
        outputIncludes: ["已保存"],
      },
    });

    const originalDatabasePath = process.env.DATABASE_PATH;
    const originalProvider = process.env.MODEL_PROVIDER;
    const result = await runEvalCase(def, { env: { NODE_ENV: "test" } });
    expect(result.status).toBe("passed");
    expect(result.failures).toEqual([]);
    expect(result.toolCalls).toEqual(["save_master_draft:completed"]);
    expect(result.approvals).toEqual(["save_master_draft:completed"]);
    expect(result.output).toContain("已保存新母稿");
    expect(result.steps).toBeGreaterThan(0);
    expect(process.env.DATABASE_PATH).toBe(originalDatabasePath);
    expect(process.env.MODEL_PROVIDER).toBe(originalProvider);

    const second = await runEvalCase(
      evalCaseSchema.parse({
        id: "runner-isolated",
        name: "隔离验证",
        description: "确认上一次写入没有泄漏到新临时库",
        initial: { project: { title: "独立标题", body: "独立正文" } },
        input: "你好",
        script: [{ type: "text", text: "完成。" }],
        expected: {
          runStatus: "done",
          project: { masterTitle: "独立标题", masterBody: "独立正文" },
          outputIncludes: ["完成"],
        },
      }),
      { env: { NODE_ENV: "test" } },
    );
    expect(second.status).toBe("passed");
  }, 20_000);

  it("断言失败时返回失败原因，且输出与失败信息中的密钥被脱敏", async () => {
    const def = evalCaseSchema.parse({
      id: "runner-secret",
      name: "失败与脱敏",
      description: "虚构运行器测试",
      input: "你好",
      script: [{ type: "text", text: "结果包含 super-secret-value 与 sk-abc123456789" }],
      expected: {
        runStatus: "failed",
        outputIncludes: ["不会出现的文本"],
      },
    });
    const result = await runEvalCase(def, {
      env: { NODE_ENV: "test", OPENAI_API_KEY: "super-secret-value" },
    });
    expect(result.status).toBe("failed");
    expect(result.failures.join("\n")).toContain("运行状态应为 failed");
    expect(result.failures.join("\n")).toContain("最终输出应包含「不会出现的文本」");
    expect(result.output).not.toContain("super-secret-value");
    expect(result.output).not.toContain("sk-abc123456789");
    expect(result.output).toContain("[已隐藏]");
  }, 20_000);
});
