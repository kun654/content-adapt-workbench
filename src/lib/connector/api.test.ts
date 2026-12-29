import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { POST as pairPost } from "@/app/api/connector/pair/route";
import { POST as ingestPost } from "@/app/api/connector/ingest/route";
import { POST as commentsPost } from "@/app/api/connector/comments/route";
import { closeDatabase, getDb } from "@/lib/db";
import {
  commentInsights,
  connectorCommentBatches,
  connectorComments,
  connectorTokens,
} from "@/lib/db/schema";
import {
  createPairingCode,
  exchangePairingCode,
  revokeConnectorToken,
} from "@/lib/connector/pairing";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-connector-api-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function jsonRequest(
  pathname: string,
  body: unknown,
  options?: { host?: string; token?: string },
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: options?.host ?? "127.0.0.1:3000",
  };
  if (options?.token) {
    headers.authorization = `Bearer ${options.token}`;
  }
  return new Request(`http://127.0.0.1:3000${pathname}`, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function makeBatch(token: string, overrides: Record<string, unknown> = {}) {
  return {
    batchId: randomUUID(),
    platform: "xiaohongshu",
    adapterVersion: "1.0.0",
    trigger: "manual",
    status: "succeeded",
    startedAt: "2026-12-27T01:00:00.000Z",
    finishedAt: "2026-12-27T01:00:05.000Z",
    errorKind: null,
    errorMessage: null,
    records: [
      {
        statDate: "2026-12-27",
        externalId: `api-ext-${randomUUID()}`,
        title: "接口写入作品",
        link: "https://www.xiaohongshu.com/explore/api-test",
        publishedAt: null,
        views: 10,
        likes: 1,
        comments: 0,
        shares: 0,
        favorites: null,
        followerDelta: 0,
        raw: null,
      },
    ],
    ...overrides,
    __token: token,
  };
}

function stripToken<T extends { __token?: string }>(payload: T): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...payload };
  delete copy.__token;
  return copy;
}

describe("工作台连接器 API 契约", () => {
  it("只允许本机回环 Host 访问配对与 ingest 接口", async () => {
    const code = (await createPairingCode()).code;
    const blockedPair = await pairPost(
      jsonRequest("/api/connector/pair", { code }, { host: "192.168.1.20:3000" }),
    );
    expect(blockedPair.status).toBe(403);
    expect((await blockedPair.json()).error).toContain("本机回环");

    const blockedIngest = await ingestPost(
      jsonRequest("/api/connector/ingest", {}, { host: "evil.example.com" }),
    );
    expect(blockedIngest.status).toBe(403);

    const localhostPair = await pairPost(
      jsonRequest("/api/connector/pair", { code }, { host: "localhost:3000" }),
    );
    expect(localhostPair.status).toBe(200);
  });

  it("配对码一次性换令牌，重复使用、无效码与非法请求被拒绝", async () => {
    const pairing = await createPairingCode();
    const first = await pairPost(jsonRequest("/api/connector/pair", { code: pairing.code }));
    expect(first.status).toBe(200);
    const data = await first.json();
    expect(data.token).toMatch(/^wbct_/);
    expect(data.tokenId).toBeTruthy();

    const reused = await pairPost(jsonRequest("/api/connector/pair", { code: pairing.code }));
    expect(reused.status).toBe(401);
    expect((await reused.json()).error).toContain("已使用");

    const invalid = await pairPost(jsonRequest("/api/connector/pair", { code: "NOPE0000" }));
    expect(invalid.status).toBe(401);
    const empty = await pairPost(jsonRequest("/api/connector/pair", { code: "  " }));
    expect(empty.status).toBe(400);
    const malformed = await pairPost(jsonRequest("/api/connector/pair", "{bad"));
    expect(malformed.status).toBe(400);
    const tooLong = await pairPost(
      jsonRequest("/api/connector/pair", { code: "A".repeat(65) }),
    );
    expect(tooLong.status).toBe(400);
  });

  it("ingest 缺少、无效或已撤销令牌时返回 401，校验请求体失败返回 400", async () => {
    const pairing = await createPairingCode();
    const token = await exchangePairingCode(pairing.code);

    const missing = await ingestPost(jsonRequest("/api/connector/ingest", {}));
    expect(missing.status).toBe(401);
    expect((await missing.json()).error).toContain("缺少连接器访问令牌");

    const wrong = await ingestPost(
      jsonRequest("/api/connector/ingest", {}, { token: "wbct_wrong" }),
    );
    expect(wrong.status).toBe(401);
    expect((await wrong.json()).error).toContain("无效或已撤销");

    const invalidJson = await ingestPost(
      jsonRequest("/api/connector/ingest", "{bad", { token: token.token }),
    );
    expect(invalidJson.status).toBe(400);

    const badPlatform = await ingestPost(
      jsonRequest(
        "/api/connector/ingest",
        stripToken(makeBatch(token.token, { platform: "kuaishou" })),
        { token: token.token },
      ),
    );
    expect(badPlatform.status).toBe(400);
    expect((await badPlatform.json()).error).toContain("不支持的平台");

    await revokeConnectorToken(token.tokenId);
    const revoked = await ingestPost(
      jsonRequest("/api/connector/ingest", stripToken(makeBatch(token.token)), {
        token: token.token,
      }),
    );
    expect(revoked.status).toBe(401);
    expect((await revoked.json()).error).toContain("无效或已撤销");
  });

  it("有效令牌 ingest 成功落库并更新最后使用时间，重复批次幂等", async () => {
    const pairing = await createPairingCode();
    const token = await exchangePairingCode(pairing.code);
    const batch = stripToken(makeBatch(token.token));

    const first = await ingestPost(
      jsonRequest("/api/connector/ingest", batch, { token: token.token }),
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      batchId: batch.batchId,
      status: "succeeded",
      recordCount: 1,
      duplicate: false,
    });

    const duplicate = await ingestPost(
      jsonRequest("/api/connector/ingest", batch, { token: token.token }),
    );
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({
      batchId: batch.batchId,
      status: "succeeded",
      recordCount: 1,
      duplicate: true,
    });

    const db = await getDb();
    const row = await db
      .select()
      .from(connectorTokens)
      .where(eq(connectorTokens.id, token.tokenId))
      .get();
    expect(row?.lastUsedAt).not.toBeNull();
  });

  it("ingest 拒绝失败批次夹带记录，保证失败批次不写流量数据", async () => {
    const pairing = await createPairingCode();
    const token = await exchangePairingCode(pairing.code);
    const batch = stripToken(
      makeBatch(token.token, {
        status: "failed",
        errorKind: "captcha_or_risk",
        errorMessage: "检测到验证码",
      }),
    );
    const response = await ingestPost(
      jsonRequest("/api/connector/ingest", batch, { token: token.token }),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("失败批次不能包含流量记录");
  });

  it("comments 接口校验回环 Host、令牌与请求体，有效令牌落库、幂等且拒绝失败批次夹带评论", async () => {
    const pairing = await createPairingCode();
    const token = await exchangePairingCode(pairing.code);
    const commentId = `api-c-${randomUUID()}`;
    const commentBatch = {
      batchId: randomUUID(),
      platform: "xiaohongshu",
      adapterVersion: "1.1.0",
      trigger: "manual",
      status: "succeeded",
      startedAt: "2026-12-27T01:00:00.000Z",
      finishedAt: "2026-12-27T01:00:05.000Z",
      errorKind: null,
      errorMessage: null,
      comments: [
        {
          commentId,
          workExternalId: "api-work-1",
          workTitle: "接口写入作品",
          authorName: "用户A",
          content: "请问适合新手吗？",
          likeCount: 1,
          replyCount: 0,
          commentedAt: "2026-12-21T02:00:00.000Z",
          raw: null,
        },
      ],
    };

    const blocked = await commentsPost(
      jsonRequest("/api/connector/comments", commentBatch, {
        host: "192.168.1.20:3000",
        token: token.token,
      }),
    );
    expect(blocked.status).toBe(403);

    const missing = await commentsPost(jsonRequest("/api/connector/comments", {}));
    expect(missing.status).toBe(401);
    expect((await missing.json()).error).toContain("缺少连接器访问令牌");

    const wrong = await commentsPost(
      jsonRequest("/api/connector/comments", {}, { token: "wbct_wrong" }),
    );
    expect(wrong.status).toBe(401);
    expect((await wrong.json()).error).toContain("无效或已撤销");

    const invalidJson = await commentsPost(
      jsonRequest("/api/connector/comments", "{bad", { token: token.token }),
    );
    expect(invalidJson.status).toBe(400);

    const badPlatform = await commentsPost(
      jsonRequest(
        "/api/connector/comments",
        { ...commentBatch, platform: "kuaishou" },
        { token: token.token },
      ),
    );
    expect(badPlatform.status).toBe(400);
    expect((await badPlatform.json()).error).toContain("不支持的平台");

    const failedWithComments = await commentsPost(
      jsonRequest(
        "/api/connector/comments",
        {
          ...commentBatch,
          status: "failed",
          errorKind: "network",
          errorMessage: "网络失败",
        },
        { token: token.token },
      ),
    );
    expect(failedWithComments.status).toBe(400);
    expect((await failedWithComments.json()).error).toContain("失败批次不能包含评论记录");

    const first = await commentsPost(
      jsonRequest("/api/connector/comments", commentBatch, { token: token.token }),
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      batchId: commentBatch.batchId,
      status: "succeeded",
      commentCount: 1,
      duplicate: false,
    });

    const duplicate = await commentsPost(
      jsonRequest("/api/connector/comments", commentBatch, { token: token.token }),
    );
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({
      batchId: commentBatch.batchId,
      status: "succeeded",
      commentCount: 1,
      duplicate: true,
    });

    const db = await getDb();
    const commentRows = db.select().from(connectorComments).all();
    expect(
      commentRows.find((row) => row.commentKey === `xiaohongshu:${commentId}`),
    ).toBeTruthy();
    expect(
      db
        .select()
        .from(connectorCommentBatches)
        .all()
        .some((row) => row.id === commentBatch.batchId),
    ).toBe(true);
    expect(db.select().from(commentInsights).all().length).toBeGreaterThan(0);

    await revokeConnectorToken(token.tokenId);
    const revoked = await commentsPost(
      jsonRequest("/api/connector/comments", commentBatch, { token: token.token }),
    );
    expect(revoked.status).toBe(401);
    expect((await revoked.json()).error).toContain("无效或已撤销");
  });
});
