import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { registerAction } from "@/app/actions/auth";
import { CredentialForm } from "@/components/auth/credential-form";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "注册 · 创作工作台",
};

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/workspace");
  }

  return (
    <CredentialForm
      action={registerAction}
      title="注册创作工作台"
      description="免费每月适配 5 条内容，1 个账号即可开始。"
      submitLabel="注册"
      pendingLabel="注册中…"
      passwordAutoComplete="new-password"
      passwordHint="至少 8 位，需同时包含字母和数字。"
      alternative={{ text: "已有账号？", linkLabel: "去登录", href: "/login" }}
    />
  );
}
