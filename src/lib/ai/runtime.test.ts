import { normalizeContext } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelConfigError } from "./config";
import {
  createFakeModelRuntime,
  FAKE_DEFAULT_RESPONSE,
  fauxAssistantMessage,
  fauxText,
  fauxToolCall,
  getModelRuntime,
  type ModelRuntime,
} from "./runtime";
import { AiError } from "./errors";
import { startMockOpenAI, writeOpenAISse } from "./test-utils";

function textContext(prompt: string) {
  return {
    systemPrompt: "你是一个测试助手。",
    messages: [{ role: "user" as const, content: prompt, timestamp: Date.now() }],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lib/ai 假模型（pi-ai fauxProvider）", () => {
  it("未提供脚本时返回固定且可预测的响应，不发起网络请求", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("fake runtime 不应发起网络请求");
    });
    const runtime = createFakeModelRuntime();
    const first = await runtime.complete(textContext("你好"));
    const second = await runtime.complete(textContext("再来一次"));
    expect(first.text).toBe(FAKE_DEFAULT_RESPONSE);
    expect(second.text).toBe(FAKE_DEFAULT_RESPONSE);
    expect(first.stopReason).toBe("stop");
    expect(first.toolCalls).toEqual([]);
    expect(first.usage.totalTokens).toBeGreaterThan(0);
    expect(runtime.callCount).toBe(2);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("支持脚本化文本与工具调用的流式增量、用量与结果提取", async () => {
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          [
            fauxText("先看看项目概况。"),
            fauxToolCall("get_project_summary", { projectId: "project-1" }),
          ],
          { stopReason: "toolUse" },
        ),
      ],
    });

    const eventTypes: string[] = [];
    const deltas: string[] = [];
    const toolCallsSeen: Array<{ name: string; arguments: unknown }> = [];
    for await (const event of runtime.stream(textContext("总结项目"))) {
      eventTypes.push(event.type);
      if (event.type === "text_delta") deltas.push(event.delta);
      if (event.type === "toolcall_end") {
        toolCallsSeen.push({
          name: event.toolCall.name,
          arguments: event.toolCall.arguments,
        });
      }
    }
    expect(deltas.join("")).toBe("先看看项目概况。");
    expect(eventTypes).toContain("text_delta");
    expect(eventTypes).toContain("toolcall_end");
    expect(toolCallsSeen).toEqual([
      { name: "get_project_summary", arguments: { projectId: "project-1" } },
    ]);

    const runtime2 = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          [fauxText("调用工具"), fauxToolCall("get_project_summary", { projectId: "p-2" })],
          { stopReason: "toolUse" },
        ),
      ],
    });
    const result = await runtime2.complete(textContext("总结项目"));
    expect(result.text).toBe("调用工具");
    expect(result.stopReason).toBe("toolUse");
    expect(result.toolCalls).toEqual([
      {
        id: expect.any(String),
        name: "get_project_summary",
        arguments: { projectId: "p-2" },
      },
    ]);
    expect(result.usage.inputTokens).toBeGreaterThan(0);
    expect(result.usage.outputTokens).toBeGreaterThan(0);
    expect(result.usage.totalTokens).toBe(
      result.usage.inputTokens + result.usage.outputTokens,
    );
  });

  it("脚本队列消费完后回落到默认固定响应", async () => {
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("一次性脚本响应")],
    });
    expect((await runtime.complete(textContext("第一次"))).text).toBe("一次性脚本响应");
    expect((await runtime.complete(textContext("第二次"))).text).toBe(FAKE_DEFAULT_RESPONSE);
  });

  it("支持脚本化错误并分类、脱敏", async () => {
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage("", {
          stopReason: "error",
          errorMessage: "429 rate limit exceeded for sk-fake-error-secret-123",
        }),
      ],
    });
    let caught: unknown;
    try {
      await runtime.complete(textContext("触发错误"));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiError);
    const aiError = caught as AiError;
    expect(aiError.kind).toBe("rate_limit");
    expect(aiError.message).toContain("模型服务限流");
    expect(aiError.message).not.toContain("sk-fake-error-secret-123");
  });

  it("超时基于 AbortSignal 映射为 timeout 并立即收口", async () => {
    const runtime = createFakeModelRuntime({
      tokensPerSecond: 1,
      responses: [fauxAssistantMessage("很慢的响应".repeat(60))],
    });
    const startedAt = Date.now();
    let caught: unknown;
    try {
      await runtime.complete(textContext("慢"), { timeoutMs: 40 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AiError);
    expect((caught as AiError).kind).toBe("timeout");
    expect((caught as AiError).message).toContain("超时");
    expect(Date.now() - startedAt).toBeLessThan(1500);
  });

  it("外部 AbortSignal 取消映射为 cancelled（含预先取消）", async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const runtime = createFakeModelRuntime();
    await expect(
      runtime.complete(textContext("取消"), { signal: preAborted.signal }),
    ).rejects.toMatchObject({ kind: "cancelled" });

    const slowRuntime = createFakeModelRuntime({
      tokensPerSecond: 1,
      responses: [fauxAssistantMessage("很慢的响应".repeat(60))],
    });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);
    await expect(
      slowRuntime.complete(textContext("中途取消"), { signal: controller.signal }),
    ).rejects.toMatchObject({ kind: "cancelled" });
  });

  it("streamFn 满足 pi-agent-core 调用形态（Model + TranscriptContext + options）", async () => {
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("通过 streamFn 返回")],
    });
    const stream = runtime.streamFn(
      runtime.model,
      normalizeContext(textContext("streamFn")),
      {},
    );
    const message = await stream.result();
    expect(message.stopReason).toBe("stop");
    expect(message.content).toEqual([{ type: "text", text: "通过 streamFn 返回" }]);
  });
});

describe("lib/ai OpenAI 兼容端点（pi-ai 调用本机 mock）", () => {
  it("支持自定义 base_url 与模型名，并映射流式文本与用量", async () => {
    const server = await startMockOpenAI((_request, response) => {
      writeOpenAISse(response, "pong-from-mock", {
        model: "test-model",
        promptTokens: 11,
        completionTokens: 3,
      });
    });
    try {
      const env = {
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: server.baseUrl,
        OPENAI_API_KEY: "sk-local-mock-secret-key",
        MODEL_NAME: "test-model",
      };
      const runtime = getModelRuntime(env);
      expect(runtime.provider).toBe("openai-compatible");
      const result = await runtime.complete(textContext("ping"), { maxTokens: 16 });

      expect(result.text).toBe("pong-from-mock");
      expect(result.stopReason).toBe("stop");
      expect(result.usage).toMatchObject({
        inputTokens: 11,
        outputTokens: 3,
        totalTokens: 14,
      });

      expect(server.requests).toHaveLength(1);
      const request = server.requests[0]!;
      expect(request.method).toBe("POST");
      expect(request.url).toBe("/v1/chat/completions");
      expect(request.headers.authorization).toBe("Bearer sk-local-mock-secret-key");
      expect(request.body).toMatchObject({
        model: "test-model",
        stream: true,
        max_tokens: 16,
      });
    } finally {
      await server.close();
    }
  });

  it("限流错误分类为 rate_limit 且错误消息脱敏 API Key 与请求头", async () => {
    const secretKey = "local-secret-key-without-sk-prefix";
    const server = await startMockOpenAI((_request, response) => {
      response.writeHead(429, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: {
            message: `Rate limit reached for key ${secretKey}; Authorization: Bearer ${secretKey}`,
            type: "rate_limit_error",
          },
        }),
      );
    });
    try {
      const runtime: ModelRuntime = getModelRuntime({
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: server.baseUrl,
        OPENAI_API_KEY: secretKey,
        MODEL_NAME: "test-model",
      });
      let caught: unknown;
      try {
        await runtime.complete(textContext("触发限流"));
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AiError);
      const aiError = caught as AiError;
      expect(aiError.kind).toBe("rate_limit");
      expect(aiError.message).toContain("模型服务限流");
      expect(aiError.message).not.toContain(secretKey);
      expect(aiError.message).not.toContain("Authorization");
      expect(aiError.message).not.toContain("Bearer");
    } finally {
      await server.close();
    }
  });
});

describe("FAKE_MODEL_SCRIPT=e2e-writing 假模型脚本", () => {
  function toolResultContext(resultText: string, isError: boolean) {
    const assistant = fauxAssistantMessage(
      [
        fauxText("好的，我来整理母稿。"),
        fauxToolCall(
          "save_master_draft",
          { projectId: "proj-123", title: "早起的三件事", body: "正文" },
          { id: "call-1" },
        ),
      ],
      { stopReason: "toolUse" },
    );
    return {
      systemPrompt: "你是内容运营助手。\n项目 ID：proj-123",
      messages: [
        { role: "user" as const, content: "请写一篇关于早起的母稿", timestamp: Date.now() },
        assistant,
        {
          role: "toolResult" as const,
          toolCallId: "call-1",
          toolName: "save_master_draft",
          content: [{ type: "text" as const, text: resultText }],
          details: {},
          isError,
          timestamp: Date.now(),
        },
      ],
    };
  }

  it("根据系统提示中的项目 ID 生成 save_master_draft 工具调用", async () => {
    const runtime = getModelRuntime({
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-writing",
    });
    const result = await runtime.complete({
      systemPrompt: "你是内容运营助手。\n项目 ID：proj-123",
      messages: [
        { role: "user" as const, content: "请写一篇关于早起的母稿", timestamp: Date.now() },
      ],
    });
    expect(result.stopReason).toBe("toolUse");
    expect(result.toolCalls).toEqual([
      {
        id: "call-save-master-draft",
        name: "save_master_draft",
        arguments: {
          projectId: "proj-123",
          title: "早起的三件事",
          body: "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
        },
      },
    ]);
  });

  it("解析用户指定的标题/正文，并支持修订关键词与只读请求", async () => {
    const runtime = getModelRuntime({
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-writing",
    });
    const custom = await runtime.complete({
      systemPrompt: "项目 ID：proj-9",
      messages: [
        {
          role: "user" as const,
          content: "请按这个写 标题：我的标题\n正文：我的正文",
          timestamp: Date.now(),
        },
      ],
    });
    expect(custom.toolCalls[0]?.arguments).toEqual({
      projectId: "proj-9",
      title: "我的标题",
      body: "我的正文",
    });
    const revised = await runtime.complete({
      systemPrompt: "项目 ID：proj-9",
      messages: [
        { role: "user" as const, content: "请修订一下母稿", timestamp: Date.now() },
      ],
    });
    expect(revised.toolCalls[0]?.arguments).toMatchObject({
      projectId: "proj-9",
      title: "早起的三件事（修订版）",
    });
    const readOnly = await runtime.complete({
      systemPrompt: "项目 ID：proj-9",
      messages: [
        { role: "user" as const, content: "只读分析一下这篇母稿", timestamp: Date.now() },
      ],
    });
    expect(readOnly.toolCalls).toEqual([]);
    expect(readOnly.text).toContain("只读");
  });

  it("根据工具结果返回中文收尾：成功、Explore 拒绝、用户拒绝、普通失败", async () => {
    const runtime = getModelRuntime({
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-writing",
    });
    const success = await runtime.complete(toolResultContext("ok", false));
    expect(success.text).toBe("已保存为母稿，主内容区已更新。");
    const explore = await runtime.complete(
      toolResultContext("explore_read_only：Explore 只读模式不允许调用写工具。", true),
    );
    expect(explore.text).toContain("Explore 只读模式");
    const rejected = await runtime.complete(
      toolResultContext("user_rejected：用户拒绝，原因/备注：先不改", true),
    );
    expect(rejected.text).toContain("已取消保存");
    const failed = await runtime.complete(toolResultContext("tool_failed：写入异常", true));
    expect(failed.text).toContain("保存母稿失败");
  });

  it("无项目 ID 的默认会话返回文本回复，并在「请记住」时调用全局 save_memory", async () => {
    const runtime = getModelRuntime({
      MODEL_PROVIDER: "fake",
      FAKE_MODEL_SCRIPT: "e2e-writing",
    });
    const plain = await runtime.complete({
      systemPrompt: "默认会话（未绑定任何内容项目）。",
      messages: [{ role: "user" as const, content: "聊聊选题", timestamp: Date.now() }],
    });
    expect(plain.stopReason).not.toBe("toolUse");
    expect(plain.text).toContain("默认会话");
    const remember = await runtime.complete({
      systemPrompt: "默认会话（未绑定任何内容项目）。",
      messages: [{ role: "user" as const, content: "请记住我喜欢口语化", timestamp: Date.now() }],
    });
    expect(remember.toolCalls[0]).toMatchObject({
      name: "save_memory",
      arguments: {
        scope: "global",
        kind: "fact",
        content: "请记住我喜欢口语化",
      },
    });
  });

  it("未知的 FAKE_MODEL_SCRIPT 抛出配置错误，不静默回退", () => {
    expect(() =>
      getModelRuntime({ MODEL_PROVIDER: "fake", FAKE_MODEL_SCRIPT: "unknown-script" }),
    ).toThrow(ModelConfigError);
  });
});
