import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
} from "./runtime";
import { AiError } from "./errors";
import { ModelConfigError } from "./config";
import { generateObject, parseModelJson } from "./structured";

const outlineSchema = z.object({
  title: z.string(),
  tags: z.array(z.string()),
});

describe("lib/ai 结构化输出 generateObject", () => {
  it("解析合法 JSON 并通过 Zod 校验，返回对象与用量/模型信息", async () => {
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          JSON.stringify({ title: "本周复盘", tags: ["运营", "复盘"] }),
        ),
      ],
    });
    const result = await generateObject({
      runtime,
      schema: outlineSchema,
      prompt: "生成大纲",
    });
    expect(result.object).toEqual({ title: "本周复盘", tags: ["运营", "复盘"] });
    expect(result.model).toBe(runtime.modelName);
    expect(result.provider).toBe("fake");
    expect(result.usage.totalTokens).toBeGreaterThan(0);
  });

  it("容忍 Markdown 代码围栏与前后解释文字", async () => {
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          '好的，结果如下：\n```json\n{"title":"围栏","tags":[]}\n```\n以上。',
        ),
      ],
    });
    const result = await generateObject({ runtime, schema: outlineSchema, prompt: "p" });
    expect(result.object).toEqual({ title: "围栏", tags: [] });

    expect(parseModelJson('前言 {"title":"内嵌","tags":["a"]} 后记')).toEqual({
      title: "内嵌",
      tags: ["a"],
    });
  });

  it("畸形 JSON 返回 invalid_output", async () => {
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("这不是 JSON { broken")],
    });
    await expect(
      generateObject({ runtime, schema: outlineSchema, prompt: "p" }),
    ).rejects.toMatchObject({ name: "AiError", kind: "invalid_output" });
  });

  it("JSON 合法但不符合 Zod schema 返回 invalid_output", async () => {
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage(JSON.stringify({ title: 123 }))],
    });
    let caught: unknown;
    try {
      await generateObject({ runtime, schema: outlineSchema, prompt: "p" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiError);
    expect((caught as AiError).kind).toBe("invalid_output");
    expect((caught as AiError).message).toContain("模型输出格式无效");
  });

  it("超时与取消透传为 timeout / cancelled", async () => {
    const slow = createFakeModelRuntime({
      tokensPerSecond: 1,
      responses: [fauxAssistantMessage("很慢的响应".repeat(80))],
    });
    await expect(
      generateObject({
        runtime: slow,
        schema: outlineSchema,
        prompt: "p",
        timeoutMs: 30,
      }),
    ).rejects.toMatchObject({ kind: "timeout" });

    const controller = new AbortController();
    controller.abort();
    const slow2 = createFakeModelRuntime({
      responses: [fauxAssistantMessage(JSON.stringify({ title: "x", tags: [] }))],
    });
    await expect(
      generateObject({
        runtime: slow2,
        schema: outlineSchema,
        prompt: "p",
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ kind: "cancelled" });
  });

  it("配置无效时抛出中文 ModelConfigError", async () => {
    await expect(
      generateObject({
        schema: outlineSchema,
        prompt: "p",
        env: { MODEL_PROVIDER: "openai-compatible" },
      }),
    ).rejects.toThrow(ModelConfigError);
  });
});
