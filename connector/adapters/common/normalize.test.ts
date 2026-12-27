import { describe, expect, it } from "vitest";
import { ConnectorError, toConnectorError } from "./errors.ts";
import {
  normalizeDateText,
  normalizeDateTimeText,
  parseMetricNumber,
  toShanghaiDateKey,
} from "./normalize.ts";

describe("连接器公共归一化", () => {
  it("解析常见数值写法并拒绝非法数值", () => {
    expect(parseMetricNumber("1.2万")).toBe(12000);
    expect(parseMetricNumber("9,876")).toBe(9876);
    expect(parseMetricNumber("1.5k")).toBe(1500);
    expect(parseMetricNumber("+15")).toBe(15);
    expect(parseMetricNumber("-3")).toBe(-3);
    expect(parseMetricNumber(" 2.3 w ")).toBe(23000);
    expect(parseMetricNumber("1亿")).toBe(100000000);
    expect(parseMetricNumber("0")).toBe(0);
    expect(parseMetricNumber("")).toBeNull();
    expect(parseMetricNumber("--")).toBeNull();
    expect(parseMetricNumber("abc")).toBeNull();
    expect(parseMetricNumber("12.3.4")).toBeNull();
  });

  it("归一化日期与时间文本", () => {
    expect(normalizeDateText("2026-12-27")).toBe("2026-12-27");
    expect(normalizeDateText("2026/1/5")).toBe("2026-01-05");
    expect(normalizeDateText("2026年12月27日")).toBe("2026-12-27");
    expect(normalizeDateText("2026-02-30")).toBeNull();
    expect(normalizeDateText("12月27日")).toBeNull();
    expect(normalizeDateTimeText("2026-12-20T10:30:00+08:00")).toBe(
      "2026-12-20T02:30:00.000Z",
    );
    expect(normalizeDateTimeText("2026-12-20")).toBe("2026-12-20T00:00:00.000Z");
    expect(normalizeDateTimeText("不是时间")).toBeNull();
  });

  it("统计日期按 Asia/Shanghai 计算", () => {
    expect(toShanghaiDateKey(new Date("2026-12-26T16:30:00Z"))).toBe("2026-12-27");
    expect(toShanghaiDateKey(new Date("2026-12-26T15:59:59Z"))).toBe("2026-12-26");
  });
});

describe("连接器错误分类", () => {
  it("把超时、网络与其他异常归类到固定错误枚举", () => {
    expect(toConnectorError(new ConnectorError("login_required", "需登录"))).toMatchObject({
      kind: "login_required",
      message: "需登录",
    });
    const timeout = new Error("Timeout 8000ms exceeded.");
    timeout.name = "TimeoutError";
    expect(toConnectorError(timeout).kind).toBe("selector_missing");
    expect(toConnectorError(new Error("page.goto: net::ERR_CONNECTION_REFUSED")).kind).toBe(
      "network",
    );
    const unknown = toConnectorError(new Error("Unexpected token < in JSON"));
    expect(unknown.kind).toBe("parse_error");
    expect(unknown.message).toContain("页面结构可能已变化");
  });
});
