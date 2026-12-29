import { z } from "zod";
import { getDashboardTraffic, parseTrafficRangeDays } from "@/lib/traffic/service";
import { generateWeeklyReportWithAi } from "@/lib/workbench-ai";
import type { ToolDefinition } from "./registry";
import { mapToolError } from "./helpers";

const getTrafficSummarySchema = z
  .object({
    days: z
      .union([z.literal(7), z.literal(30)], { error: "统计范围仅支持 7 或 30 天" })
      .optional(),
  })
  .strict();

const generateWeeklyReportSchema = z.object({}).strict();

export const getTrafficSummaryTool: ToolDefinition<typeof getTrafficSummarySchema> = {
  name: "get_traffic_summary",
  description:
    "只读查询最近 7 天或 30 天（默认 7 天）的 4 平台流量汇总，复用确定性汇总服务，返回平台/内容指标、来源、缺失平台与数据时间。",
  riskLevel: "read",
  schema: getTrafficSummarySchema,
  async execute(input) {
    try {
      return await getDashboardTraffic(parseTrafficRangeDays(input.days ?? 7));
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const generateWeeklyReportTool: ToolDefinition<typeof generateWeeklyReportSchema> = {
  name: "generate_weekly_report",
  description:
    "生成本周周报：复用确定性汇总（排期、回执、流量）后由模型生成本周叙述与下周建议，保存到周报并标记生成方式 agent。无流量数据时不编造数字；模型失败时保留确定性结果并返回明确错误，不写入半成品。会写入周报，需要审批。",
  riskLevel: "write",
  schema: generateWeeklyReportSchema,
  async execute() {
    try {
      const result = await generateWeeklyReportWithAi();
      if (result.status === "fallback") {
        return {
          status: "fallback",
          fallback: true,
          error: result.error,
          summary: result.summary,
          markdown: result.markdown,
          saved: false,
        };
      }
      return {
        status: "ok",
        fallback: false,
        saved: true,
        report: result.report,
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};
