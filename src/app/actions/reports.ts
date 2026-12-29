"use server";

import { revalidatePath } from "next/cache";
import { generateWeeklyReport } from "@/lib/report/service";
import { generateWeeklyReportWithAi } from "@/lib/workbench-ai";

export type ReportActionState = {
  ok?: boolean;
  message?: string;
  reportId?: string;
};

export async function generateEnhancedWeeklyReportAction(): Promise<ReportActionState> {
  try {
    const result = await generateWeeklyReportWithAi();
    if (result.status === "fallback") {
      return {
        ok: false,
        message: result.error,
      };
    }
    revalidatePath("/reports");
    revalidatePath("/");
    return {
      ok: true,
      message: `已生成 Agent 增强周报（${result.report.weekStart} 至 ${result.report.weekEnd}）。`,
      reportId: result.report.id,
    };
  } catch {
    return { ok: false, message: "生成增强周报失败，请稍后重试。" };
  }
}

export async function generateWeeklyReportAction(): Promise<ReportActionState> {
  try {
    const report = await generateWeeklyReport();
    revalidatePath("/reports");
    revalidatePath("/");
    return {
      ok: true,
      message: `已生成本周周报（${report.weekStart} 至 ${report.weekEnd}）。`,
      reportId: report.id,
    };
  } catch {
    return { ok: false, message: "生成周报失败，请稍后重试。" };
  }
}
