import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PORTS,
  buildInputs,
  decidePort,
  isBuildFresh,
  isDependencyInstallRequired,
  isNodeVersionSupported,
  parseNodeMajor,
} from "../../../scripts/launcher/launch.mjs";

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "postloom-launcher-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("launcher 版本检查", () => {
  it("只接受 Node 24+", () => {
    expect(parseNodeMajor("v24.21.0")).toBe(24);
    expect(parseNodeMajor("22.11.0")).toBe(22);
    expect(parseNodeMajor("unknown")).toBe(0);
    expect(isNodeVersionSupported("24.0.0")).toBe(true);
    expect(isNodeVersionSupported("22.11.0")).toBe(false);
  });
});

describe("launcher 端口决策", () => {
  it("优先复用已健康的 Postloom 服务", () => {
    expect(decidePort([3100], [3000])).toEqual({ mode: "reuse", port: 3100 });
  });

  it("跳过被其他程序占用的端口，选择探测列表中的首个空闲端口", () => {
    expect(decidePort([], [3000, 3100])).toEqual({ mode: "start", port: 3001 });
  });

  it("所有探测端口都不可用时给出 none", () => {
    expect(decidePort([], DEFAULT_PORTS)).toEqual({ mode: "none", port: null });
  });
});

describe("launcher 构建与依赖新鲜度", () => {
  it("缺少 BUILD_ID 时需要构建；源码更新后需要重新构建", () => {
    const root = tempDir();
    const buildId = path.join(root, ".next", "BUILD_ID");
    fs.mkdirSync(path.dirname(buildId), { recursive: true });
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    const source = path.join(root, "src", "page.ts");
    fs.writeFileSync(source, "export {};");
    expect(isBuildFresh(root)).toBe(false);

    fs.writeFileSync(buildId, "build");
    const future = new Date(Date.now() + 1000);
    fs.utimesSync(buildId, future, future);
    expect(isBuildFresh(root)).toBe(true);

    const newer = new Date(Date.now() + 2000);
    fs.utimesSync(source, newer, newer);
    expect(isBuildFresh(root)).toBe(false);
    expect(buildInputs(root)).toContain(path.join(root, "src"));
  });

  it("缺少依赖或依赖清单比安装标记更新时需要 npm install", () => {
    const root = tempDir();
    expect(isDependencyInstallRequired(root)).toBe(true);

    const nextPkg = path.join(root, "node_modules", "next", "package.json");
    const marker = path.join(root, "node_modules", ".package-lock.json");
    fs.mkdirSync(path.dirname(nextPkg), { recursive: true });
    fs.writeFileSync(nextPkg, "{}");
    fs.writeFileSync(path.join(root, "package.json"), "{}");
    fs.writeFileSync(path.join(root, "package-lock.json"), "{}");
    const old = new Date(Date.now() - 10_000);
    fs.utimesSync(path.join(root, "package.json"), old, old);
    fs.utimesSync(path.join(root, "package-lock.json"), old, old);
    expect(isDependencyInstallRequired(root)).toBe(true);

    const now = new Date();
    fs.writeFileSync(marker, "{}");
    fs.utimesSync(marker, now, now);
    expect(isDependencyInstallRequired(root)).toBe(false);

    const future = new Date(Date.now() + 2000);
    fs.utimesSync(path.join(root, "package-lock.json"), future, future);
    expect(isDependencyInstallRequired(root)).toBe(true);
  });
});
