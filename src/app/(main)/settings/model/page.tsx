import type { Metadata } from "next";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SETTINGS_TABS } from "@/components/layout/nav";

import { ModelConnectionTest } from "@/components/settings/model-connection-test";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPublicModelConfig } from "@/lib/ai/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "模型设置 · 创作工作台",
};

export default function ModelSettingsPage() {
  const config = getPublicModelConfig();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">
            模型设置
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            查看当前模型提供方、模型名、Base URL 与 API Key 是否已配置，并在服务端测试一次极短连接。未配置模型或配置无效时，工作台的非
            Agent 功能仍可正常使用。
          </p>
        </div>

        <SectionTabs items={SETTINGS_TABS} ariaLabel="设置导航" />

        <ModelSettingsPanel config={config} />

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>测试连接</CardTitle>
            <CardDescription>
              由服务端读取完整配置并发起一次极短请求，失败时返回中文分类原因，不回显请求头。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!config.valid ? (
              <p
                data-testid="model-test-config-hint"
                className="mb-3 text-sm leading-relaxed text-muted-foreground"
              >
                当前配置不完整或无效；仍可点击测试，服务端会返回具体原因。
              </p>
            ) : null}
            <ModelConnectionTest />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
