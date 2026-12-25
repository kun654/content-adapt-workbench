import fs from "node:fs";
import path from "node:path";

export default function globalSetup() {
  const e2eDataDir = path.resolve(process.cwd(), ".tmp", "e2e-pgdata");
  fs.rmSync(e2eDataDir, { recursive: true, force: true });
}
