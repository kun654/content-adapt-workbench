import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabase, getDb } from "@/lib/db";
import {
  connectorPairingCodes,
  connectorTokens,
} from "@/lib/db/schema";
import {
  authenticateConnectorToken,
  createPairingCode,
  exchangePairingCode,
  hashConnectorSecret,
  isConnectorTokenActive,
  listConnectorTokens,
  normalizePairingCode,
  revokeConnectorToken,
} from "./pairing";
import {
  CONNECTOR_PAIRING_TTL_MS,
  ConnectorAuthError,
  ConnectorNotFoundError,
} from "./types";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-connector-pairing-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

describe("连接器配对码与访问令牌", () => {
  it("配对码只保存哈希，默认 10 分钟过期且只能使用一次", async () => {
    const now = new Date("2026-12-27T01:00:00.000Z");
    const pairing = await createPairingCode(now);
    expect(pairing.code).toMatch(/^[0-9A-F]{8}$/);
    expect(pairing.expiresAt.getTime() - now.getTime()).toBe(CONNECTOR_PAIRING_TTL_MS);

    const db = await getDb();
    const row = await db
      .select()
      .from(connectorPairingCodes)
      .where(eq(connectorPairingCodes.codeHash, hashConnectorSecret(pairing.code)))
      .get();
    expect(row).toBeDefined();
    expect(row?.codeHash).not.toBe(pairing.code);
    expect(row?.codeHash).toBe(hashConnectorSecret(pairing.code));
    expect(row?.usedAt).toBeNull();

    expect(normalizePairingCode(" ab-cd 12 ")).toBe("ABCD12");

    const exchanged = await exchangePairingCode(pairing.code.toLowerCase(), now);
    expect(exchanged.token).toMatch(/^wbct_/);
    expect(exchanged.tokenId).toBeTruthy();

    const tokenRow = await db
      .select()
      .from(connectorTokens)
      .where(eq(connectorTokens.id, exchanged.tokenId))
      .get();
    expect(tokenRow?.tokenHash).toBe(hashConnectorSecret(exchanged.token));
    expect(tokenRow?.tokenHash).not.toContain(exchanged.token);
    expect(tokenRow?.lastUsedAt).toBeNull();
    expect(tokenRow?.revokedAt).toBeNull();

    const usedCodeRow = await db
      .select()
      .from(connectorPairingCodes)
      .where(eq(connectorPairingCodes.codeHash, hashConnectorSecret(pairing.code)))
      .get();
    expect(usedCodeRow?.usedAt?.toISOString()).toBe(now.toISOString());

    await expect(exchangePairingCode(pairing.code, now)).rejects.toThrow(ConnectorAuthError);
    await expect(exchangePairingCode(pairing.code, now)).rejects.toThrow(/已使用/);
  });

  it("过期、不存在或空配对码被拒绝", async () => {
    const now = new Date("2026-12-27T02:00:00.000Z");
    const pairing = await createPairingCode(now, 1_000);
    await expect(
      exchangePairingCode(pairing.code, new Date(now.getTime() + 2_000)),
    ).rejects.toThrow(/已过期/);
    await expect(exchangePairingCode("DEADBEEF", now)).rejects.toThrow(/无效或不存在/);
    await expect(exchangePairingCode("   ", now)).rejects.toThrow(/无效或不存在/);
  });

  it("令牌可认证并更新最后使用时间，撤销后立即失效", async () => {
    const now = new Date("2026-12-27T03:00:00.000Z");
    const firstPairing = await createPairingCode(now);
    const first = await exchangePairingCode(firstPairing.code, now);
    const secondPairing = await createPairingCode(now);
    const second = await exchangePairingCode(
      secondPairing.code,
      new Date(now.getTime() + 1_000),
    );

    expect(await authenticateConnectorToken(null)).toBeNull();
    expect(await authenticateConnectorToken("wbct_wrong")).toBeNull();

    const usedAt = new Date("2026-12-27T03:05:00.000Z");
    expect(await authenticateConnectorToken(first.token, usedAt)).toEqual({
      tokenId: first.tokenId,
    });
    const db = await getDb();
    const usedRow = await db
      .select()
      .from(connectorTokens)
      .where(eq(connectorTokens.id, first.tokenId))
      .get();
    expect(usedRow?.lastUsedAt?.toISOString()).toBe(usedAt.toISOString());

    const tokens = await listConnectorTokens();
    expect(tokens[0].id).toBe(second.tokenId);
    expect(tokens[0].fingerprint).toBe(hashConnectorSecret(second.token).slice(0, 12));
    expect(tokens.some((token) => token.id === first.tokenId)).toBe(true);
    expect(JSON.stringify(tokens)).not.toContain(first.token);
    expect(JSON.stringify(tokens)).not.toContain(second.token);

    const revoked = await revokeConnectorToken(first.tokenId, usedAt);
    expect(revoked.revokedAt?.toISOString()).toBe(usedAt.toISOString());
    expect(await authenticateConnectorToken(first.token, usedAt)).toBeNull();
    expect(await isConnectorTokenActive(first.tokenId)).toBe(false);
    expect(await isConnectorTokenActive(second.tokenId)).toBe(true);
    expect(await isConnectorTokenActive(null)).toBe(false);
    expect(await isConnectorTokenActive("missing-token")).toBe(false);
    const revokedAgain = await revokeConnectorToken(first.tokenId, usedAt);
    expect(revokedAgain.revokedAt?.toISOString()).toBe(usedAt.toISOString());
    expect(await authenticateConnectorToken(second.token, usedAt)).toEqual({
      tokenId: second.tokenId,
    });

    await expect(revokeConnectorToken("missing-token")).rejects.toThrow(
      ConnectorNotFoundError,
    );
  });
});
