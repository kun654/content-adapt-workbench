"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteProjectData } from "@/lib/data/projects";
import { fieldText } from "@/lib/shared/forms";
import { createProject } from "@/lib/projects/service";
import {
  projectIdSchema,
  projectSchema,
  toProjectFieldErrors,
  type ProjectFieldErrors,
} from "@/lib/projects/validation";

export type ProjectFormState = {
  errors?: ProjectFieldErrors;
  message?: string;
};

export async function createProjectAction(
  _previousState: ProjectFormState | undefined,
  formData: FormData,
): Promise<ProjectFormState | undefined> {
  const parsed = projectSchema.safeParse({
    title: fieldText(formData, "title"),
    body: fieldText(formData, "body"),
  });
  if (!parsed.success) {
    return { errors: toProjectFieldErrors(parsed.error) };
  }

  let projectId: string;
  try {
    const project = await createProject(parsed.data);
    projectId = project.id;
  } catch {
    return { message: "保存失败，请稍后重试。" };
  }

  revalidatePath("/");
  revalidatePath("/workspace");
  redirect(`/projects/${projectId}`);
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const parsed = projectIdSchema.safeParse(fieldText(formData, "projectId"));
  let fileCleanupFailed = false;
  if (parsed.success) {
    try {
      const result = await deleteProjectData(parsed.data);
      fileCleanupFailed = Boolean(result.fileCleanupError);
    } catch {
      // 删除失败时不跳转，避免误报已删除
    }
  }

  revalidatePath("/");
  revalidatePath("/workspace");
  redirect(fileCleanupFailed ? "/workspace?cleanup=files_failed" : "/workspace");
}
