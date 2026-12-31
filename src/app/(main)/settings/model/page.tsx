import type { Metadata } from "next";
import { AssistantPreferencesPanel } from "@/components/settings/assistant-preferences-panel";
import { ExecutionModeSetting } from "@/components/settings/execution-mode-setting";
import { ModelSettingsForm } from "@/components/settings/model-settings-form";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getDb } from "@/lib/db";
import { getPublicModelSettings } from "@/lib/settings/model-settings";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "设置 · AI 助手 · 创作工作台",
};

export default async function ModelSettingsPage() {
  const db = await getDb();
  const model = getPublicModelSettings(db);
  const settings = getWorkbenchSettings(db);

  return (
    <div className="motion-rise-in flex flex-col gap-4">
      <SettingsHeader title="AI 助手" description="设置助手默认的模型与执行权限。" />
      <SettingsSection title="执行模式">
        <ExecutionModeSetting />
      </SettingsSection>
      <SettingsSection title="模型配置">
        <ModelSettingsForm initial={model} />
      </SettingsSection>
      <SettingsSection title="助手偏好">
        <AssistantPreferencesPanel initial={settings.assistant} />
      </SettingsSection>
    </div>
  );
}
