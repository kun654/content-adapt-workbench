import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { CredentialForm } from "@/components/auth/credential-form";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "登录 · 创作工作台",
};

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/workspace");
  }

  return (
    <CredentialForm
      action={loginAction}
      title="登录创作工作台"
      description="一份母稿，适配小红书、公众号、抖音、视频号。"
      submitLabel="登录"
      pendingLabel="登录中…"
      passwordAutoComplete="current-password"
      alternative={{ text: "还没有账号？", linkLabel: "去注册", href: "/register" }}
    />
  );
}
