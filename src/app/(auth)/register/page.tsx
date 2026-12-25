import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "注册 · 创作工作台",
};

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/workspace");
  }

  return <RegisterForm />;
}
