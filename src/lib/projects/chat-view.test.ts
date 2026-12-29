import { describe, expect, it } from "vitest";
import {
  applyChatEvent,
  errorKindLabel,
  isRunActiveStatus,
  permissionModeLabel,
  previewText,
  runStatusHint,
  runStatusLabel,
  toolArgumentsSummary,
  type ChatRunView,
} from "./chat-view";

function baseRun(): ChatRunView {
  return {
    id: "run-1",
    input: "请写一篇母稿",
    status: "queued",
    permissionMode: "ask",
    errorKind: null,
    errorMessage: null,
    createdAt: "2026-12-28T00:00:00.000Z",
    updatedAt: "2026-12-28T00:00:00.000Z",
    finishedAt: null,
    messages: [],
    toolSteps: [],
    approvals: [],
    lastEventSeq: 0,
  };
}

function event(seq: number, type: string, payload: Record<string, unknown> = {}) {
  return { seq, type, payload, createdAt: `2026-12-28T00:00:0${seq}.000Z` };
}

describe("对话事件 reducer 与展示辅助", () => {
  it("聚合流式增量、工具步骤与审批状态，并按 seq 去重", () => {
    const events = [
      event(1, "run.queued", { permission_mode: "ask" }),
      event(2, "message.user", { content: "请写一篇母稿" }),
      event(3, "run.started"),
      event(4, "assistant.delta", { delta: "好的，" }),
      event(5, "assistant.delta", { delta: "我来整理。" }),
      event(6, "assistant.message", { text: "好的，我来整理。" }),
      event(7, "tool.started", {
        tool_call_id: "call-1",
        tool_name: "save_master_draft",
        arguments: { title: "早起", body: "第一行\n第二行" },
      }),
      event(8, "approval.requested", {
        approval_id: "approval-1",
        tool_call_id: "db-call-1",
        model_tool_call_id: "call-1",
        tool_name: "save_master_draft",
        risk_level: "write",
        arguments: { title: "早起", body: "第一行\n第二行" },
        expires_at: "2026-12-29T00:00:00.000Z",
      }),
    ];
    let run = baseRun();
    for (const item of events) {
      run = applyChatEvent(run, item);
    }
    expect(run.lastEventSeq).toBe(8);
    expect(run.status).toBe("waiting_approval");
    expect(run.messages).toHaveLength(2);
    expect(run.messages[0]).toMatchObject({ role: "user", content: "请写一篇母稿" });
    expect(run.messages[1]).toMatchObject({
      role: "assistant",
      content: "好的，我来整理。",
      streaming: false,
    });
    expect(run.toolSteps[0]).toMatchObject({
      id: "call-1",
      name: "save_master_draft",
      status: "waiting_approval",
      resultSummary: "等待人工审批",
    });
    expect(run.toolSteps[0]?.summary).toContain("标题：早起");
    expect(run.approvals[0]).toMatchObject({
      id: "approval-1",
      status: "pending",
      toolName: "save_master_draft",
      arguments: { title: "早起", body: "第一行\n第二行" },
    });

    const duplicated = applyChatEvent(run, events[4]!);
    expect(duplicated).toBe(run);

    const afterApproval = [
      event(9, "approval.approved", {
        approval_id: "approval-1",
        model_tool_call_id: "call-1",
        tool_name: "save_master_draft",
      }),
      event(10, "approval.dispatched", {
        approval_id: "approval-1",
        model_tool_call_id: "call-1",
        tool_name: "save_master_draft",
      }),
      event(11, "approval.completed", {
        approval_id: "approval-1",
        model_tool_call_id: "call-1",
        tool_name: "save_master_draft",
        is_error: false,
      }),
      event(12, "tool.completed", {
        tool_call_id: "call-1",
        tool_name: "save_master_draft",
        is_error: false,
      }),
      event(13, "assistant.delta", { delta: "已保存。" }),
      event(14, "run.completed", { steps: 2 }),
    ];
    for (const item of afterApproval) {
      run = applyChatEvent(run, item);
    }
    expect(run.status).toBe("done");
    expect(run.approvals[0]).toMatchObject({ status: "completed" });
    expect(run.toolSteps[0]).toMatchObject({
      status: "completed",
      resultSummary: "已更新母稿「早起」",
    });
    expect(run.messages.at(-1)).toMatchObject({
      role: "assistant",
      content: "已保存。",
      streaming: false,
    });
  });

  it("拒绝与 Explore 拒绝都保留原因，审批与工具步骤状态一致", () => {
    let rejected = baseRun();
    for (const item of [
      event(1, "message.user", { content: "改稿" }),
      event(2, "tool.started", {
        tool_call_id: "call-r",
        tool_name: "save_master_draft",
        arguments: { title: "标题", body: "正文" },
      }),
      event(3, "approval.requested", {
        approval_id: "approval-r",
        tool_call_id: "db-r",
        model_tool_call_id: "call-r",
        tool_name: "save_master_draft",
        risk_level: "write",
        arguments: { title: "标题", body: "正文" },
        expires_at: "2026-12-29T00:00:00.000Z",
      }),
      event(4, "approval.rejected", {
        approval_id: "approval-r",
        model_tool_call_id: "call-r",
        tool_name: "save_master_draft",
        reason: "先不改",
      }),
      event(5, "tool.completed", {
        tool_call_id: "call-r",
        tool_name: "save_master_draft",
        is_error: true,
        rejected: true,
        approval_id: "approval-r",
        error_message: "用户拒绝，原因/备注：先不改",
      }),
    ]) {
      rejected = applyChatEvent(rejected, item);
    }
    expect(rejected.approvals[0]).toMatchObject({
      status: "rejected",
      reason: "先不改",
      message: "用户拒绝：先不改",
    });
    expect(rejected.toolSteps[0]).toMatchObject({
      status: "rejected",
      resultSummary: "用户拒绝，原因/备注：先不改",
    });

    for (const item of [
      event(6, "assistant.message", { text: "已取消保存，母稿保持不变。" }),
      event(7, "run.completed"),
    ]) {
      rejected = applyChatEvent(rejected, item);
    }
    expect(rejected.status).toBe("done");
    expect(rejected.messages.at(-1)?.content).toContain("已取消保存");

    let explore = baseRun();
    for (const item of [
      event(1, "message.user", { content: "只读分析" }),
      event(2, "tool.started", {
        tool_call_id: "call-e",
        tool_name: "save_master_draft",
        arguments: { title: "标题", body: "正文" },
      }),
      event(3, "tool.completed", {
        tool_call_id: "call-e",
        tool_name: "save_master_draft",
        is_error: true,
        error_message:
          "Explore 只读模式不允许执行 write 风险级别的工具，请切换到 Ask 或 Auto 模式。",
      }),
      event(4, "assistant.message", { text: "当前为 Explore 只读模式，母稿未修改。" }),
      event(5, "run.completed"),
    ]) {
      explore = applyChatEvent(explore, item);
    }
    expect(explore.approvals).toHaveLength(0);
    expect(explore.toolSteps[0]).toMatchObject({
      status: "failed",
      resultSummary: expect.stringContaining("Explore 只读模式"),
    });
    expect(explore.messages.at(-1)?.content).toContain("Explore");
    expect(explore.status).toBe("done");
  });

  it("状态、权限、错误标签与摘要文案可读", () => {
    expect(isRunActiveStatus("waiting_approval")).toBe(true);
    expect(isRunActiveStatus("done")).toBe(false);
    expect(permissionModeLabel("ask")).toBe("Ask");
    expect(permissionModeLabel("explore")).toBe("Explore");
    expect(permissionModeLabel("auto")).toBe("Auto");
    expect(
      runStatusLabel({
        status: "failed",
        errorKind: "cancelled",
        errorMessage: "用户已取消运行。",
      }),
    ).toBe("已停止");
    expect(
      runStatusLabel({
        status: "failed",
        errorKind: "cancelled",
        errorMessage: "审批已过期，运行已结束。",
      }),
    ).toBe("审批已过期");
    expect(
      runStatusLabel({ status: "failed", errorKind: "timeout", errorMessage: "超时" }),
    ).toBe("运行失败");
    expect(
      runStatusHint({ status: "failed", errorKind: "cancelled", errorMessage: "用户已取消运行。" }),
    ).toBe("用户已取消运行。");
    expect(errorKindLabel("timeout")).toBe("运行超时");
    expect(errorKindLabel(null)).toBe("运行错误");
    expect(previewText("1234567890", 5)).toBe("12345…");
    expect(toolArgumentsSummary("save_master_draft", { title: "标题", body: "正文" })).toContain(
      "标题：标题",
    );
  });

  it("run.failed 记录错误并停止流式状态", () => {
    let run = baseRun();
    run = applyChatEvent(run, event(1, "assistant.delta", { delta: "部分输出" }));
    run = applyChatEvent(run, event(2, "run.failed", { error_kind: "timeout", message: "超时" }));
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("timeout");
    expect(run.errorMessage).toBe("超时");
    expect(run.messages[0]?.streaming).toBe(false);
  });
});
