import { z } from "zod";
import { isSameOriginRequest } from "@/lib/data/request";
import { getDb, type Database } from "@/lib/db";
import {
  getPublicModelSettings,
  saveModelSettings,
} from "@/lib/settings/model-settings";
import {
  assistantInputSchema,
  exportScopeInputSchema,
  getWorkbenchSettings,
  setAutoBackup,
  SettingsValidationError,
  syncInputSchema,
  updateAssistantPreferences,
  updateExportScope,
  updateSyncSettings,
} from "@/lib/settings/workbench-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const putBodySchema = z.object({
  sync: syncInputSchema.optional(),
  assistant: assistantInputSchema.optional(),
  exportScope: exportScopeInputSchema.optional(),
  autoBackup: z.boolean().optional(),
  model: z
    .object({
      provider: z.string(),
      modelName: z.string().optional(),
      baseUrl: z.string().optional(),
      apiKey: z.string().optional(),
    })
    .strict()
    .optional(),
})
  .strict();

export function buildSettingsPayload(db: Database) {
  const settings = getWorkbenchSettings(db);
  const model = getPublicModelSettings(db);
  return {
    assistant: settings.assistant,
    sync: settings.sync,
    exportScope: settings.exportScope,
    autoBackup: settings.autoBackup,
    model,
    updatedAt: settings.updatedAt?.toISOString() ?? null,
  };
}

export async function GET(): Promise<Response> {
  try {
    const db = await getDb();
    return Response.json(buildSettingsPayload(db), { status: 200, headers: NO_STORE });
  } catch {
    return Response.json({ error: "读取设置失败，请稍后重试。" }, { status: 500, headers: NO_STORE });
  }
}

export async function PUT(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return Response.json({ error: "请求来源校验失败。" }, { status: 403, headers: NO_STORE });
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "请求体不是合法 JSON。" }, { status: 400, headers: NO_STORE });
  }
  const parsed = putBodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "设置参数不合法。" },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const db = await getDb();
    const body = parsed.data;
    if (body.sync) updateSyncSettings(db, body.sync);
    if (body.assistant) updateAssistantPreferences(db, body.assistant);
    if (body.exportScope) updateExportScope(db, body.exportScope);
    if (body.autoBackup !== undefined) setAutoBackup(db, body.autoBackup);
    if (body.model) {
      saveModelSettings(db, {
        provider: body.model.provider,
        modelName: body.model.modelName ?? "",
        baseUrl: body.model.baseUrl ?? "",
        apiKey: body.model.apiKey ?? "",
      });
    }
    return Response.json(buildSettingsPayload(db), { status: 200, headers: NO_STORE });
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return Response.json({ error: error.message }, { status: 400, headers: NO_STORE });
    }
    return Response.json({ error: "保存设置失败，请稍后重试。" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(): Promise<Response> {
  return Response.json(
    { error: "不支持的方法；设置变更请使用 PUT。" },
    { status: 405, headers: { ...NO_STORE, Allow: "GET, PUT" } },
  );
}

