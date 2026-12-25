"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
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
  const user = await requireUser();

  const parsed = projectSchema.safeParse({
    title: fieldText(formData, "title"),
    body: fieldText(formData, "body"),
  });
  if (!parsed.success) {
    return { errors: toProjectFieldErrors(parsed.error) };
  }

  let projectId: string;
  try {
    const project = await createProject(user.id, parsed.data);
    projectId = project.id;
  } catch {
    return { message: "保存失败，请稍后重试。" };
  }

  revalidatePath("/workspace");
  redirect(`/projects/${projectId}`);
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const user = await requireUser();

  const parsed = projectIdSchema.safeParse(fieldText(formData, "projectId"));
  if (parsed.success) {
    await deleteProject(user.id, parsed.data);
  }

  revalidatePath("/workspace");
  redirect("/workspace");
}
