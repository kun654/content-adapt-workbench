import { createHash, randomBytes, randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { extensionDevices } from "@/lib/db/schema";
import { ExtensionNotFoundError, type ExtensionDeviceView, type ExtensionStatus } from "./types";

export const EXTENSION_ONLINE_WINDOW_MS = 45 * 1000;

export function hashExtensionSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function generateTokenValue(): string {
  return `wbex_${randomBytes(32).toString("base64url")}`;
}

export async function registerExtensionDevice(
  input: { name?: string; extensionVersion?: string } = {},
  now = new Date(),
): Promise<{ token: string; deviceId: string }> {
  const tokenValue = generateTokenValue();
  const deviceId = randomUUID();
  const name = input.name?.trim().slice(0, 80) || "浏览器扩展";
  const version = input.extensionVersion?.trim().slice(0, 40) || null;
  const db = await getDb();
  await db.insert(extensionDevices).values({
    id: deviceId,
    name,
    tokenHash: hashExtensionSecret(tokenValue),
    extensionVersion: version,
    createdAt: now,
    lastSeenAt: now,
  });
  return { token: tokenValue, deviceId };
}

export async function authenticateExtensionToken(
  rawToken: string | null | undefined,
  now = new Date(),
  options: { touch?: boolean } = {},
): Promise<{ deviceId: string; name: string } | null> {
  const token = rawToken?.trim() ?? "";
  if (!token) {
    return null;
  }
  const db = await getDb();
  const row = await db
    .select({
      id: extensionDevices.id,
      name: extensionDevices.name,
      revokedAt: extensionDevices.revokedAt,
    })
    .from(extensionDevices)
    .where(eq(extensionDevices.tokenHash, hashExtensionSecret(token)))
    .get();
  if (!row || row.revokedAt) {
    return null;
  }
  if (options.touch !== false) {
    await db
      .update(extensionDevices)
      .set({ lastSeenAt: now })
      .where(eq(extensionDevices.id, row.id));
  }
  return { deviceId: row.id, name: row.name };
}

export function toExtensionDeviceView(
  row: {
    id: string;
    name: string;
    extensionVersion: string | null;
    createdAt: Date;
    lastSeenAt: Date | null;
    revokedAt: Date | null;
  },
  now = new Date(),
): ExtensionDeviceView {
  const online =
    row.revokedAt === null &&
    row.lastSeenAt !== null &&
    now.getTime() - row.lastSeenAt.getTime() <= EXTENSION_ONLINE_WINDOW_MS;
  return {
    id: row.id,
    name: row.name,
    extensionVersion: row.extensionVersion,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    revokedAt: row.revokedAt,
    online,
  };
}

export async function listExtensionDevices(
  now = new Date(),
): Promise<ExtensionDeviceView[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: extensionDevices.id,
      name: extensionDevices.name,
      extensionVersion: extensionDevices.extensionVersion,
      createdAt: extensionDevices.createdAt,
      lastSeenAt: extensionDevices.lastSeenAt,
      revokedAt: extensionDevices.revokedAt,
    })
    .from(extensionDevices)
    .orderBy(desc(extensionDevices.createdAt));
  return rows.map((row) => toExtensionDeviceView(row, now));
}

export async function getExtensionStatus(now = new Date()): Promise<ExtensionStatus> {
  const devices = await listExtensionDevices(now);
  const active = devices.filter((device) => device.revokedAt === null);
  const lastSeen = active
    .map((device) => device.lastSeenAt)
    .filter((value): value is Date => value !== null)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  return {
    activeDevices: active.length,
    online: active.some((device) => device.online),
    lastSeenAt: lastSeen,
    devices,
  };
}

export async function revokeExtensionDevice(
  id: string,
  now = new Date(),
): Promise<ExtensionDeviceView> {
  const db = await getDb();
  const existing = await db
    .select({
      id: extensionDevices.id,
      name: extensionDevices.name,
      extensionVersion: extensionDevices.extensionVersion,
      createdAt: extensionDevices.createdAt,
      lastSeenAt: extensionDevices.lastSeenAt,
      revokedAt: extensionDevices.revokedAt,
    })
    .from(extensionDevices)
    .where(eq(extensionDevices.id, id))
    .get();
  if (!existing) {
    throw new ExtensionNotFoundError("扩展设备不存在");
  }
  if (existing.revokedAt) {
    return toExtensionDeviceView(existing, now);
  }
  const [row] = await db
    .update(extensionDevices)
    .set({ revokedAt: now })
    .where(eq(extensionDevices.id, id))
    .returning({
      id: extensionDevices.id,
      name: extensionDevices.name,
      extensionVersion: extensionDevices.extensionVersion,
      createdAt: extensionDevices.createdAt,
      lastSeenAt: extensionDevices.lastSeenAt,
      revokedAt: extensionDevices.revokedAt,
    });
  return toExtensionDeviceView(row, now);
}
