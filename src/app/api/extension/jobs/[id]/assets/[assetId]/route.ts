import { requireExtensionDevice } from "@/lib/extension/http";
import { getPublishJob } from "@/lib/extension/jobs";
import { getAssetFile } from "@/lib/assets/service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; assetId: string }> },
) {
  const auth = await requireExtensionDevice(request);
  if (auth instanceof Response) {
    return auth;
  }
  const { id, assetId } = await params;
  const job = await getPublishJob(id);
  if (!job || job.deviceId !== auth.deviceId || job.status !== "running") {
    return Response.json({ error: "发布任务不存在或已结束" }, { status: 404 });
  }
  const file = await getAssetFile(job.projectId, assetId);
  if (!file) {
    return Response.json({ error: "素材不存在" }, { status: 404 });
  }
  const disposition = `inline; filename="asset-${file.asset.id}"; filename*=UTF-8''${encodeURIComponent(file.asset.filename)}`;
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.asset.mimeType,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
    },
  });
}
