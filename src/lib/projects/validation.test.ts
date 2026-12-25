import { describe, expect, it } from "vitest";
import { projectSchema, toProjectFieldErrors } from "./validation";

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

  it("拒绝空白标题与空白正文，并给出中文提示", () => {
    const empty = projectSchema.safeParse({ title: "   ", body: "  " });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      const errors = toProjectFieldErrors(empty.error);
      expect(errors.title).toBe("请填写母稿标题");
      expect(errors.body).toBe("请填写母稿正文或口播稿");
    }
  });

  it("拒绝超长标题与超长正文", () => {
    const longTitle = projectSchema.safeParse({ title: "字".repeat(101), body: "正文" });
    expect(longTitle.success).toBe(false);
    if (!longTitle.success) {
      expect(toProjectFieldErrors(longTitle.error).title).toBe("标题不能超过 100 个字");
    }

    const longBody = projectSchema.safeParse({ title: "标题", body: "字".repeat(50001) });
    expect(longBody.success).toBe(false);
    if (!longBody.success) {
      expect(toProjectFieldErrors(longBody.error).body).toBe("正文不能超过 50000 个字");
    }
  });

  it("缺失字段时映射为对应字段错误", () => {
    const result = projectSchema.safeParse({});
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = toProjectFieldErrors(result.error);
      expect(errors).toEqual({ title: "请填写母稿标题", body: "请填写母稿正文或口播稿" });
    }
  });
});
