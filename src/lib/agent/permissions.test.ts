import { describe, expect, it } from "vitest";
import { z } from "zod";
import { decideToolPermission } from "./permissions";
import { ToolRegistry } from "./tools/registry";
import type { AgentPermissionMode, ToolRiskLevel } from "./types";

describe("权限矩阵", () => {
  const riskLevels: ToolRiskLevel[] = [
    "read",
    "draft",
    "write",
    "external",
    "external_read",
    "irreversible",
  ];

  it("Explore 放行 read 与 external_read，其余直接拒绝（不进入审批）", () => {
    for (const riskLevel of riskLevels) {
      const decision = decideToolPermission({ mode: "explore", riskLevel });
      if (riskLevel === "read" || riskLevel === "external_read") {
        expect(decision.action).toBe("allow");
      } else {
        expect(decision.action).toBe("deny");
        if (decision.action === "deny") {
          expect(decision.reason).toContain("Explore");
        }
      }
    }
  });

  it("Ask 放行 read/draft/external_read，其余进入审批", () => {
    for (const riskLevel of riskLevels) {
      const decision = decideToolPermission({ mode: "ask", riskLevel });
      if (riskLevel === "read" || riskLevel === "draft" || riskLevel === "external_read") {
        expect(decision.action).toBe("allow");
      } else {
        expect(decision.action).toBe("require_approval");
      }
    }
  });

  it("Auto 放行 read/draft/write/external_read，external/irreversible 进入审批", () => {
    for (const riskLevel of riskLevels) {
      const decision = decideToolPermission({ mode: "auto", riskLevel });
      if (riskLevel === "external" || riskLevel === "irreversible") {
        expect(decision.action).toBe("require_approval");
      } else {
        expect(decision.action).toBe("allow");
      }
    }
  });

  it("proposalOnly 提议工具：Explore 拒绝，Ask/Auto 直接允许；alwaysRequiresApproval 仍强制审批", () => {
    expect(
      decideToolPermission({ mode: "explore", riskLevel: "external", proposalOnly: true }).action,
    ).toBe("deny");
    expect(
      decideToolPermission({ mode: "ask", riskLevel: "external", proposalOnly: true }).action,
    ).toBe("allow");
    expect(
      decideToolPermission({ mode: "auto", riskLevel: "external", proposalOnly: true }).action,
    ).toBe("allow");
    expect(
      decideToolPermission({
        mode: "ask",
        riskLevel: "external",
        proposalOnly: true,
        alwaysRequiresApproval: true,
      }).action,
    ).toBe("require_approval");
  });

  it("alwaysRequiresApproval 在 Ask/Auto 下强制审批，Explore 仍拒绝非 read", () => {
    const modes: AgentPermissionMode[] = ["ask", "auto"];
    for (const mode of modes) {
      expect(
        decideToolPermission({
          mode,
          riskLevel: "write",
          alwaysRequiresApproval: true,
        }).action,
      ).toBe("require_approval");
    }
    expect(
      decideToolPermission({
        mode: "explore",
        riskLevel: "write",
        alwaysRequiresApproval: true,
      }).action,
    ).toBe("deny");
  });
});

describe("工具定义指纹", () => {
  it("同名同 schema 指纹稳定，风险级别或参数 schema 变化会改变指纹", () => {
    const makeRegistry = (
      riskLevel: ToolRiskLevel,
      schema: z.ZodType,
    ): ToolRegistry => {
      const registry = new ToolRegistry();
      registry.register({
        name: "write_note",
        description: "写笔记",
        riskLevel,
        schema,
        execute: () => ({ ok: true }),
      });
      return registry;
    };
    const schemaA = z.object({ note: z.string() });
    const schemaB = z.object({ note: z.string(), extra: z.boolean().optional() });
    const fingerprintA = makeRegistry("write", schemaA).getFingerprint("write_note");
    expect(fingerprintA).toMatch(/^[a-f0-9]{64}$/);
    expect(makeRegistry("write", schemaA).getFingerprint("write_note")).toBe(fingerprintA);
    expect(makeRegistry("draft", schemaA).getFingerprint("write_note")).not.toBe(fingerprintA);
    expect(makeRegistry("write", schemaB).getFingerprint("write_note")).not.toBe(fingerprintA);
    expect(makeRegistry("write", schemaA).getFingerprint("missing")).toBeUndefined();
  });

  it("executeRegistered 使用 Zod 校验并返回统一结果结构", async () => {
    const registry = new ToolRegistry();
    let calls = 0;
    registry.register({
      name: "write_note",
      description: "写笔记",
      riskLevel: "write",
      schema: z.object({ note: z.string().min(1) }),
      execute: ({ note }) => {
        calls += 1;
        return { saved: note };
      },
    });
    const success = await registry.executeRegistered(
      "write_note",
      { note: "hello" },
      { runId: "run-1", projectId: "project-1", toolCallId: "call-1" },
    );
    expect(success.isError).toBeUndefined();
    expect(JSON.parse(success.content[0].text)).toEqual({
      ok: true,
      data: { saved: "hello" },
    });
    const invalid = await registry.executeRegistered(
      "write_note",
      { note: "" },
      { runId: "run-1", projectId: "project-1", toolCallId: "call-2" },
    );
    expect(invalid.isError).toBe(true);
    expect(JSON.parse(invalid.content[0].text).error.code).toBe("validation_error");
    expect(calls).toBe(1);
  });
});
