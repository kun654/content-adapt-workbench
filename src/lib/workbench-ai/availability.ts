import { getWorkerAvailability } from "@/lib/agent/worker-heartbeat";
import { getPublicModelConfig, type ModelEnv } from "@/lib/ai/config";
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
  const model = getPublicModelConfig(env);
  let workerAvailable = false;
  try {
    const db = await getDb();
    workerAvailable = getWorkerAvailability(db).available;
  } catch {
    workerAvailable = false;
  }
  const messages: string[] = [];
  if (!model.valid) {
    messages.push(`模型未配置或配置无效：${model.error ?? "请检查模型设置。"}`);
  }
  if (!workerAvailable) {
    messages.push("Worker 未启动或暂不可用。请先运行 npm run worker 后再使用 AI 功能。");
  }
  return {
    available: model.valid && workerAvailable,
    modelValid: model.valid,
    modelError: model.valid ? null : (model.error ?? "请检查模型设置。"),
    workerAvailable,
    message: messages.length > 0 ? messages.join(" ") : null,
  };
}
