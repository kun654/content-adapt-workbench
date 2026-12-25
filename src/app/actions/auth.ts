"use server";

import { redirect } from "next/navigation";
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

export async function registerAction(
  _previousState: AuthFormState | undefined,
  formData: FormData,
): Promise<AuthFormState | undefined> {
  const parsed = registerSchema.safeParse({
    email: fieldText(formData, "email"),
    password: fieldText(formData, "password"),
  });

  if (!parsed.success) {
    return { errors: toAuthFieldErrors(parsed.error) };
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
  const parsed = loginSchema.safeParse({
    email: fieldText(formData, "email"),
    password: fieldText(formData, "password"),
  });

  if (!parsed.success) {
    return { errors: toAuthFieldErrors(parsed.error) };
  }

  const user = await authenticateUser(parsed.data.email, parsed.data.password);
  if (!user) {
    return { message: "邮箱或密码错误" };
  }

  await startSession(user.id);
  redirect("/workspace");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
