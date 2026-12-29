import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentRun } from "./store";
import { emitApprovalDecisionTrace } from "./approval-trace";
import { setupTestDatabase, type TestDatabase } from "@/test/database";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-approval-trace-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const T0 = new Date("2026-12-30T10:00:00.000Z");

describe("审批决定导出 span", () => {
  it("导出 approval.decision 并只包含白名单属性、哈希标识与决定耗时", async () => {
    const projectId = await testDb.createTestProject("审批导出项目");
    const created = await createAgentRun(
      { projectId, input: "写笔记" },
      { db: testDb.db, now: () => T0, env: {} },
    );
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    emitApprovalDecisionTrace(
      testDb.db,
      created.runId,
      {
        toolName: "write_note",
        riskLevel: "write",
        status: "approved",
        createdAt: T0,
        decidedAt: new Date(T0.getTime() + 4200),
      },
      {
        OBSERVABILITY_EXPORT: "otel",
        OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector.local:4318",
      },
    );
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://collector.local:4318/v1/traces");
    const body = String(init.body);
    expect(body).toContain('"name":"approval.decision"');
    expect(body).toContain("4200000000");
    expect(body).toContain("tool_name");
    expect(body).toContain("write_note");
    expect(body).toContain("approval_status");
    expect(body).toContain("approved");
    expect(body).not.toContain(created.runId);
    expect(body).not.toContain(projectId);
  });

  it("拒绝决定也导出 rejected 状态；配置关闭时零网络", async () => {
    const projectId = await testDb.createTestProject("审批拒绝导出项目");
    const created = await createAgentRun(
      { projectId, input: "写笔记" },
      { db: testDb.db, now: () => T0, env: {} },
    );
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    emitApprovalDecisionTrace(
      testDb.db,
      created.runId,
      {
        toolName: "write_note",
        riskLevel: "write",
        status: "rejected",
        createdAt: T0,
        decidedAt: new Date(T0.getTime() + 1000),
      },
      {
        OBSERVABILITY_EXPORT: "langfuse",
        LANGFUSE_PUBLIC_KEY: "pk",
        LANGFUSE_SECRET_KEY: "sk",
        LANGFUSE_BASE_URL: "https://langfuse.local",
      },
    );
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(body).toContain("approval.decision");
    expect(body).toContain('"level":"DEFAULT"');
    expect(body).toContain("rejected");

    fetchMock.mockClear();
    emitApprovalDecisionTrace(
      testDb.db,
      created.runId,
      {
        toolName: "write_note",
        riskLevel: "write",
        status: "approved",
        createdAt: T0,
        decidedAt: new Date(T0.getTime() + 1000),
      },
      {},
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
