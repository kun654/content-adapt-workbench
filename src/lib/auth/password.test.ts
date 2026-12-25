import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("密码哈希", () => {
  it("哈希结果不包含明文密码，且同一密码每次结果不同", async () => {
    const first = await hashPassword("abc12345");
    const second = await hashPassword("abc12345");
    expect(first).not.toContain("abc12345");
    expect(first).not.toBe(second);
  });

  it("能校验正确密码并拒绝错误密码", async () => {
    const hash = await hashPassword("abc12345");
    await expect(verifyPassword("abc12345", hash)).resolves.toBe(true);
    await expect(verifyPassword("abc12346", hash)).resolves.toBe(false);
  });

  it("面对损坏的存储值返回 false 而不是抛错", async () => {
    await expect(verifyPassword("abc12345", "")).resolves.toBe(false);
    await expect(verifyPassword("abc12345", "not-a-hash")).resolves.toBe(false);
    await expect(verifyPassword("abc12345", "scrypt$only-two")).resolves.toBe(false);
  });
});
