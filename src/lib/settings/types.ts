export const SETTINGS_SINGLETON_ID = "default";

export const SYNC_MODES = ["daily", "interval", "manual"] as const;
export type SyncMode = (typeof SYNC_MODES)[number];

export const SYNC_MODE_LABELS: Record<SyncMode, string> = {
  daily: "每天定时",
  interval: "间隔同步",
  manual: "仅手动",
};

export const MODEL_SETTING_PROVIDERS = [
  "demo",
  "openai",
  "deepseek",
  "anthropic",
] as const;
export type ModelSettingProvider = (typeof MODEL_SETTING_PROVIDERS)[number];

export const MODEL_SETTING_PROVIDER_LABELS: Record<ModelSettingProvider, string> = {
  demo: "演示模型（本地）",
  openai: "OpenAI 兼容接口",
  deepseek: "DeepSeek",
  anthropic: "Anthropic",
};

export type SyncScope = {
  content: boolean;
  followers: boolean;
  comments: boolean;
};

export type ExportScope = {
  content: boolean;
  schedule: boolean;
  data: boolean;
  prefs: boolean;
};

export type AssistantPreferences = {
  showPoints: boolean;
  attachProject: boolean;
  confirmPublish: boolean;
};

export type SyncSettings = {
  mode: SyncMode;
  times: string[];
  intervalHours: number;
  scope: SyncScope;
};

export type WorkbenchSettings = {
  assistant: AssistantPreferences;
  sync: SyncSettings;
  exportScope: ExportScope;
  autoBackup: boolean;
  updatedAt: Date | null;
};

export type PublicModelSettings = {
  provider: ModelSettingProvider;
  providerLabel: string;
  modelName: string;
  baseUrl: string;
  apiKeyConfigured: boolean;
  valid: boolean;
  error: string | null;
  updatedAt: Date | null;
};
