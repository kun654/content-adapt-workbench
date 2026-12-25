import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("密码哈希", () => {
  it("生成不以明文存密码的 scrypt 哈希", async () => {
    const hash = await hashPassword("abc12345");
    expect(hash).not.toContain("abc12345");
    expect(hash.startsWith("scrypt$")).toBe(true);
  });

  it("同一密码每次哈希都使用不同盐", async () => {
    const first = await hashPassword("abc12345");
    const second = await hashPassword("abc12345");
    expect(first).not.toBe(second);
  });

  it("能校验正确密码并拒绝错误密码", async () => {
    const hash = await hashPassword("abc12345");
    await expect(verifyPassword("abc12345", hash)).resolves.toBe(true);
    await expect(verifyPassword("abc12346", hash)).resolves.toBe(false);
  });

  it("面对格式损坏的哈希返回 false 而不是抛错", async () => {
    await expect(verifyPassword("abc12345", "")).resolves.toBe(false);
    await expect(verifyPassword("abc12345", "not-a-hash")).resolves.toBe(false);
    await expect(verifyPassword("abc12345", "scrypt$only-two")).resolves.toBe(false);
    await expect(verifyPassword("abc12345", "bcrypt$salt$hash")).resolves.toBe(false);
  });
});
