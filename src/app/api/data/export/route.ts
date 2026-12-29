import { exportLocalData } from "@/lib/data/export";
import { isSameOriginRequest } from "@/lib/data/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function exportFileName(now: Date): string {
  const date = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
  const time = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return `workbench-data-${date}-${time}.json`;
}

export async function GET(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers, request.url)) {
    return Response.json(
      { error: "请求来源校验失败。" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    const now = new Date();
    const payload = await exportLocalData(now);
    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName(now)}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json(
      { error: "导出本地数据失败，请稍后重试。" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
