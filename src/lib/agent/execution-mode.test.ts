import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXECUTION_MODE,
  clampAssistantWidth,
  parseExecutionMode,
} from "./execution-mode";

describe("助手执行模式偏好", () => {
  it("解析合法值，缺省或非法值回落到 ask", () => {
    expect(parseExecutionMode("explore")).toBe("explore");
    expect(parseExecutionMode("ask")).toBe("ask");
    expect(parseExecutionMode("auto")).toBe("auto");
    expect(parseExecutionMode(null)).toBe(DEFAULT_EXECUTION_MODE);
    expect(parseExecutionMode("bogus")).toBe("ask");
  });

  it("侧栏宽度约束在 360–760 且受视口约束", () => {
    expect(clampAssistantWidth(200, 1440)).toBe(360);
    expect(clampAssistantWidth(1000, 1440)).toBe(760);
    expect(clampAssistantWidth(500, 1440)).toBe(500);
    expect(clampAssistantWidth(700, 600)).toBe(552);
    expect(clampAssistantWidth(Number.NaN, 1440)).toBe(440);
  });
});
