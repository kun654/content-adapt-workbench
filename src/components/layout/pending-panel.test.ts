import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PendingBadge, PendingPanel } from "./pending-panel";

describe("PendingPanel", () => {
  it("renders title, items and action with a pending marker", () => {
    const html = renderToStaticMarkup(
      createElement(PendingPanel, {
        title: "聚合热榜待接入",
        description: "等待接入公开数据源",
        items: ["多平台热榜聚合", "平台筛选"],
        action: createElement("a", { href: "/research" }, "去选题研究"),
      }),
    );

    expect(html).toContain('data-testid="pending-panel"');
    expect(html).toContain("聚合热榜待接入");
    expect(html).toContain("待接入");
    expect(html).toContain("多平台热榜聚合");
    expect(html).toContain("去选题研究");
  });

  it("renders the pending badge label", () => {
    const html = renderToStaticMarkup(createElement(PendingBadge, { label: "分析区待接入" }));
    expect(html).toContain("分析区待接入");
  });
});
