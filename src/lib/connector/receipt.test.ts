import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as receiptPost } from "@/app/api/connector/receipt/route";
import { closeDatabase } from "@/lib/db";
import { createProject } from "@/lib/projects/service";
import { listProjectReceipts } from "@/lib/publish/receipts";
import {
  createPairingCode,
  exchangePairingCode,
  revokeConnectorToken,
} from "./pairing";
import { recordConnectorReceipt } from "./receipt";
import { ConnectorValidationError } from "./types";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-connector-receipt-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function jsonRequest(body: unknown, options?: { host?: string; token?: string }): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: options?.host ?? "127.0.0.1:3000",
  };
  if (options?.token) {
    headers.authorization = `Bearer ${options.token}`;
  }
  return new Request("http://127.0.0.1:3000/api/connector/receipt", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("连接器回执回写", () => {
  it("唯一命中写入 publish_receipts 并标注 connector，重复写入幂等覆盖同一条", async () => {
    const project = await createProject({ title: "回执项目", body: "正文" });
    const first = await recordConnectorReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      source: "connector",
      publishedAt: "2026-12-27T02:00:00.000Z",
      link: "https://creator.xiaohongshu.com/work/ext-1",
    });
    expect(first).toMatchObject({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      source: "connector",
      link: "https://creator.xiaohongshu.com/work/ext-1",
    });
    expect(first.publishedAt?.toISOString()).toBe("2026-12-27T02:00:00.000Z");

    await recordConnectorReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      source: "connector",
      publishedAt: "2026-12-27T03:00:00.000Z",
      link: "https://creator.xiaohongshu.com/work/ext-1-new",
    });
    const receipts = await listProjectReceipts(project.id);
    const xhs = receipts.filter((item) => item.platform === "xiaohongshu");
    expect(xhs).toHaveLength(1);
    expect(xhs[0]).toMatchObject({
      status: "published",
      source: "connector",
      link: "https://creator.xiaohongshu.com/work/ext-1-new",
    });
    expect(xhs[0].publishedAt?.toISOString()).toBe("2026-12-27T03:00:00.000Z");
  });

  it("拒绝非法平台、状态、来源、链接与不存在的项目", async () => {
    const project = await createProject({ title: "回执校验", body: "正文" });
    const base = {
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      source: "connector",
      publishedAt: "2026-12-27T02:00:00.000Z",
      link: "https://creator.xiaohongshu.com/work/ext-1",
    };
    for (const bad of [
      { ...base, platform: "kuaishou" },
      { ...base, status: "pending" },
      { ...base, source: "manual" },
      { ...base, link: "javascript:alert(1)" },
      { ...base, publishedAt: "bad-date" },
      { ...base, projectId: "00000000-0000-4000-8000-000000000000" },
    ]) {
      await expect(recordConnectorReceipt(bad)).rejects.toBeInstanceOf(
        ConnectorValidationError,
      );
    }
  });

  it("回执接口只允许回环与有效令牌，撤销令牌后拒绝写入", async () => {
    const project = await createProject({ title: "回执接口", body: "正文" });
    const payload = {
      projectId: project.id,
      platform: "wechat",
      status: "published",
      source: "connector",
      publishedAt: "2026-12-27T02:00:00.000Z",
      link: "https://mp.weixin.qq.com/s/abc",
    };

    const blockedHost = await receiptPost(
      jsonRequest(payload, { host: "192.168.1.20:3000" }),
    );
    expect(blockedHost.status).toBe(403);

    const missing = await receiptPost(jsonRequest(payload));
    expect(missing.status).toBe(401);

    const pairing = await createPairingCode();
    const token = await exchangePairingCode(pairing.code);
    const ok = await receiptPost(jsonRequest(payload, { token: token.token }));
    expect(ok.status).toBe(200);
    const data = await ok.json();
    expect(data.receipt).toMatchObject({
      projectId: project.id,
      platform: "wechat",
      status: "published",
      source: "connector",
    });

    await revokeConnectorToken(token.tokenId);
    const revoked = await receiptPost(jsonRequest(payload, { token: token.token }));
    expect(revoked.status).toBe(401);
    expect((await revoked.json()).error).toContain("已撤销");
  });
});
