import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentProjects } from "@/lib/db/schema";
import { getProject, type ContentProject } from "@/lib/projects/service";
import { toPublishFieldErrors, updateProjectStatusSchema } from "./validation";
import { PublishNotFoundError, PublishValidationError } from "./types";

export async function updateProjectStatus(input: unknown): Promise<ContentProject> {
  const parsed = updateProjectStatusSchema.safeParse(input);
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const existing = await getProject(parsed.data.projectId);
  if (!existing) {
    throw new PublishNotFoundError("项目不存在");
  }
  const db = await getDb();
  const [row] = await db
    .update(contentProjects)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(contentProjects.id, parsed.data.projectId))
    .returning({
      id: contentProjects.id,
      title: contentProjects.title,
      body: contentProjects.body,
      status: contentProjects.status,
      createdAt: contentProjects.createdAt,
      updatedAt: contentProjects.updatedAt,
    });
  return row;
}
