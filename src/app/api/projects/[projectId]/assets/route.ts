import { uploadAsset, AssetNotFoundError } from "@/lib/assets/service";
import { AssetValidationError } from "@/lib/assets/validation";
import { projectIdSchema } from "@/lib/projects/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  if (!projectIdSchema.safeParse(projectId).success) {
    return Response.json({ error: "项目 ID 无效" }, { status: 400 });
  }
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "上传数据格式不正确" }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "请选择要上传的文件" }, { status: 400 });
  }
  const rawDuration = formData.get("durationSeconds");
  const durationSeconds =
    typeof rawDuration === "string" && rawDuration.trim() !== ""
      ? Number(rawDuration)
      : null;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const asset = await uploadAsset(projectId, {
      filename: file.name,
      mimeType: file.type,
      bytes,
      durationSeconds,
    });
    return Response.json({
      asset: {
        id: asset.id,
        filename: asset.filename,
        mimeType: asset.mimeType,
        size: asset.size,
        durationSeconds: asset.durationSeconds,
        sortOrder: asset.sortOrder,
      },
    });
  } catch (error) {
    if (error instanceof AssetValidationError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof AssetNotFoundError) {
      return Response.json({ error: "项目不存在" }, { status: 404 });
    }
    return Response.json({ error: "上传失败，请稍后重试" }, { status: 500 });
  }
}
