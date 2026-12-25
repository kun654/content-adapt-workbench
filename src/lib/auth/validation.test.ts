import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./validation";

describe("注册输入校验", () => {
  it("接受有效邮箱与密码，并把邮箱规范化为小写、去空格", () => {
    const result = registerSchema.safeParse({
      email: "  Creator@Example.COM ",
      password: "abc12345",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("creator@example.com");
    }
  });

  it("拒绝无效邮箱并给出中文提示", () => {
    const result = registerSchema.safeParse({ email: "not-an-email", password: "abc12345" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("邮箱");
    }
  });

  it("拒绝过短、纯字母、纯数字或过长的密码", () => {
    const cases = ["abc1234", "abcdefgh", "12345678", "a1".repeat(40)];
    for (const password of cases) {
      const result = registerSchema.safeParse({ email: "creator@example.com", password });
      expect(result.success, `password=${password}`).toBe(false);
    }
  });
});

describe("登录输入校验", () => {
  it("接受有效邮箱与非空密码", () => {
    const result = loginSchema.safeParse({ email: "Creator@Example.com", password: "x" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("creator@example.com");
    }
  });

  it("拒绝无效邮箱和空密码", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});
