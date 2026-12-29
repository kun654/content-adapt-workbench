import { randomUUID } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentProjects, memoryEntries } from "@/lib/db/schema";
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

export async function listProjects(): Promise<ContentProject[]> {
  const db = await getDb();
  return db
    .select(projectColumns)
    .from(contentProjects)
    .orderBy(desc(contentProjects.updatedAt));
}

export async function getProject(projectId: string): Promise<ContentProject | null> {
  const db = await getDb();
  const [project] = await db
    .select(projectColumns)
    .from(contentProjects)
    .where(eq(contentProjects.id, projectId))
    .limit(1);
  return project ?? null;
}

export async function createProject(input: ProjectInput): Promise<ContentProject> {
  const db = await getDb();
  const [project] = await db
    .insert(contentProjects)
    .values({
      id: randomUUID(),
      title: input.title,
      body: input.body,
    })
    .returning(projectColumns);
  return project;
}

export async function updateProjectMasterDraft(
  projectId: string,
  input: ProjectInput,
): Promise<ContentProject | null> {
  const db = await getDb();
  const [project] = await db
    .update(contentProjects)
    .set({
      title: input.title,
      body: input.body,
      updatedAt: new Date(),
    })
    .where(eq(contentProjects.id, projectId))
    .returning(projectColumns);
  return project ?? null;
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDb();
  db.transaction((tx) => {
    const memoryRows = tx
      .select({ id: memoryEntries.id })
      .from(memoryEntries)
      .where(eq(memoryEntries.projectId, projectId))
      .all();
    for (const row of memoryRows) {
      tx.run(sql`DELETE FROM memory_fts WHERE memory_id = ${row.id}`);
    }
    tx.delete(contentProjects).where(eq(contentProjects.id, projectId)).run();
  });
}
