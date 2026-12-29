"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { clearAllData } from "@/lib/data/clear";
import { isSameOriginRequest } from "@/lib/data/request";
import { parseClearAllDataForm } from "@/lib/data/validation";

export type ClearAllDataActionState = {
  ok?: boolean;
  message?: string;
  fileCleanupError?: string | null;
};

export async function clearAllDataAction(
  _previousState: ClearAllDataActionState | undefined,
  formData: FormData,
): Promise<ClearAllDataActionState> {
  void _previousState;
  const requestHeaders = await headers();
  if (!isSameOriginRequest(requestHeaders)) {
    return { ok: false, message: "请求来源校验失败，无法清空数据。" };
  }
  const parsed = parseClearAllDataForm(formData);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }
  try {
    const result = await clearAllData();
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: result.fileCleanupError ?? "已清空全部本地数据。",
      fileCleanupError: result.fileCleanupError,
    };
  } catch {
    return { ok: false, message: "清空全部数据失败，请稍后重试。" };
  }
}
