import { z } from "zod";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => EMAIL_PATTERN.test(value), { error: "请输入有效的邮箱地址" });

const PASSWORD_MESSAGE = "密码需为 8–72 位，且同时包含字母和数字";

const newPasswordField = z
  .string()
  .min(8, { error: PASSWORD_MESSAGE })
  .max(72, { error: PASSWORD_MESSAGE })
  .regex(/[A-Za-z]/, { error: PASSWORD_MESSAGE })
  .regex(/[0-9]/, { error: PASSWORD_MESSAGE });

export const registerSchema = z.object({
  email: emailField,
  password: newPasswordField,
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, { error: "请输入密码" }),
});

export type AuthFieldErrors = {
  email?: string;
  password?: string;
};

export function toAuthFieldErrors(error: z.ZodError): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if ((field === "email" || field === "password") && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}
