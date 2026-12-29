"use server";

import {
  testModelConnection,
  type ConnectionTestResult,
} from "@/lib/ai/connection";

export type ModelTestActionState = ConnectionTestResult;

export async function testModelConnectionAction(): Promise<ModelTestActionState> {
  return testModelConnection();
}
