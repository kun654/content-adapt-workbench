import { loopbackGuard } from "@/lib/connector/http";
import { listProjectPublishJobs } from "@/lib/extension/jobs";
import { getExtensionStatus } from "@/lib/extension/devices";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = loopbackGuard(request);
  if (blocked) {
    return blocked;
  }
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  const [jobs, extension] = await Promise.all([
    listProjectPublishJobs(projectId),
    getExtensionStatus(),
  ]);
  return Response.json(
    {
      jobs,
      extension: {
        online: extension.online,
        activeDevices: extension.activeDevices,
        lastSeenAt: extension.lastSeenAt,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
