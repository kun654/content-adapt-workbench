import { describe, expect, it } from "vitest";
import { projectSchema } from "./validation";

describe("内容项目输入校验", () => {
  it("接受标题与正文，并去掉首尾空白", () => {
    const result = projectSchema.safeParse({
      title: "  关于早起的三件事  ",
      body: "\n  第一，早睡。\n第二，少看手机。\n",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe("关于早起的三件事");
      expect(result.data.body).toBe("第一，早睡。\n第二，少看手机。");
    }
  });

  it("拒绝空白标题与空白正文", () => {
    expect(projectSchema.safeParse({ title: "   ", body: "  " }).success).toBe(false);
  });

  it("拒绝超长标题与超长正文", () => {
    expect(projectSchema.safeParse({ title: "字".repeat(101), body: "正文" }).success).toBe(false);
    expect(projectSchema.safeParse({ title: "标题", body: "字".repeat(50001) }).success).toBe(false);
  });

  it("拒绝缺失字段", () => {
    expect(projectSchema.safeParse({}).success).toBe(false);
    expect(projectSchema.safeParse({ title: "只有标题" }).success).toBe(false);
    expect(projectSchema.safeParse({ body: "只有正文" }).success).toBe(false);
  });
});
