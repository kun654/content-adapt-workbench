import { describe, expect, it } from "vitest";
import { clearAttempts, consumeAttempt } from "./rate-limit";

describe("登录/注册限流", () => {
  it("窗口内允许到上限，超过后拒绝", () => {
    const key = "test-limit-basic";
    const base = 1_000_000;
    expect(consumeAttempt(key, 2, 1000, base)).toBe(true);
    expect(consumeAttempt(key, 2, 1000, base + 10)).toBe(true);
    expect(consumeAttempt(key, 2, 1000, base + 20)).toBe(false);
  });

  it("窗口过期后重新允许", () => {
    const key = "test-limit-window";
    const base = 2_000_000;
    expect(consumeAttempt(key, 1, 1000, base)).toBe(true);
    expect(consumeAttempt(key, 1, 1000, base + 500)).toBe(false);
    expect(consumeAttempt(key, 1, 1000, base + 1001)).toBe(true);
  });

  it("不同 key 互不影响，清除后重置", () => {
    const base = 3_000_000;
    expect(consumeAttempt("test-limit-a", 1, 1000, base)).toBe(true);
    expect(consumeAttempt("test-limit-b", 1, 1000, base)).toBe(true);
    expect(consumeAttempt("test-limit-a", 1, 1000, base)).toBe(false);
    clearAttempts("test-limit-a");
    expect(consumeAttempt("test-limit-a", 1, 1000, base)).toBe(true);
  });
});
