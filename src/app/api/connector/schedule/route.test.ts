import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPairingCode, exchangePairingCode } from "@/lib/connector/pairing";
import { getDb } from "@/lib/db";
import { updateSyncSettings } from "@/lib/settings/workbench-settings";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { GET } from "./route";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-connector-schedule-api-");
});

afterAll(async () => {
  await testDb.cleanup();
});

describe("/api/connector/schedule", () => {
  it("校验回环与连接器令牌，返回当前同步设置并随数据库更新", async () => {
    const blocked = await GET(
      new Request("http://example.com/api/connector/schedule", {
        headers: { host: "example.com" },
      }),
    );
    expect(blocked.status).toBe(403);

    const missingToken = await GET(
      new Request("http://127.0.0.1:3000/api/connector/schedule", {
        headers: { host: "127.0.0.1:3000" },
      }),
    );
    expect(missingToken.status).toBe(401);

    const pairing = await createPairingCode(new Date());
    const exchanged = await exchangePairingCode(pairing.code, new Date());
    const headers = {
      host: "127.0.0.1:3000",
      authorization: `Bearer ${exchanged.token}`,
    };

    const initial = await GET(
      new Request("http://127.0.0.1:3000/api/connector/schedule", { headers }),
    );
    expect(initial.status).toBe(200);
    expect(initial.headers.get("cache-control")).toBe("no-store");
    expect(await initial.json()).toEqual({
      mode: "daily",
      times: ["09:00", "18:00"],
      intervalHours: 4,
    });

    updateSyncSettings(await getDb(), {
      mode: "interval",
      times: ["07:30"],
      intervalHours: 6,
      scope: { content: true, followers: false, comments: true },
    });
    const updated = await GET(
      new Request("http://127.0.0.1:3000/api/connector/schedule", { headers }),
    );
    expect(await updated.json()).toEqual({
      mode: "interval",
      times: ["07:30"],
      intervalHours: 6,
    });
  });
});
