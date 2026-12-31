import { getWorkerAvailability } from "@/lib/agent/worker-heartbeat";
import type { ModelEnv } from "@/lib/ai/config";
import { getEffectivePublicModelConfigFromDb } from "@/lib/settings/model-settings";
import { getDb } from "@/lib/db";

export type WorkbenchAiAvailability = {
  available: boolean;
  modelValid: boolean;
  modelError: string | null;
  workerAvailable: boolean;
  message: string | null;
};

export async function getWorkbenchAiAvailability(
  env: ModelEnv = process.env,
): Promise<WorkbenchAiAvailability> {
  const model = await getEffectivePublicModelConfigFromDb(env);
  let workerAvailable = false;
  try {
    const db = await getDb();
    workerAvailable = getWorkerAvailability(db).available;
  } catch {
    workerAvailable = false;
  }
  const messages: string[] = [];
  if (!model.valid) {
    messages.push("还没有配置好模型，请先在设置中完成模型接入。");
  }
  if (!workerAvailable) {
    messages.push("AI 助手暂不可用，请稍后重试。");
  }
  return {
    available: model.valid && workerAvailable,
    modelValid: model.valid,
    modelError: model.valid ? null : (model.error ?? "请检查模型设置。"),
    workerAvailable,
    message: messages.length > 0 ? messages.join(" ") : null,
  };
}
