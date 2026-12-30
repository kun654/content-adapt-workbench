import {
  fauxAssistantMessage,
  fauxText,
  fauxToolCall,
  type AssistantMessage,
  type FauxResponseFactory,
  type Message,
} from "@earendil-works/pi-ai";

export const E2E_WRITING_SCRIPT = "e2e-writing";

const DEFAULT_DRAFT = {
  title: "早起的三件事",
  body: "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
};

const REVISED_DRAFT = {
  title: "早起的三件事（修订版）",
  body: "第一，早睡早起。\n第二，少刷手机。\n第三，坚持运动。",
};

function blockText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (typeof block === "object" && block !== null && "text" in block) {
        const text = (block as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

function systemPromptText(messages: Message[]): string {
  return messages
    .filter((message) => message.role === "system")
    .map((message) => blockText(message.content))
    .join("\n");
}

function lastMessage(messages: Message[]): Message | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message && message.role !== "system") return message;
  }
  return undefined;
}

function parseProjectId(systemText: string): string {
  const match = systemText.match(/项目 ID：([^\s]+)/);
  return match?.[1] ?? "";
}

function parseUserDraft(text: string): { title: string; body: string } {
  const titleMatch = text.match(/标题[:：]\s*([^\n]+)/);
  const bodyMatch = text.match(/正文[:：]\s*([\s\S]+)/);
  const wantsRevision = /修订|再改|第二版|调整/.test(text);
  const fallback = wantsRevision ? REVISED_DRAFT : DEFAULT_DRAFT;
  return {
    title: titleMatch?.[1]?.trim() || fallback.title,
    body: bodyMatch?.[1]?.trim() || fallback.body,
  };
}

function isReadOnlyRequest(text: string): boolean {
  return /只读|不要修改|不修改|分析一下|总结一下/.test(text);
}

function responder(context: Parameters<FauxResponseFactory>[0]): AssistantMessage {
  const messages = context.messages;
  const last = lastMessage(messages);
  if (!last) {
    return fauxAssistantMessage("请告诉我需要怎样写或修改母稿。");
  }
  if (last.role === "user") {
    const text = blockText(last.content);
    if (isReadOnlyRequest(text)) {
      return fauxAssistantMessage("好的，本次只做只读分析，不会修改母稿。");
    }
    const projectId = parseProjectId(systemPromptText(messages));
    if (!projectId) {
      if (/请记住/.test(text)) {
        return fauxAssistantMessage(
          [
            fauxText("好的，我来记住。"),
            fauxToolCall(
              "save_memory",
              {
                scope: "global",
                kind: "fact",
                content: text,
                idempotency_key: `e2e-default:${text}`,
              },
              { id: "call-save-memory" },
            ),
          ],
          { stopReason: "toolUse" },
        );
      }
      return fauxAssistantMessage(`这是默认会话的回复：已收到「${text}」。`);
    }
    const draft = parseUserDraft(text);
    return fauxAssistantMessage(
      [
        fauxText("好的，我来整理母稿并提出保存："),
        fauxToolCall(
          "save_master_draft",
          { projectId, title: draft.title, body: draft.body },
          { id: "call-save-master-draft" },
        ),
      ],
      { stopReason: "toolUse" },
    );
  }
  if (last.role === "toolResult") {
    const resultText = blockText(last.content);
    if (!last.isError) {
      if (last.toolName === "save_memory") {
        return fauxAssistantMessage("已记住，后续对话会参考这条全局记忆。");
      }
      return fauxAssistantMessage("已保存为母稿，主内容区已更新。");
    }
    if (/Explore|只读模式|只允许只读/.test(resultText)) {
      return fauxAssistantMessage(
        "当前为 Explore 只读模式，不能保存母稿；母稿未修改。请切换到 Ask 或 Auto 模式后重试。",
      );
    }
    if (/user_rejected|用户拒绝/.test(resultText)) {
      if (last.toolName === "save_memory") {
        return fauxAssistantMessage("已取消保存，记忆保持不变。");
      }
      return fauxAssistantMessage("已取消保存，母稿保持不变。你可以继续告诉我需要调整的地方。");
    }
    return fauxAssistantMessage("保存母稿失败，母稿未修改。请稍后重试。");
  }
  return fauxAssistantMessage("请继续告诉我需要怎样修改母稿。");
}

export function createE2EWritingResponder(): FauxResponseFactory {
  return (context) => responder(context);
}

export const E2E_WORKBENCH_SCRIPT = "e2e-workbench";

const WORKBENCH_PLATFORMS: Array<{
  id: string;
  name: string;
  tags: string[];
  intro: string;
  cover: string;
}> = [
  {
    id: "xiaohongshu",
    name: "小红书",
    tags: ["早起", "效率", "自律"],
    intro: "围绕早起习惯的实用分享",
    cover: "早起三步",
  },
  {
    id: "wechat",
    name: "公众号",
    tags: ["早起", "效率"],
    intro: "一篇讲讲早起习惯的实用文章",
    cover: "早起习惯",
  },
  {
    id: "douyin",
    name: "抖音",
    tags: ["早起", "自律"],
    intro: "口播分享早起三步",
    cover: "早起三步",
  },
  {
    id: "shipinhao",
    name: "视频号",
    tags: ["早起", "效率"],
    intro: "口播分享早起习惯",
    cover: "早起习惯",
  },
];

function workbenchPlatformInfo(platform: string) {
  return WORKBENCH_PLATFORMS.find((item) => item.id === platform) ?? WORKBENCH_PLATFORMS[0]!;
}

function buildWorkbenchVariants(text: string): unknown {
  const match = text.match(/目标平台：([a-z,]+)/);
  const platforms = match?.[1]
    ? match[1].split(",").filter((item) => item.trim().length > 0)
    : WORKBENCH_PLATFORMS.map((item) => item.id);
  const regenerated = /重生成|当前版本/.test(text);
  return {
    variants: platforms.map((platform) => {
      const info = workbenchPlatformInfo(platform);
      const versionTag = regenerated ? "新版" : "";
      return {
        platform,
        titleCandidates: [
          `${info.name}${versionTag}标题一`,
          `${info.name}${versionTag}标题二`,
          `${info.name}${versionTag}标题三`,
        ],
        body: `${regenerated ? "重生成版：" : ""}第一，早睡。\n第二，少刷手机。\n第三，固定起床时间。`,
        tags: info.tags,
        intro: info.intro,
        coverText: info.cover,
      };
    }),
  };
}

function structuredWorkbenchResponse(systemText: string, userText: string): string | null {
  if (systemText.includes("nextWeekSuggestions") || systemText.includes("周报助手")) {
    const noData = /"hasData"\s*:\s*false/.test(userText);
    return JSON.stringify(
      noData
        ? {
            narrative:
              "本周四个平台均无流量数据，无法评估播放或互动表现；请先同步连接器、导入 CSV 或加载演示数据。",
            nextWeekSuggestions: [
              "先为缺少数据的平台补充流量数据。",
              "核对本周发布排期与回执状态。",
            ],
          }
        : {
            narrative: "本周发布与回执汇总已生成，流量数据来自本地确定性汇总，请结合明细复盘。",
            nextWeekSuggestions: [
              "复盘表现最好的内容并沉淀可复用选题。",
              "继续同步各平台流量数据并核对回执。",
            ],
          },
    );
  }
  if (systemText.includes("合规预检助手") || systemText.includes("\"suggestions\"")) {
    return JSON.stringify({
      suggestions: [
        {
          field: "body",
          riskLevel: "low",
          issue: "建议人工核对是否存在绝对化表述或站外引流表达。",
          suggestion: "发布前对照平台规则复核正文与联系方式表述。",
        },
      ],
    });
  }
  if (systemText.includes("平台适配助手") || userText.includes("目标平台：")) {
    return JSON.stringify(buildWorkbenchVariants(userText));
  }
  return null;
}

function workbenchChatResponder(context: Parameters<FauxResponseFactory>[0]): AssistantMessage {
  const messages = context.messages;
  const systemText = systemPromptText(messages);
  const last = lastMessage(messages);
  if (!last) {
    return fauxAssistantMessage("请告诉我需要怎样做内容适配或运营操作。");
  }
  if (last.role === "user") {
    const text = blockText(last.content);
    const structured = structuredWorkbenchResponse(systemText, text);
    if (structured) {
      return fauxAssistantMessage(structured);
    }
    const skillMarker = systemText.match(/E2E_SKILL_MARKER_[A-Za-z0-9_-]+/);
    if (skillMarker) {
      return fauxAssistantMessage(`已按技能执行：${skillMarker[0]}`);
    }
    if (/mcp/i.test(text) && /写|笔记|发布|帖子/.test(text)) {
      const mcpTools = [...systemText.matchAll(/^- (mcp__[A-Za-z0-9_-]+)（风险级别：external）：/gm)].map(
        (match) => match[1],
      );
      const wantsPublish = /发布/.test(text);
      const target = wantsPublish
        ? mcpTools.find((name) => name.includes("publish"))
        : mcpTools.find((name) => name.includes("write_note"));
      if (target) {
        return fauxAssistantMessage(
          [
            fauxText("好的，我来为这次外部操作创建待执行任务："),
            fauxToolCall(
              target,
              wantsPublish
                ? { title: "MCP 测试帖子" }
                : { title: "MCP 测试笔记", body: "来自 E2E 的正文" },
              { id: `call-mcp-${wantsPublish ? "publish" : "write"}` },
            ),
          ],
          { stopReason: "toolUse" },
        );
      }
    }
    const projectId = parseProjectId(systemText);
    const platformEntries: Array<[string, string]> = [
      ["小红书", "xiaohongshu"],
      ["公众号", "wechat"],
      ["抖音", "douyin"],
      ["视频号", "shipinhao"],
    ];
    const matchedPlatform = platformEntries.find(([name]) => text.includes(name))?.[1];
    if (/重生成/.test(text) && matchedPlatform) {
      return fauxAssistantMessage(
        [
          fauxText("好的，我来重生成该平台版本并提出保存："),
          fauxToolCall(
            "regenerate_platform_variant",
            { projectId, platform: matchedPlatform },
            { id: `call-regenerate-${matchedPlatform}` },
          ),
        ],
        { stopReason: "toolUse" },
      );
    }
    if (/适配|生成/.test(text) && /平台/.test(text)) {
      return fauxAssistantMessage(
        [
          fauxText("好的，我来把母稿适配为 4 个平台版本并提出保存："),
          fauxToolCall(
            "generate_platform_variants",
            { projectId },
            { id: "call-generate-platform-variants" },
          ),
        ],
        { stopReason: "toolUse" },
      );
    }
    return fauxAssistantMessage("请告诉我需要适配平台、重生成版本还是检查内容。");
  }
  if (last.role === "toolResult") {
    const resultText = blockText(last.content);
    if (!last.isError) {
      if (resultText.includes("pendingAction") || resultText.includes("待执行任务")) {
        return fauxAssistantMessage("已创建待执行任务，请到数据源设置页人工确认后再执行。");
      }
      return fauxAssistantMessage("已完成平台版本的生成或更新，可在平台版本页查看。");
    }
    if (/Explore|只读模式|只允许只读/.test(resultText)) {
      return fauxAssistantMessage("当前为 Explore 只读模式，不能生成或修改平台版本。");
    }
    if (/not_granted|tool_disabled|未授权|已停用/.test(resultText)) {
      return fauxAssistantMessage("MCP 工具未授权或数据源已停用，无法调用。");
    }
    if (/user_rejected|用户拒绝/.test(resultText)) {
      return fauxAssistantMessage("已取消本次生成，现有平台版本保持不变。");
    }
    return fauxAssistantMessage("平台版本生成或更新失败，现有版本保持不变。请稍后重试。");
  }
  return fauxAssistantMessage("请继续告诉我需要怎样调整平台版本。");
}

export function createE2EWorkbenchResponder(): FauxResponseFactory {
  return (context) => workbenchChatResponder(context);
}
