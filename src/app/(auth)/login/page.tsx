import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "登录 · 创作工作台",
};

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/workspace");
  }

  return <LoginForm />;
}
