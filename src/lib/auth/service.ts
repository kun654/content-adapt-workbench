import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "./password";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type AuthUser = {
  id: string;
  email: string;
};

type CredentialsInput = {
  email: string;
  password: string;
};

export type RegisterResult =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: "email_taken" };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function registerUser({ email, password }: CredentialsInput): Promise<RegisterResult> {
  const db = await getDb();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing) {
    return { ok: false, reason: "email_taken" };
  }

  const passwordHash = await hashPassword(password);
  const id = randomUUID();

  try {
    await db.insert(users).values({ id, email, passwordHash });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, reason: "email_taken" };
    }
    throw error;
  }

  return { ok: true, user: { id, email } };
}

export async function authenticateUser({
  email,
  password,
}: CredentialsInput): Promise<AuthUser | null> {
  const db = await getDb();
  const [user] = await db
    .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    return null;
  }

  const valid = await verifyPassword(password, user.passwordHash);
  return valid ? { id: user.id, email: user.email } : null;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    id: randomUUID(),
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });

  return { token, expiresAt };
}

export async function getSessionUser(token: string): Promise<AuthUser | null> {
  const db = await getDb();
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);

  return user ?? null;
}

export async function destroySession(token: string): Promise<void> {
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (typeof current === "object" && current !== null) {
    if (
      "code" in current &&
      (current.code === "SQLITE_CONSTRAINT_UNIQUE" || current.code === "SQLITE_CONSTRAINT_PRIMARYKEY")
    ) {
      return true;
    }
    if (
      "message" in current &&
      typeof current.message === "string" &&
      current.message.includes("UNIQUE constraint failed")
    ) {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}
