import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { GET, PUT } from "./route";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-settings-api-");
});

afterAll(async () => {
  await testDb.cleanup();
});

function sameOriginPut(body: unknown): Request {
  return new Request("http://127.0.0.1:3000/api/settings", {
    method: "PUT",
    headers: {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      "sec-fetch-site": "same-origin",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("/api/settings", () => {
  it("GET 返回安全设置与同步默认值，不包含 API Key", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      assistant: { showPoints: true, attachProject: true, confirmPublish: true },
      sync: {
        mode: "daily",
        times: ["09:00", "18:00"],
        intervalHours: 4,
        scope: { content: true, followers: true, comments: false },
      },
      autoBackup: true,
    });
    expect(JSON.stringify(body)).not.toContain("apiKey\":");
  });

  it("PUT 校验同源、更新同步/偏好/模型并持久化，响应不泄露 Key", async () => {
    const crossSite = await PUT(
      new Request("http://127.0.0.1:3000/api/settings", {
        method: "PUT",
        headers: { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify({ autoBackup: false }),
      }),
    );
    expect(crossSite.status).toBe(403);

    const response = await PUT(
      sameOriginPut({
        sync: { mode: "interval", times: ["07:30", "20:00"], intervalHours: 6 },
        assistant: { showPoints: false, confirmPublish: false },
        exportScope: { prefs: true },
        autoBackup: false,
        model: {
          provider: "openai",
          modelName: "gpt-4.1-mini",
          baseUrl: "https://api.example.com/v1",
          apiKey: "sk-route-secret-123",
        },
      }),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("sk-route-secret-123");
    const body = JSON.parse(text) as {
      assistant: { showPoints: boolean; confirmPublish: boolean };
      sync: { mode: string; times: string[]; intervalHours: number };
      autoBackup: boolean;
      model: { provider: string; apiKeyConfigured: boolean };
    };
    expect(body.sync).toMatchObject({ mode: "interval", times: ["07:30", "20:00"], intervalHours: 6 });
    expect(body.assistant).toMatchObject({ showPoints: false, confirmPublish: true });
    expect(body.autoBackup).toBe(false);
    expect(body.model).toMatchObject({ provider: "openai", apiKeyConfigured: true });

    const reloaded = (await (await GET()).json()) as typeof body;
    expect(reloaded.sync.mode).toBe("interval");
    expect(reloaded.model.apiKeyConfigured).toBe(true);
  });

  it("PUT 非法参数返回 400 中文错误", async () => {
    const badSync = await PUT(sameOriginPut({ sync: { times: [] } }));
    expect(badSync.status).toBe(400);
    expect((await badSync.json()) as { error: string }).toMatchObject({
      error: expect.stringContaining("同步时间"),
    });
    const badModel = await PUT(sameOriginPut({ model: { provider: "unknown" } }));
    expect(badModel.status).toBe(400);
    const badJson = await PUT(
      new Request("http://127.0.0.1:3000/api/settings", {
        method: "PUT",
        headers: {
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          "content-type": "application/json",
        },
        body: "not-json",
      }),
    );
    expect(badJson.status).toBe(400);
  });
});
