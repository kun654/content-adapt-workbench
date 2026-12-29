import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { closeDatabase, getDb, type Database } from "@/lib/db";
import { contentProjects } from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";

export type AgentTestDatabase = {
  tempRoot: string;
  dbPath: string;
  db: Database;
  createTestProject: (title?: string) => Promise<string>;
  reset: () => void;
  cleanup: () => Promise<void>;
};

export async function setupAgentDatabase(prefix = "workbench-agent-"): Promise<AgentTestDatabase> {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempRoot, "workbench.db");
  const originalPath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = dbPath;
  const db = await getDb();
  return {
    tempRoot,
    dbPath,
    db,
    async createTestProject(title = "测试内容项目") {
      const project = await createProject({ title, body: "这是项目正文内容。" });
      return project.id;
    },
    reset() {
      db.delete(contentProjects).run();
    },
    async cleanup() {
      await closeDatabase();
      if (originalPath === undefined) {
        delete process.env.DATABASE_PATH;
      } else {
        process.env.DATABASE_PATH = originalPath;
      }
      await fs.rm(tempRoot, { recursive: true, force: true });
    },
  };
}
