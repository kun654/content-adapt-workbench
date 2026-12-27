"use server";

import { revalidatePath } from "next/cache";
import { generateWeeklyReport } from "@/lib/report/service";

export type ReportActionState = {
  ok?: boolean;
  message?: string;
  reportId?: string;
};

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
