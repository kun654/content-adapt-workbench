"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { createProject, deleteProject } from "@/lib/projects/service";
import {
  projectSchema,
  toProjectFieldErrors,
  type ProjectFieldErrors,
} from "@/lib/projects/validation";

export type ProjectFormState = {
  errors?: ProjectFieldErrors;
  message?: string;
};

function fieldText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function createProjectAction(
  _previousState: ProjectFormState | undefined,
  formData: FormData,
): Promise<ProjectFormState | undefined> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const parsed = projectSchema.safeParse({
    title: fieldText(formData, "title"),
    body: fieldText(formData, "body"),
  });
  if (!parsed.success) {
    return { errors: toProjectFieldErrors(parsed.error) };
  }

  const project = await createProject(user.id, parsed.data);
  revalidatePath("/workspace");
  redirect(`/projects/${project.id}`);
}

const projectIdSchema = z.string().uuid();

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const parsed = projectIdSchema.safeParse(fieldText(formData, "projectId"));
  if (parsed.success) {
    await deleteProject(user.id, parsed.data);
  }

  revalidatePath("/workspace");
  redirect("/workspace");
}
