import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  acceptRisk,
  defaultState,
  loadState,
  savePairedToken,
  saveState,
  setPlatformDisabledState,
} from "./state.ts";

const tempDirs: string[] = [];

function tempStatePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connector-state-"));
  tempDirs.push(dir);
  return path.join(dir, "nested", "state.json");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("连接器本地状态文件", () => {
  it("默认未确认风险、未配对，状态缺失时返回默认值", () => {
    const statePath = tempStatePath();
    expect(loadState(statePath)).toEqual(defaultState());
    expect(loadState(statePath)).toMatchObject({
      riskAccepted: false,
      riskAcceptedAt: null,
      token: null,
      tokenId: null,
    });
  });

  it("风险确认与配对令牌只写入连接器本地状态文件", () => {
    const statePath = tempStatePath();
    const acceptedAt = new Date("2026-12-27T01:00:00.000Z");
    const accepted = acceptRisk(statePath, acceptedAt);
    expect(accepted.riskAccepted).toBe(true);
    expect(accepted.riskAcceptedAt).toBe(acceptedAt.toISOString());

    const saved = savePairedToken(statePath, "wbct_token", "token-1");
    expect(saved).toMatchObject({
      riskAccepted: true,
      riskAcceptedAt: acceptedAt.toISOString(),
      token: "wbct_token",
      tokenId: "token-1",
    });
    const onDisk = JSON.parse(fs.readFileSync(statePath, "utf8")) as Record<string, unknown>;
    expect(onDisk.riskAccepted).toBe(true);
    expect(onDisk.token).toBe("wbct_token");
    // 再次确认风险不应覆盖已有确认时间与令牌
    expect(acceptRisk(statePath, new Date("2026-12-28T00:00:00.000Z")).riskAcceptedAt).toBe(
      acceptedAt.toISOString(),
    );
  });

  it("平台禁用状态写入本地状态文件并可重复切换", () => {
    const statePath = tempStatePath();
    expect(defaultState().disabledPlatforms).toEqual([]);
    setPlatformDisabledState(statePath, "douyin", true);
    expect(loadState(statePath).disabledPlatforms).toEqual(["douyin"]);
    setPlatformDisabledState(statePath, "wechat", true);
    setPlatformDisabledState(statePath, "douyin", false);
    expect(loadState(statePath).disabledPlatforms).toEqual(["wechat"]);

    fs.writeFileSync(
      statePath,
      JSON.stringify({ riskAccepted: true, disabledPlatforms: ["wechat", "bogus"] }),
    );
    expect(loadState(statePath).disabledPlatforms).toEqual(["wechat"]);
  });

  it("状态文件损坏或格式非法时明确报错", () => {
    const statePath = tempStatePath();
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, "{bad json");
    expect(() => loadState(statePath)).toThrow(/不是合法 JSON/);
    fs.writeFileSync(statePath, "null");
    expect(() => loadState(statePath)).toThrow(/格式不正确/);
    fs.writeFileSync(statePath, JSON.stringify({ riskAccepted: true }));
    expect(loadState(statePath)).toMatchObject({
      riskAccepted: true,
      token: null,
      riskAcceptedAt: null,
    });
    saveState(defaultState(), statePath);
    expect(loadState(statePath).riskAccepted).toBe(false);
  });
});
