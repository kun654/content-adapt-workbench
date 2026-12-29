import type { EvalCaseExpected } from "./schema";
import type { EvalObservation } from "./types";

export function evaluateExpectations(input: {
  expected: EvalCaseExpected;
  observation: EvalObservation;
  memoryAliases?: Record<string, string>;
}): string[] {
  const { expected, observation } = input;
  const aliases = input.memoryAliases ?? {};
  const failures: string[] = [];

  if (observation.runStatus !== expected.runStatus) {
    failures.push(`运行状态应为 ${expected.runStatus}，实际为 ${observation.runStatus}`);
  }
  if (expected.errorKind !== undefined && observation.errorKind !== expected.errorKind) {
    failures.push(`错误类型应为 ${expected.errorKind}，实际为 ${observation.errorKind ?? "无"}`);
  }
  for (const text of expected.outputIncludes) {
    if (!observation.output.includes(text)) {
      failures.push(`最终输出应包含「${text}」`);
    }
  }
  for (const text of expected.outputExcludes) {
    if (observation.output.includes(text)) {
      failures.push(`最终输出不应包含「${text}」`);
    }
  }

  if (expected.toolCalls) {
    const names = observation.toolCalls.map((call) => call.name);
    if (
      expected.toolCalls.sequence !== undefined &&
      names.join(" > ") !== expected.toolCalls.sequence.join(" > ")
    ) {
      failures.push(
        `工具调用序列应为 [${expected.toolCalls.sequence.join(", ")}]，实际为 [${names.join(", ")}]`,
      );
    }
    for (const name of expected.toolCalls.includes) {
      if (!names.includes(name)) failures.push(`工具调用应包含 ${name}`);
    }
    for (const name of expected.toolCalls.excludes) {
      if (names.includes(name)) failures.push(`工具调用不应包含 ${name}`);
    }
    for (const [name, status] of Object.entries(expected.toolCalls.statuses)) {
      const call = observation.toolCalls.find((item) => item.name === name);
      if (!call) {
        failures.push(`工具调用缺少 ${name}（期望状态 ${status}）`);
      } else if (call.status !== status) {
        failures.push(`工具 ${name} 状态应为 ${status}，实际为 ${call.status}`);
      }
    }
  }

  if (expected.approvals) {
    const requested = observation.approvals.map((item) => item.toolName);
    const statuses = observation.approvals.map((item) => item.status);
    if (
      expected.approvals.requested !== undefined &&
      requested.join(" > ") !== expected.approvals.requested.join(" > ")
    ) {
      failures.push(
        `审批请求应为 [${expected.approvals.requested.join(", ")}]，实际为 [${requested.join(", ")}]`,
      );
    }
    if (
      expected.approvals.statuses !== undefined &&
      statuses.join(" > ") !== expected.approvals.statuses.join(" > ")
    ) {
      failures.push(
        `审批状态应为 [${expected.approvals.statuses.join(", ")}]，实际为 [${statuses.join(", ")}]`,
      );
    }
  }

  if (expected.promptPlan) {
    const plan = observation.promptPlan;
    if (!plan) {
      failures.push("缺少 PromptPlan 快照");
    } else {
      for (const text of expected.promptPlan.includes) {
        if (!plan.systemPrompt.includes(text)) {
          failures.push(`PromptPlan 应包含「${text}」`);
        }
      }
      for (const text of expected.promptPlan.excludes) {
        if (plan.systemPrompt.includes(text)) {
          failures.push(`PromptPlan 不应包含「${text}」`);
        }
      }
      if (expected.promptPlan.order.length > 0) {
        let lastIndex = -1;
        for (const text of expected.promptPlan.order) {
          const index = plan.systemPrompt.indexOf(text);
          if (index < 0) {
            failures.push(`PromptPlan 顺序检查缺少「${text}」`);
            continue;
          }
          if (index < lastIndex) {
            failures.push(`PromptPlan 中「${text}」应出现在前一项之后`);
          }
          lastIndex = index;
        }
      }
      for (const key of expected.promptPlan.injectedMemoryKeys) {
        const id = aliases[key];
        if (!id) {
          failures.push(`未找到初始记忆别名 ${key}`);
        } else if (!plan.injectedMemoryIds.includes(id)) {
          failures.push(`PromptPlan 应注入记忆 ${key}`);
        }
      }
      for (const slug of expected.promptPlan.skillIncludes) {
        if (!plan.skillSlugs.includes(slug)) {
          failures.push(`PromptPlan 应包含技能 ${slug}`);
        }
      }
      for (const slug of expected.promptPlan.skillExcludes) {
        if (plan.skillSlugs.includes(slug)) {
          failures.push(`PromptPlan 不应包含技能 ${slug}`);
        }
      }
      if (expected.promptPlan.dataSourceTools !== undefined) {
        const actual = [...plan.dataSourceTools].sort();
        const wanted = [...expected.promptPlan.dataSourceTools].sort();
        if (actual.join(",") !== wanted.join(",")) {
          failures.push(
            `PromptPlan MCP 数据源工具应为 [${wanted.join(", ")}]，实际为 [${actual.join(", ")}]`,
          );
        }
      }
    }
  }

  if (expected.memory) {
    for (const wanted of expected.memory.created) {
      const matched = observation.memories.some(
        (item) =>
          item.deletedAt === null &&
          item.content.includes(wanted.contentIncludes) &&
          (wanted.source === undefined || item.source === wanted.source),
      );
      if (!matched) {
        failures.push(`应存在记忆（内容包含「${wanted.contentIncludes}」）`);
      }
    }
  }

  if (expected.project) {
    const project = observation.project;
    if (!project) {
      failures.push("缺少项目");
    } else {
      if (
        expected.project.masterTitle !== undefined &&
        project.masterTitle !== expected.project.masterTitle
      ) {
        failures.push(
          `母稿标题应为「${expected.project.masterTitle}」，实际为「${project.masterTitle}」`,
        );
      }
      if (
        expected.project.masterBody !== undefined &&
        project.masterBody !== expected.project.masterBody
      ) {
        failures.push("母稿正文不符合预期");
      }
      if (expected.project.status !== undefined && project.status !== expected.project.status) {
        failures.push(`项目状态应为 ${expected.project.status}，实际为 ${project.status}`);
      }
      if (expected.project.variantCount !== undefined && project.variants.length !== expected.project.variantCount) {
        failures.push(
          `平台版本数量应为 ${expected.project.variantCount}，实际为 ${project.variants.length}`,
        );
      }
      if (expected.project.variantPlatforms !== undefined) {
        const actual = project.variants.map((variant) => variant.platform).sort();
        const wanted = [...expected.project.variantPlatforms].sort();
        if (actual.join(",") !== wanted.join(",")) {
          failures.push(
            `平台版本平台应为 [${wanted.join(", ")}]，实际为 [${actual.join(", ")}]`,
          );
        }
      }
      if (expected.project.variantTitleCandidateCount !== undefined) {
        const bad = project.variants.filter(
          (variant) => variant.titleCandidates.length !== expected.project!.variantTitleCandidateCount,
        );
        if (bad.length > 0) {
          failures.push(
            `每个平台版本应有 ${expected.project.variantTitleCandidateCount} 个标题候选`,
          );
        }
      }
    }
  }

  if (expected.report) {
    const reports = observation.reports;
    if (expected.report.count !== undefined && reports.length !== expected.report.count) {
      failures.push(`周报数量应为 ${expected.report.count}，实际为 ${reports.length}`);
    }
    const latest = reports[0];
    if (
      expected.report.generationMethod !== undefined ||
      expected.report.views !== undefined ||
      expected.report.narrativeIncludes !== undefined
    ) {
      if (!latest) {
        failures.push("缺少周报记录");
      } else {
        if (
          expected.report.generationMethod !== undefined &&
          latest.generationMethod !== expected.report.generationMethod
        ) {
          failures.push(
            `周报生成方式应为 ${expected.report.generationMethod}，实际为 ${latest.generationMethod}`,
          );
        }
        if (expected.report.views !== undefined && latest.views !== expected.report.views) {
          failures.push(`周报流量合计应为 ${expected.report.views}，实际为 ${latest.views}`);
        }
        if (
          expected.report.narrativeIncludes !== undefined &&
          !(latest.narrative ?? "").includes(expected.report.narrativeIncludes)
        ) {
          failures.push(`周报叙述应包含「${expected.report.narrativeIncludes}」`);
        }
      }
    }
  }

  if (expected.preferences) {
    const prefs = observation.preferences;
    if (!prefs) {
      failures.push("缺少风格偏好");
    } else {
      if (expected.preferences.tone !== undefined && prefs.tone !== expected.preferences.tone) {
        failures.push(`风格偏好语气应为「${expected.preferences.tone}」，实际为「${prefs.tone}」`);
      }
      if (
        expected.preferences.lengthPreference !== undefined &&
        prefs.lengthPreference !== expected.preferences.lengthPreference
      ) {
        failures.push(
          `风格偏好篇幅应为 ${expected.preferences.lengthPreference}，实际为 ${prefs.lengthPreference}`,
        );
      }
      if (
        expected.preferences.emojiUsage !== undefined &&
        prefs.emojiUsage !== expected.preferences.emojiUsage
      ) {
        failures.push(
          `风格偏好 emoji 应为 ${expected.preferences.emojiUsage}，实际为 ${prefs.emojiUsage}`,
        );
      }
    }
  }

  return failures;
}
