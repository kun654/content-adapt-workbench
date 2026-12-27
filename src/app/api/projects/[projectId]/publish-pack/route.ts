import {
  createPublishPackSnapshot,
  formatPublishPackJson,
  formatPublishPackMarkdown,
} from "@/lib/content/publish-pack";
import { ContentNotFoundError } from "@/lib/content/service";
import { projectIdSchema } from "@/lib/projects/validation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  if (!projectIdSchema.safeParse(projectId).success) {
    return Response.json({ error: "项目不存在" }, { status: 404 });
  }

  const format = new URL(request.url).searchParams.get("format") ?? "json";
  if (format !== "markdown" && format !== "json") {
    return Response.json({ error: "不支持的导出格式" }, { status: 400 });
  }

  try {
    const snapshot = await createPublishPackSnapshot(projectId);
    const isMarkdown = format === "markdown";
    const body = isMarkdown ? formatPublishPackMarkdown(snapshot.pack) : formatPublishPackJson(snapshot.pack);
    const extension = isMarkdown ? "md" : "json";
    return new Response(body, {
      headers: {
        "Content-Type": isMarkdown ? "text/markdown; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="publish-pack-${projectId}-v${snapshot.version}.${extension}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return Response.json({ error: "项目不存在" }, { status: 404 });
    }
    throw error;
  }
}
