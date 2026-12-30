import type { Metadata } from "next";
import { ExecutionModeSetting } from "@/components/settings/execution-mode-setting";
import { ModelConnectionTest } from "@/components/settings/model-connection-test";
import { ModelSettingsPanel } from "@/components/settings/model-settings-panel";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getPublicModelConfig } from "@/lib/ai/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI 助手 · 创作工作台",
};

export default function ModelSettingsPage() {
  const config = getPublicModelConfig();

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="AI 助手"
        description="配置 AI 助手的模型接入与执行模式；未配置模型时其他功能仍可正常使用。"
      />

      <SettingsSection
        title="执行模式"
        description="决定 AI 助手在新会话中写操作与调用工具的默认权限。"
      >
        <ExecutionModeSetting />
      </SettingsSection>

      <ModelSettingsPanel config={config} />

      <SettingsSection
        title="测试模型连接"
        description="用当前配置发送一次极短请求，验证模型是否可用。"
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
