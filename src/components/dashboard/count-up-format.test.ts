import { describe, expect, it } from "vitest";
import { easeOutQuart, formatCountUpValue } from "./count-up-format";

describe("formatCountUpValue", () => {
  it("formats zero and grouped integers", () => {
    expect(formatCountUpValue(0)).toBe("0");
    expect(formatCountUpValue(128_460)).toBe("128,460");
    expect(formatCountUpValue(1840)).toBe("1,840");
  });

  it("keeps plain numbers ungrouped for existing traffic tables", () => {
    expect(formatCountUpValue(1840, { grouping: false })).toBe("1840");
    expect(formatCountUpValue(4277, { grouping: false })).toBe("4277");
  });

  it("formats compact 万 values", () => {
    expect(formatCountUpValue(9_999, { compact: true })).toBe("9,999");
    expect(formatCountUpValue(10_000, { compact: true })).toBe("1.0 万");
    expect(formatCountUpValue(428_000, { compact: true, grouping: false })).toBe("42.8 万");
  });

  it("formats decimals, percent suffix and signed values", () => {
    expect(formatCountUpValue(6.8, { decimals: 1, suffix: "%" })).toBe("6.8%");
    expect(formatCountUpValue(3284, { signed: true })).toBe("+3,284");
    expect(formatCountUpValue(-120, { signed: true })).toBe("-120");
    expect(formatCountUpValue(0, { signed: true })).toBe("0");
  });

  it("supports prefix and suffix around the number", () => {
    expect(formatCountUpValue(18, { suffix: " 篇" })).toBe("18 篇");
    expect(formatCountUpValue(5, { prefix: "¥" })).toBe("¥5");
  });
});

describe("easeOutQuart", () => {
  it("starts at zero, ends at one and eases out", () => {
    expect(easeOutQuart(-0.5)).toBe(0);
    expect(easeOutQuart(0)).toBe(0);
    expect(easeOutQuart(0.5)).toBeCloseTo(0.9375);
    expect(easeOutQuart(1)).toBe(1);
    expect(easeOutQuart(2)).toBe(1);
    expect(easeOutQuart(0.5)).toBeGreaterThan(0.5);
  });
});
