import { deleteProjectAssets } from "@/lib/assets/service";
import { logger } from "@/lib/observability/logger";
import { deleteProject } from "@/lib/projects/service";

export type DeleteProjectDataResult = {
  fileCleanupError: string | null;
};

export async function deleteProjectData(
  projectId: string,
): Promise<DeleteProjectDataResult> {
  await deleteProject(projectId);
  try {
    await deleteProjectAssets(projectId);
    return { fileCleanupError: null };
  } catch {
    logger.warn("project_uploads_cleanup_failed", {
      reason: "project_upload_cleanup_failed",
    });
    return {
      fileCleanupError: "项目已删除，但素材文件清理失败，请手动检查 data/uploads 目录。",
    };
  }
}
