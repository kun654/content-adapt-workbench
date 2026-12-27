import { getAssetFile } from "@/lib/assets/service";
import { projectIdSchema } from "@/lib/projects/validation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ projectId: string; assetId: string }> },
) {
  const { projectId, assetId } = await params;
  if (
    !projectIdSchema.safeParse(projectId).success ||
    !projectIdSchema.safeParse(assetId).success
  ) {
    return Response.json({ error: "素材不存在" }, { status: 404 });
  }

  const file = await getAssetFile(projectId, assetId);
  if (!file) {
    return Response.json({ error: "素材不存在" }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const disposition = `${download ? "attachment" : "inline"}; filename="asset-${file.asset.id}"; filename*=UTF-8''${encodeURIComponent(file.asset.filename)}`;
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.asset.mimeType,
      "Content-Length": String(file.bytes.byteLength),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
    },
  });
}
