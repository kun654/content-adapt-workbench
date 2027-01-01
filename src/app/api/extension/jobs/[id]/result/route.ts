import { readJsonBody, requireExtensionDevice } from "@/lib/extension/http";
import { finishPublishJob } from "@/lib/extension/jobs";
import {
  ExtensionConflictError,
  ExtensionNotFoundError,
  ExtensionValidationError,
} from "@/lib/extension/types";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireExtensionDevice(request);
  if (auth instanceof Response) {
    return auth;
  }
  const { id } = await params;
  const body = await readJsonBody(request);
  if (!body) {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  try {
    const job = await finishPublishJob(auth.deviceId, id, {
      status: body.status,
      errorKind: body.errorKind,
      errorMessage: body.errorMessage,
      resultUrl: body.resultUrl,
      externalId: body.externalId,
    });
    return Response.json(
      { ok: true, status: job.status },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ExtensionValidationError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof ExtensionNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ExtensionConflictError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
