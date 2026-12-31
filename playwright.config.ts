import { defineConfig, devices } from "@playwright/test";
import {
  E2E_BASE_URL,
  E2E_DB_PATH,
  E2E_FAKE_CONNECTOR_PORT,
  E2E_FAKE_CONNECTOR_URL,
  E2E_PORT,
  E2E_UPLOAD_DIR,
} from "./e2e/config";

const configuredChannel = process.env.PLAYWRIGHT_CHANNEL?.trim();
const browserChannel =
  configuredChannel || (process.platform === "win32" ? "msedge" : undefined);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "edge",
      use: {
        ...devices["Desktop Chrome"],
        ...(browserChannel ? { channel: browserChannel } : {}),
      },
    },
  ],
  webServer: [
    {
      command: `node e2e/reset-db.mjs && node node_modules/next/dist/bin/next dev -p ${E2E_PORT} -H 127.0.0.1`,
      url: `${E2E_BASE_URL}/workspace`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        DATABASE_PATH: E2E_DB_PATH,
        UPLOAD_DIR: E2E_UPLOAD_DIR,
        NEXT_TELEMETRY_DISABLED: "1",
        ...(process.env.NEXT_DIST_DIR ? { NEXT_DIST_DIR: process.env.NEXT_DIST_DIR } : {}),
        CONNECTOR_URL: E2E_FAKE_CONNECTOR_URL,
        MODEL_PROVIDER: "fake",
        FAKE_MODEL_SCRIPT: "e2e-workbench",
        RESEARCH_SEARCH_PROVIDER: "fake",
        RESEARCH_PUBLIC_FETCH_MODE: "fake",
      },
    },
    {
      command: "node e2e/fake-connector.mjs",
      url: `${E2E_FAKE_CONNECTOR_URL}/status`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        CONNECTOR_PORT: String(E2E_FAKE_CONNECTOR_PORT),
        WORKBENCH_URL: E2E_BASE_URL,
      },
    },
  ],
});
