"use server";

import {
  testModelConnection,
  type ConnectionTestResult,
} from "@/lib/ai/connection";
import { getDb } from "@/lib/db";
import { testStoredModelConnection } from "@/lib/settings/model-settings";

export type ModelTestActionState = ConnectionTestResult;

export async function testModelConnectionAction(): Promise<ModelTestActionState> {
  const db = await getDb();
  // 优先测试已保存的模型配置；未保存过时回退环境变量配置。
  try {
    return await testStoredModelConnection(db);
  } catch {
    return testModelConnection();
  }
}
