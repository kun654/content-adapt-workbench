import { createHash, randomBytes, randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { connectorPairingCodes, connectorTokens } from "@/lib/db/schema";
import {
  CONNECTOR_PAIRING_TTL_MS,
  ConnectorAuthError,
  ConnectorNotFoundError,
  type ConnectorPairingCode,
  type ConnectorTokenView,
} from "./types";

export function hashConnectorSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizePairingCode(value: string): string {
  return value.trim().replace(/[\s-]/g, "").toUpperCase();
}

function generatePairingCodeValue(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

function generateTokenValue(): string {
  return `wbct_${randomBytes(32).toString("base64url")}`;
}

export async function createPairingCode(
  now = new Date(),
  ttlMs = CONNECTOR_PAIRING_TTL_MS,
): Promise<ConnectorPairingCode> {
  const code = generatePairingCodeValue();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const db = await getDb();
  await db.insert(connectorPairingCodes).values({
    id: randomUUID(),
    codeHash: hashConnectorSecret(code),
    expiresAt,
    createdAt: now,
  });
  return { code, expiresAt };
}

export async function exchangePairingCode(
  rawCode: string,
  now = new Date(),
): Promise<{ token: string; tokenId: string }> {
  const code = normalizePairingCode(rawCode);
  if (!code) {
    throw new ConnectorAuthError("配对码无效或不存在");
  }
  const codeHash = hashConnectorSecret(code);
  const tokenValue = generateTokenValue();
  const tokenId = randomUUID();
  const db = await getDb();

  return db.transaction((tx) => {
    const codeRow = tx
      .select()
      .from(connectorPairingCodes)
      .where(eq(connectorPairingCodes.codeHash, codeHash))
      .get();
    if (!codeRow) {
      throw new ConnectorAuthError("配对码无效或不存在");
    }
    if (codeRow.usedAt) {
      throw new ConnectorAuthError("配对码已使用，请重新生成");
    }
    if (codeRow.expiresAt.getTime() <= now.getTime()) {
      throw new ConnectorAuthError("配对码已过期，请重新生成");
    }

    tx.update(connectorPairingCodes)
      .set({ usedAt: now })
      .where(eq(connectorPairingCodes.id, codeRow.id))
      .run();
    tx.insert(connectorTokens)
      .values({
        id: tokenId,
        tokenHash: hashConnectorSecret(tokenValue),
        createdAt: now,
      })
      .run();

    return { token: tokenValue, tokenId };
  });
}

export async function authenticateConnectorToken(
  rawToken: string | null | undefined,
  now = new Date(),
): Promise<{ tokenId: string } | null> {
  const token = rawToken?.trim() ?? "";
  if (!token) {
    return null;
  }
  const db = await getDb();
  const row = await db
    .select()
    .from(connectorTokens)
    .where(eq(connectorTokens.tokenHash, hashConnectorSecret(token)))
    .get();
  if (!row || row.revokedAt) {
    return null;
  }
  await db
    .update(connectorTokens)
    .set({ lastUsedAt: now })
    .where(eq(connectorTokens.id, row.id));
  return { tokenId: row.id };
}

function toTokenView(row: {
  id: string;
  tokenHash: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}): ConnectorTokenView {
  return {
    id: row.id,
    fingerprint: row.tokenHash.slice(0, 12),
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
  };
}

export async function listConnectorTokens(): Promise<ConnectorTokenView[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: connectorTokens.id,
      tokenHash: connectorTokens.tokenHash,
      createdAt: connectorTokens.createdAt,
      lastUsedAt: connectorTokens.lastUsedAt,
      revokedAt: connectorTokens.revokedAt,
    })
    .from(connectorTokens)
    .orderBy(desc(connectorTokens.createdAt));
  return rows.map(toTokenView);
}

export async function isConnectorTokenActive(
  tokenId: string | null | undefined,
): Promise<boolean> {
  if (!tokenId) {
    return false;
  }
  const db = await getDb();
  const row = await db
    .select({ revokedAt: connectorTokens.revokedAt })
    .from(connectorTokens)
    .where(eq(connectorTokens.id, tokenId))
    .get();
  return Boolean(row && row.revokedAt === null);
}

export async function revokeConnectorToken(
  id: string,
  now = new Date(),
): Promise<ConnectorTokenView> {
  const db = await getDb();
  const existing = await db
    .select({
      id: connectorTokens.id,
      tokenHash: connectorTokens.tokenHash,
      createdAt: connectorTokens.createdAt,
      lastUsedAt: connectorTokens.lastUsedAt,
      revokedAt: connectorTokens.revokedAt,
    })
    .from(connectorTokens)
    .where(eq(connectorTokens.id, id))
    .get();
  if (!existing) {
    throw new ConnectorNotFoundError("连接器令牌不存在");
  }
  if (existing.revokedAt) {
    return toTokenView(existing);
  }
  const [row] = await db
    .update(connectorTokens)
    .set({ revokedAt: now })
    .where(eq(connectorTokens.id, id))
    .returning({
      id: connectorTokens.id,
      tokenHash: connectorTokens.tokenHash,
      createdAt: connectorTokens.createdAt,
      lastUsedAt: connectorTokens.lastUsedAt,
      revokedAt: connectorTokens.revokedAt,
    });
  return toTokenView(row);
}
