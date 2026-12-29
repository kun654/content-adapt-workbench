import { describe, expect, it } from "vitest";
import { DEFAULT_AGENT_CONFIG, loadAgentConfig } from "./config";

describe("Agent 运行时环境配置", () => {
  it("未配置时使用合理默认值", () => {
    const config = loadAgentConfig({});
    expect(config).toEqual(DEFAULT_AGENT_CONFIG);
    expect(config.maxSteps).toBe(12);
    expect(config.maxToolCalls).toBe(20);
    expect(config.wallTimeoutMs).toBe(120_000);
    expect(config.maxRunTokens).toBe(20_000);
    expect(config.maxInputChars).toBe(4_000);
    expect(config.noProgressThreshold).toBe(3);
    expect(config.leaseMs).toBe(30_000);
    expect(config.heartbeatMs).toBe(10_000);
    expect(config.pollMs).toBe(1_000);
  });

  it("读取正整数配置，非法或非正数回落默认值", () => {
    const config = loadAgentConfig({
      AGENT_MAX_STEPS: "5",
      AGENT_MAX_TOOL_CALLS: "0",
      AGENT_WALL_TIMEOUT_MS: "abc",
      AGENT_MAX_RUN_TOKENS: "-10",
      AGENT_MAX_INPUT_CHARS: "100.5",
      AGENT_NO_PROGRESS_THRESHOLD: "2",
      AGENT_LEASE_MS: "2000",
      AGENT_HEARTBEAT_MS: "1500",
      WORKER_POLL_MS: "50",
    });
    expect(config.maxSteps).toBe(5);
    expect(config.maxToolCalls).toBe(DEFAULT_AGENT_CONFIG.maxToolCalls);
    expect(config.wallTimeoutMs).toBe(DEFAULT_AGENT_CONFIG.wallTimeoutMs);
    expect(config.maxRunTokens).toBe(DEFAULT_AGENT_CONFIG.maxRunTokens);
    expect(config.maxInputChars).toBe(DEFAULT_AGENT_CONFIG.maxInputChars);
    expect(config.noProgressThreshold).toBe(2);
    expect(config.leaseMs).toBe(2000);
    expect(config.heartbeatMs).toBe(1000);
    expect(config.pollMs).toBe(50);
  });

  it("心跳间隔不超过租约时长的一半", () => {
    const config = loadAgentConfig({ AGENT_LEASE_MS: "4000", AGENT_HEARTBEAT_MS: "3000" });
    expect(config.heartbeatMs).toBe(2000);
  });
});
