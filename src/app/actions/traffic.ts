"use server";

import { revalidatePath } from "next/cache";
import { fieldText } from "@/lib/shared/forms";
import {
  deleteCsvBatch,
  importCsvText,
  loadDemoTraffic,
  previewCsvImport,
} from "@/lib/traffic/service";
import {
  CSV_MAPPING_FIELDS,
  CsvImportError,
  TrafficNotFoundError,
  TrafficValidationError,
  type CsvImportAnalysis,
  type CsvImportResult,
  type CsvMappingInput,
} from "@/lib/traffic/types";
import { validateCsvFileMeta } from "@/lib/traffic/csv";

export type DemoDataState = {
  ok?: boolean;
  message?: string;
};

export type CsvDeleteState = {
  ok?: boolean;
  message?: string;
};

export type CsvPreviewActionResult =
  | { ok: true; analysis: CsvImportAnalysis }
  | { ok: false; message: string };

export type CsvImportActionResult =
  | { ok: true; result: CsvImportResult }
  | { ok: false; message: string };

function sanitizeMapping(raw: unknown): CsvMappingInput | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const source = raw as Record<string, unknown>;
  const mapping: CsvMappingInput = {};
  let hasValue = false;
  for (const field of CSV_MAPPING_FIELDS) {
    const value = source[field];
    if (typeof value === "string" || typeof value === "number" || value === null) {
      mapping[field] = value;
      hasValue = true;
    }
  }
  return hasValue ? mapping : undefined;
}

function readCsvInput(input: unknown):
  | { ok: true; text: string; fileName: string; mapping: CsvMappingInput | undefined }
  | { ok: false; message: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, message: "CSV 导入参数无效。" };
  }
  const raw = input as { text?: unknown; fileName?: unknown; mapping?: unknown };
  const text = typeof raw.text === "string" ? raw.text : "";
  const fileName = typeof raw.fileName === "string" ? raw.fileName.trim() : "";
  if (!fileName.toLowerCase().endsWith(".csv")) {
    return { ok: false, message: "仅支持导入 .csv 文件。" };
  }
  try {
    validateCsvFileMeta({
      name: fileName,
      type: "text/csv",
      size: new TextEncoder().encode(text).length,
    });
  } catch (error) {
    if (error instanceof CsvImportError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "CSV 文件校验失败，请检查文件后重试。" };
  }
  return { ok: true, text, fileName, mapping: sanitizeMapping(raw.mapping) };
}

function revalidateTrafficPaths(): void {
  revalidatePath("/settings/data");
  revalidatePath("/");
  revalidatePath("/reports");
}

export async function previewCsvAction(input: unknown): Promise<CsvPreviewActionResult> {
  const parsed = readCsvInput(input);
  if (!parsed.ok) {
    return parsed;
  }
  try {
    const analysis = await previewCsvImport({
      text: parsed.text,
      rawMapping: parsed.mapping,
      fileName: parsed.fileName,
    });
    return { ok: true, analysis };
  } catch (error) {
    if (error instanceof CsvImportError || error instanceof TrafficValidationError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "CSV 预览失败，请检查文件后重试。" };
  }
}

export async function importCsvAction(input: unknown): Promise<CsvImportActionResult> {
  const parsed = readCsvInput(input);
  if (!parsed.ok) {
    return parsed;
  }
  try {
    const result = await importCsvText({
      text: parsed.text,
      rawMapping: parsed.mapping,
      fileName: parsed.fileName,
    });
    revalidateTrafficPaths();
    return { ok: true, result };
  } catch (error) {
    if (error instanceof CsvImportError || error instanceof TrafficValidationError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "CSV 导入失败，请稍后重试。" };
  }
}

export async function loadDemoDataAction(): Promise<DemoDataState> {
  try {
    const result = await loadDemoTraffic();
    revalidateTrafficPaths();
    return {
      ok: true,
      message: `已加载演示数据：${result.platforms} 个平台 × ${result.days} 天，共 ${result.recordCount} 条确定性记录。`,
    };
  } catch {
    return { ok: false, message: "加载演示数据失败，请稍后重试。" };
  }
}

export async function deleteCsvBatchAction(
  _previousState: CsvDeleteState | undefined,
  formData: FormData,
): Promise<CsvDeleteState> {
  void _previousState;
  const batchId = fieldText(formData, "batchId");
  if (!batchId) {
    return { ok: false, message: "缺少导入批次标识，无法清除。" };
  }
  try {
    const result = await deleteCsvBatch(batchId);
    revalidateTrafficPaths();
    return {
      ok: true,
      message: `已清除该 CSV 导入批次及 ${result.deletedRecords} 条对应记录。`,
    };
  } catch (error) {
    if (error instanceof TrafficNotFoundError || error instanceof TrafficValidationError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "清除 CSV 导入批次失败，请稍后重试。" };
  }
}
