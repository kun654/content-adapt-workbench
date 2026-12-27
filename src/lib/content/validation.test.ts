import { describe, expect, it } from "vitest";
import {
  parseTags,
  selectedTitleOf,
  toVariantFieldErrors,
  variantInputSchema,
} from "./validation";

const validVariant = {
  titleCandidates: ["标题一", "标题二", "标题三"],
  selectedTitleIndex: 1,
  body: "正文内容",
  tags: ["效率", "早起"],
  intro: "简介",
  coverText: "封面文案",
};

describe("平台版本输入校验", () => {
  it("接受完整版本并去除各字段首尾空白", () => {
    const result = variantInputSchema.safeParse({
      ...validVariant,
      titleCandidates: [" 标题一 ", " 标题二 ", " 标题三 "],
      body: "  正文内容  ",
      tags: [" 效率 ", "早起"],
      intro: " 简介 ",
      coverText: " 封面文案 ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.titleCandidates).toEqual(["标题一", "标题二", "标题三"]);
      expect(result.data.body).toBe("正文内容");
      expect(result.data.tags).toEqual(["效率", "早起"]);
      expect(result.data.intro).toBe("简介");
      expect(result.data.coverText).toBe("封面文案");
      expect(selectedTitleOf(result.data)).toBe("标题二");
    }
  });

  it("拒绝数量不对或含空白的标题候选，并把错误定位到具体候选", () => {
    expect(
      variantInputSchema.safeParse({ ...validVariant, titleCandidates: ["标题一", "标题二"] }).success,
    ).toBe(false);
    const result = variantInputSchema.safeParse({
      ...validVariant,
      titleCandidates: ["标题一", "   ", "标题三"],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(toVariantFieldErrors(result.error).titleCandidates?.[1]).toBe("请填写标题候选");
    }
    expect(
      variantInputSchema.safeParse({ ...validVariant, titleCandidates: ["字".repeat(101), "标题二", "标题三"] })
        .success,
    ).toBe(false);
  });

  it("拒绝不在候选范围内的选定标题", () => {
    for (const selectedTitleIndex of [-1, 3, 1.5]) {
      const result = variantInputSchema.safeParse({ ...validVariant, selectedTitleIndex });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(toVariantFieldErrors(result.error).selectedTitleIndex).toBe("选定标题必须是 3 个标题候选之一");
      }
    }
    expect(variantInputSchema.safeParse({ ...validVariant, selectedTitleIndex: 0 }).success).toBe(true);
    expect(variantInputSchema.safeParse({ ...validVariant, selectedTitleIndex: 2 }).success).toBe(true);
  });

  it("限制正文、标签、简介和封面文案的长度与数量", () => {
    expect(variantInputSchema.safeParse({ ...validVariant, body: "字".repeat(50001) }).success).toBe(false);
    expect(
      variantInputSchema.safeParse({ ...validVariant, tags: Array.from({ length: 31 }, (_, i) => `标签${i}`) })
        .success,
    ).toBe(false);
    expect(variantInputSchema.safeParse({ ...validVariant, tags: ["字".repeat(31)] }).success).toBe(false);
    expect(variantInputSchema.safeParse({ ...validVariant, tags: [""] }).success).toBe(false);
    expect(variantInputSchema.safeParse({ ...validVariant, intro: "字".repeat(1001) }).success).toBe(false);
    expect(variantInputSchema.safeParse({ ...validVariant, coverText: "字".repeat(201) }).success).toBe(false);
  });

  it("解析标签时按中英文逗号与换行拆分、去空白并去重", () => {
    expect(parseTags("效率, 早起，时间管理\n效率\n\n  ")).toEqual(["效率", "早起", "时间管理"]);
    expect(parseTags("")).toEqual([]);
  });
});
