import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { GET as getRunRoute } from "@/app/api/runs/[id]/route";
import { POST as approveRoute } from "@/app/api/runs/[id]/approvals/[approvalId]/approve/route";
import { POST as rejectRoute } from "@/app/api/runs/[id]/approvals/[approvalId]/reject/route";
import { POST as cancelRoute } from "@/app/api/runs/[id]/cancel/route";
import { POST as createRunRoute } from "@/app/api/runs/route";
import { createFakeModelRuntime, fauxAssistantMessage, fauxToolCall } from "@/lib/ai";
import { approvals } from "@/lib/db/schema";
import { DEFAULT_AGENT_CONFIG } from "./config";
import { createAgentRun } from "./store";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import { ToolRegistry } from "./tools";
import { runWorkerOnce } from "./worker";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-agent-approval-api-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date(Date.now() - 60_000);

function writeRegistry() {
  const registry = new ToolRegistry();
  registry.register({
    name: "write_note",
    description: "写笔记",
    riskLevel: "write",
    schema: z.object({ note: z.string().min(1) }),
    execute: ({ note }) => ({ saved: note }),
  });
  return registry;
}

async function createPausedRun(modelCallId = "call-api-1") {
  const projectId = await testDb.createTestProject("接口测试项目");
  const { runId } = await createAgentRun(
    { projectId, input: "请写入笔记" },
    { db: testDb.db, now: () => T0 },
  );
  const outcome = await runWorkerOnce({
    db: testDb.db,
    runtime: createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "接口测试" }, { id: modelCallId }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("完成。"),
      ],
    }),
    registry: writeRegistry(),
    config: { ...DEFAULT_AGENT_CONFIG },
    owner: "worker-api",
    clock: () => T0,
  });
  expect(outcome.kind).toBe("waiting_approval");
  const rows = testDb.db
    .select()
    .from(approvals)
    .where(eq(approvals.runId, runId))
    .all();
  expect(rows).toHaveLength(1);
  return { projectId, runId, approvalId: rows[0].id, approval: rows[0] };
}

function runRequest(runId: string): Promise<Response> {
  return getRunRoute(new Request(`http://127.0.0.1/api/runs/${runId}`), {
    params: Promise.resolve({ id: runId }),
  });
}

function approveRequest(runId: string, approvalId: string): Promise<Response> {
  return approveRoute(new Request("http://127.0.0.1/approve", { method: "POST" }), {
    params: Promise.resolve({ id: runId, approvalId }),
  });
}

function rejectRequest(
  runId: string,
  approvalId: string,
  body?: unknown,
  rawBody?: string,
): Promise<Response> {
  const payload = rawBody !== undefined ? rawBody : body === undefined ? "" : JSON.stringify(body);
  return rejectRoute(
    new Request("http://127.0.0.1/reject", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    }),
    { params: Promise.resolve({ id: runId, approvalId }) },
  );
}

function cancelRequest(runId: string): Promise<Response> {
  return cancelRoute(new Request("http://127.0.0.1/cancel", { method: "POST" }), {
    params: Promise.resolve({ id: runId }),
  });
}

describe("运行状态与审批查询接口 GET /api/runs/[id]", () => {
  it("运行不存在返回 404；存在时返回运行状态、权限模式与审批列表", async () => {
    const missing = await runRequest("missing-run");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "运行不存在" });

    const { projectId, runId } = await createPausedRun();
    const response = await runRequest(runId);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as {
      id: string;
      status: string;
      permissionMode: string;
      approvals: Array<{ status: string; toolName: string; arguments: unknown; message: unknown }>;
    };
    expect(body).toMatchObject({
      id: runId,
      projectId,
      status: "waiting_approval",
      permissionMode: "ask",
    });
    expect(body.approvals).toHaveLength(1);
    expect(body.approvals[0]).toMatchObject({
      status: "pending",
      toolName: "write_note",
      arguments: { note: "接口测试" },
      message: null,
    });

    // 未处理但已过 expires_at 的审批在查询中按 expired 展示。
    testDb.db
      .update(approvals)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(approvals.runId, runId))
      .run();
    const expiredBody = (await (await runRequest(runId)).json()) as {
      approvals: Array<{ status: string; message: string }>;
    };
    expect(expiredBody.approvals[0]).toMatchObject({
      status: "expired",
      message: "审批已过期。",
    });
  });

  it("POST /api/runs 支持 permissionMode 并记录在运行中", async () => {
    const projectId = await testDb.createTestProject("权限参数项目");
    const response = await createRunRoute(
      new Request("http://127.0.0.1/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, input: "只读分析", permissionMode: "explore" }),
      }),
    );
    expect(response.status).toBe(201);
    const { runId } = (await response.json()) as { runId: string };
    const body = (await (await runRequest(runId)).json()) as { permissionMode: string };
    expect(body.permissionMode).toBe("explore");
    const invalid = await createRunRoute(
      new Request("http://127.0.0.1/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, input: "x", permissionMode: "root" }),
      }),
    );
    expect(invalid.status).toBe(400);
  });
});

describe("批准/拒绝/取消接口的状态码与副作用", () => {
  it("批准：不存在/跨运行返回 404，重复批准与已处理返回 409", async () => {
    const { runId, approvalId } = await createPausedRun();
    const other = await createPausedRun("call-api-other");
    const missing = await approveRequest(runId, "missing-approval");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "审批不存在。" });
    const crossRun = await approveRequest(other.runId, approvalId);
    expect(crossRun.status).toBe(404);

    const approved = await approveRequest(runId, approvalId);
    expect(approved.status).toBe(200);
    const approvedBody = (await approved.json()) as {
      status: string;
      approvals: Array<{ status: string; decidedAt: string }>;
    };
    expect(approvedBody.status).toBe("running");
    expect(approvedBody.approvals[0].status).toBe("approved");
    expect(approvedBody.approvals[0].decidedAt).toBeTruthy();

    const duplicate = await approveRequest(runId, approvalId);
    expect(duplicate.status).toBe(409);
    const rejectAfter = await rejectRequest(runId, approvalId, { reason: "晚了" });
    expect(rejectAfter.status).toBe(409);
    expect(testDb.db.select().from(approvals).where(eq(approvals.runId, runId)).get()?.status).toBe(
      "approved",
    );
  });

  it("拒绝：非法请求体 400，成功记录原因并把工具调用置 rejected，重复操作冲突", async () => {
    const { runId, approvalId } = await createPausedRun();

    expect((await rejectRequest(runId, approvalId, undefined, "{not json")).status).toBe(400);
    expect((await rejectRequest(runId, approvalId, { reason: 123 })).status).toBe(400);
    expect((await rejectRequest(runId, approvalId, { reason: "x".repeat(501) })).status).toBe(400);
    expect((await rejectRequest(runId, approvalId, { reason: "未通过" })).status).toBe(200);
    const view = (await (await runRequest(runId)).json()) as {
      status: string;
      approvals: Array<{ status: string; reason: string; message: string }>;
    };
    expect(view.status).toBe("running");
    expect(view.approvals[0]).toMatchObject({
      status: "rejected",
      reason: "未通过",
      message: "用户拒绝：未通过",
    });
    const duplicate = await rejectRequest(runId, approvalId, { reason: "再次拒绝" });
    expect(duplicate.status).toBe(409);
    expect((await approveRequest(runId, approvalId)).status).toBe(409);
  });

  it("过期审批批准/拒绝均返回 409，并记录 expired 与失败运行", async () => {
    const { runId, approvalId } = await createPausedRun();
    testDb.db
      .update(approvals)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(approvals.id, approvalId))
      .run();
    const response = await approveRequest(runId, approvalId);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "审批已过期，无法批准。" });
    const view = (await (await runRequest(runId)).json()) as {
      status: string;
      errorKind: string;
      approvals: Array<{ status: string }>;
    };
    expect(view.status).toBe("failed");
    expect(view.errorKind).toBe("cancelled");
    expect(view.approvals[0].status).toBe("expired");
    expect((await rejectRequest(runId, approvalId, {})).status).toBe(409);
    // 对已过期（终态）再次批准仍是冲突且不重复写事件。
    expect((await approveRequest(runId, approvalId)).status).toBe(409);
  });

  it("取消运行：不存在 404，取消后审批 cancelled 且不能批准，重复取消 409", async () => {
    expect((await cancelRequest("missing-run")).status).toBe(404);
    const { runId, approvalId } = await createPausedRun();
    const cancelled = await cancelRequest(runId);
    expect(cancelled.status).toBe(200);
    const body = (await cancelled.json()) as {
      status: string;
      errorKind: string;
      approvals: Array<{ status: string }>;
    };
    expect(body.status).toBe("failed");
    expect(body.errorKind).toBe("cancelled");
    expect(body.approvals[0].status).toBe("cancelled");
    expect((await approveRequest(runId, approvalId)).status).toBe(409);
    expect((await cancelRequest(runId)).status).toBe(409);
  });
});

describe("审批视图包含完整状态", () => {
  it("pending / approved / rejected / expired / cancelled / uncertain 均可查询", async () => {
    const pending = await createPausedRun("call-s-pending");
    const approved = await createPausedRun("call-s-approved");
    await approveRequest(approved.runId, approved.approvalId);
    const rejected = await createPausedRun("call-s-rejected");
    await rejectRequest(rejected.runId, rejected.approvalId, { reason: "不行" });
    const expired = await createPausedRun("call-s-expired");
    const cancelled = await createPausedRun("call-s-cancelled");
    await cancelRequest(cancelled.runId);
    const uncertain = await createPausedRun("call-s-uncertain");

    const getApprovalStatus = async (runId: string) => {
      const body = (await (await runRequest(runId)).json()) as {
        approvals: Array<{ status: string; message: string | null }>;
      };
      return body.approvals[0];
    };
    expect((await getApprovalStatus(pending.runId)).status).toBe("pending");
    expect((await getApprovalStatus(approved.runId)).status).toBe("approved");
    expect(await getApprovalStatus(rejected.runId)).toMatchObject({
      status: "rejected",
      message: "用户拒绝：不行",
    });
    expect((await getApprovalStatus(cancelled.runId)).status).toBe("cancelled");
    // 过期状态通过查询视图展示（派发后过期由恢复/Worker 置 cancelled/uncertain）。
    testDb.db
      .update(approvals)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(approvals.runId, expired.runId))
      .run();
    expect((await getApprovalStatus(expired.runId)).status).toBe("expired");

    // 直接把一个已不存在运行的审批置为 uncertain 验证查询消息；通过恢复回收的真实路径已在 hitl 测试覆盖。
    testDb.db
      .update(approvals)
      .set({ status: "uncertain" })
      .where(eq(approvals.runId, uncertain.runId))
      .run();
    expect(await getApprovalStatus(uncertain.runId)).toMatchObject({
      status: "uncertain",
      message: "结果不确定，请人工核对。",
    });
  });
});
