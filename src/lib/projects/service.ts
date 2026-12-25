import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentProjects } from "@/lib/db/schema";
import type { ProjectInput } from "@/lib/projects/validation";

export type ContentProject = {
  id: string;
  title: string;
  body: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

const projectColumns = {
  id: contentProjects.id,
  title: contentProjects.title,
  body: contentProjects.body,
  status: contentProjects.status,
  createdAt: contentProjects.createdAt,
  updatedAt: contentProjects.updatedAt,
};

export async function listProjects(userId: string): Promise<ContentProject[]> {
  const db = await getDb();
  return db
    .select(projectColumns)
    .from(contentProjects)
    .where(eq(contentProjects.userId, userId))
    .orderBy(desc(contentProjects.updatedAt));
}

export async function getProject(userId: string, projectId: string): Promise<ContentProject | null> {
  const db = await getDb();
  const [project] = await db
    .select(projectColumns)
    .from(contentProjects)
    .where(and(eq(contentProjects.id, projectId), eq(contentProjects.userId, userId)))
    .limit(1);
  return project ?? null;
}

export async function createProject(userId: string, input: ProjectInput): Promise<ContentProject> {
  const db = await getDb();
  const [project] = await db
    .insert(contentProjects)
    .values({
      id: randomUUID(),
      userId,
      title: input.title,
      body: input.body,
    })
    .returning(projectColumns);
  return project;
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {
  const db = await getDb();
  await db
    .delete(contentProjects)
    .where(and(eq(contentProjects.id, projectId), eq(contentProjects.userId, userId)));
}
