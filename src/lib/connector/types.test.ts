import { describe, expect, it } from "vitest";
import { deriveConnectionState } from "./types";

describe("连接状态派生", () => {
  it("连接器不可达时一律显示未运行", () => {
    expect(
      deriveConnectionState({
        connectorReachable: false,
        riskAccepted: true,
        paired: true,
        latestBatchStatus: "succeeded",
      }),
    ).toBe("connector_offline");
  });

  it("连接器可达但未确认风险或未配对时显示未连接", () => {
    expect(
      deriveConnectionState({
        connectorReachable: true,
        riskAccepted: false,
        paired: true,
      }),
    ).toBe("disconnected");
    expect(
      deriveConnectionState({
        connectorReachable: true,
        riskAccepted: true,
        paired: false,
      }),
    ).toBe("disconnected");
  });

  it("已配对后，最近批次为登录过期时显示需重新登录，否则显示已连接", () => {
    expect(
      deriveConnectionState({
        connectorReachable: true,
        riskAccepted: true,
        paired: true,
        latestBatchStatus: "login_required",
      }),
    ).toBe("login_required");
    expect(
      deriveConnectionState({
        connectorReachable: true,
        riskAccepted: true,
        paired: true,
        latestBatchStatus: "failed",
      }),
    ).toBe("connected");
    expect(
      deriveConnectionState({
        connectorReachable: true,
        riskAccepted: true,
        paired: true,
        latestBatchStatus: null,
      }),
    ).toBe("connected");
  });
});
