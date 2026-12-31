import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "node",
    testTimeout: 15000,
    include: ["src/**/*.test.ts", "connector/**/*.test.ts"],
    exclude: ["node_modules", "e2e", ".next"],
  },
});
