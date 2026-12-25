"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clearAttempts, consumeAttempt } from "@/lib/auth/rate-limit";
import { endSession, startSession } from "@/lib/auth/session";
import { authenticateUser, registerUser } from "@/lib/auth/service";
import {
  loginSchema,
  registerSchema,
  toAuthFieldErrors,
  type AuthFieldErrors,
} from "@/lib/auth/validation";

export type AuthFormState = {
  errors?: AuthFieldErrors;
  message?: string;
};

function fieldText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function readCredentials(formData: FormData) {
  return {
    email: fieldText(formData, "email"),
    password: fieldText(formData, "password"),
  };
}

async function clientIp(): Promise<string> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headerStore.get("x-real-ip") || "local";
}

export async function registerAction(
  _previousState: AuthFormState | undefined,
  formData: FormData,
): Promise<AuthFormState | undefined> {
  const parsed = registerSchema.safeParse(readCredentials(formData));
  if (!parsed.success) {
    return { errors: toAuthFieldErrors(parsed.error) };
  }

  const limitKey = `register:${await clientIp()}`;
  if (!consumeAttempt(limitKey, 20, 60 * 60 * 1000)) {
    return { message: "操作过于频繁，请稍后再试" };
  }

  const result = await registerUser(parsed.data);
  if (!result.ok) {
    return { errors: { email: "该邮箱已注册，请直接登录" } };
  }

  await startSession(result.user.id);
  redirect("/workspace");
}

export async function loginAction(
  _previousState: AuthFormState | undefined,
  formData: FormData,
): Promise<AuthFormState | undefined> {
  const parsed = loginSchema.safeParse(readCredentials(formData));
  if (!parsed.success) {
    return { errors: toAuthFieldErrors(parsed.error) };
  }

  const limitKey = `login:${await clientIp()}:${parsed.data.email}`;
  if (!consumeAttempt(limitKey, 10, 15 * 60 * 1000)) {
    return { message: "尝试次数过多，请稍后再试" };
  }

  const user = await authenticateUser(parsed.data);
  if (!user) {
    return { message: "邮箱或密码错误" };
  }

  clearAttempts(limitKey);
  await startSession(user.id);
  redirect("/workspace");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
