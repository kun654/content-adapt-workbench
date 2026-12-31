"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import {
  confirmExternalAction,
  createDataSource,
  deleteDataSource,
  McpServiceError,
  parseEnvInputText,
  rejectExternalAction,
  saveToolGrants,
  setDataSourceEnabled,
  testDataSourceConnection,
  updateDataSource,
} from "@/lib/mcp";
import { fieldText } from "@/lib/shared/forms";

export type DataSourceFormActionState = {
  ok?: boolean;
  message?: string;
};

export type GrantsFormActionState = {
  ok?: boolean;
  message?: string;
};

function parseArgsText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function messageOf(error: unknown): string {
  if (error instanceof McpServiceError) return error.message;
  return "操作失败，请稍后重试。";
}

export async function createDataSourceAction(
  _previousState: DataSourceFormActionState | undefined,
  formData: FormData,
): Promise<DataSourceFormActionState> {
  const db = await getDb();
  try {
    const envText = fieldText(formData, "env");
    const env = envText.trim() ? parseEnvInputText(envText) : {};
    const source = createDataSource(db, {
      name: fieldText(formData, "name"),
      description: fieldText(formData, "description"),
      command: fieldText(formData, "command"),
      args: parseArgsText(fieldText(formData, "args")),
      env,
      ...(formData.get("enabled") === null
        ? {}
        : { enabled: fieldText(formData, "enabled") !== "false" }),
    });
    revalidatePath("/settings/data-sources");
    return { ok: true, message: `数据源「${source.name}」已添加，请点击「测试连接」发现工具。` };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function updateDataSourceAction(
  _previousState: DataSourceFormActionState | undefined,
  formData: FormData,
): Promise<DataSourceFormActionState> {
  const db = await getDb();
  try {
    const envText = fieldText(formData, "env");
    // 编辑时环境变量留空保持原值；填写则整体替换。
    const env = envText.trim() ? parseEnvInputText(envText) : undefined;
    const source = updateDataSource(db, {
      id: fieldText(formData, "id"),
      name: fieldText(formData, "name"),
      ...(formData.get("description") === null
        ? {}
        : { description: fieldText(formData, "description") }),
      command: fieldText(formData, "command"),
      args: parseArgsText(fieldText(formData, "args")),
      ...(env === undefined ? {} : { env }),
      ...(formData.get("enabled") === null
        ? {}
        : { enabled: fieldText(formData, "enabled") !== "false" }),
    });
    revalidatePath("/settings/data-sources");
    return {
      ok: true,
      message: `数据源「${source.name}」已保存。如修改了命令、参数或环境变量，需重新测试连接并重新保存授权。`,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function toggleDataSourceAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    setDataSourceEnabled(db, {
      id: fieldText(formData, "id"),
      enabled: fieldText(formData, "enabled") === "true",
    });
  } catch (error) {
    if (!(error instanceof McpServiceError)) {
      throw error;
    }
  }
  revalidatePath("/settings/data-sources");
}

export async function testDataSourceAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    await testDataSourceConnection(db, { id: fieldText(formData, "id") });
  } catch (error) {
    if (!(error instanceof McpServiceError)) {
      throw error;
    }
  }
  revalidatePath("/settings/data-sources");
}

export async function saveGrantsAction(
  _previousState: GrantsFormActionState | undefined,
  formData: FormData,
): Promise<GrantsFormActionState> {
  const db = await getDb();
  const sourceId = fieldText(formData, "sourceId");
  const toolNames = formData
    .getAll("toolName")
    .map((value) => (typeof value === "string" ? value : ""))
    .filter(Boolean);
  const grants = toolNames.map((toolName) => ({
    toolName,
    capability: fieldText(formData, `capability:${toolName}`),
    enabled: formData.get(`enabled:${toolName}`) === "on",
  }));
  try {
    saveToolGrants(db, { sourceId, grants });
    revalidatePath("/settings/data-sources");
    return { ok: true, message: "工具授权已保存，将在新的 Agent 运行中生效。" };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function confirmExternalActionAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    await confirmExternalAction(db, { actionId: fieldText(formData, "actionId") });
  } catch (error) {
    if (!(error instanceof McpServiceError)) {
      throw error;
    }
  }
  revalidatePath("/settings/data-sources");
}

export async function rejectExternalActionAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    rejectExternalAction(db, { actionId: fieldText(formData, "actionId") });
  } catch (error) {
    if (!(error instanceof McpServiceError)) {
      throw error;
    }
  }
  revalidatePath("/settings/data-sources");
}

export async function deleteDataSourceAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    deleteDataSource(db, { id: fieldText(formData, "id") });
  } catch (error) {
    if (!(error instanceof McpServiceError)) {
      throw error;
    }
  }
  revalidatePath("/settings/data-sources");
}
