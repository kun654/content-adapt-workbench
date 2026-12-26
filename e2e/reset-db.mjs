import fs from "node:fs";
import path from "node:path";

fs.rmSync(path.resolve(process.cwd(), ".tmp/e2e-db"), { recursive: true, force: true });
