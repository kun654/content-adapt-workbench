import fs from "node:fs";
import path from "node:path";
import { E2E_DATA_DIR } from "./config";

export default function globalSetup() {
  fs.rmSync(path.resolve(process.cwd(), E2E_DATA_DIR), { recursive: true, force: true });
}
