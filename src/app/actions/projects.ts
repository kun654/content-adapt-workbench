"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteProjectAssets } from "@/lib/assets/service";
import { fieldText } from "@/lib/shared/forms";
import { createProject, deleteProject } from "@/lib/projects/service";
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
  if (parsed.success) {
    await deleteProject(parsed.data);
    try {
      await deleteProjectAssets(parsed.data);
    } catch {
      // 项目记录已删除，忽略上传目录清理失败
    }
  }

  revalidatePath("/");
  revalidatePath("/workspace");
  redirect("/workspace");
}
