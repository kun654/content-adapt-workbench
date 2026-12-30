import type { Metadata } from "next";
import { ExecutionModeSetting } from "@/components/settings/execution-mode-setting";
import { ModelConnectionTest } from "@/components/settings/model-connection-test";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getPublicModelConfig } from "@/lib/ai/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "模型设置 · 创作工作台",
};

export default function ModelSettingsPage() {
  const config = getPublicModelConfig();

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="模型设置"
        description="配置 Agent 的默认执行模式，查看当前模型提供方、模型名、Base URL 与 API Key 是否已配置，并在服务端测试一次极短连接。未配置模型或配置无效时，工作台的非 Agent 功能仍可正常使用。"
      />

      <SettingsSection
        title="执行模式"
        description="决定新会话里 Agent 对写操作与工具调用的默认权限策略。"
      >
        <ExecutionModeSetting />
      </SettingsSection>

      <ModelSettingsPanel config={config} />

      <SettingsSection
        title="测试连接"
        description="由服务端读取完整配置并发起一次极短请求，失败时返回中文分类原因，不回显请求头。"
      >
        {!config.valid ? (
          <p
            data-testid="model-test-config-hint"
            className="text-sm leading-relaxed text-muted-foreground"
          >
            当前配置不完整或无效；仍可点击测试，服务端会返回具体原因。
          </p>
        ) : null}
        <ModelConnectionTest />
      </SettingsSection>
    </div>
  );
}
