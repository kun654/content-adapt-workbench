# 10: 模型提供方与模型设置（复用 pi-ai）

**What to build:** 复用 `@earendil-works/pi-ai`（锁定版本）作为模型统一接口与假模型来源，在 `src/lib/ai/` 只写配置解析、错误分类与脱敏、Zod 结构化输出和连接测试等薄封装；增加 `/settings/model` 设置页显示当前提供方/模型/Key 是否已配置并提供服务端「测试连接」。服务端统一持有 API Key，不暴露给浏览器；未配置模型时不影响 04–09 的非 Agent 功能。

**Blocked by:** 09 发布辅助 A 与 B（连接器发布预填 + 回执识别）（非 Agent 阶段完成后再开始）

**Status:** 可交给AI

## 验收标准

- [ ] 模型配置全部来自环境变量并集中解析在 `src/lib/ai/config.ts`：`MODEL_PROVIDER`（`openai-compatible` | `fake`，默认 `fake`）、`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`；`openai-compatible` 三项缺失时给出明确中文错误（只列变量名不打印值）；非法 `MODEL_PROVIDER` 报错并列出合法值；`fake` 不要求 Key/Base URL，默认模型名固定
- [ ] OpenAI 兼容调用通过 `@earendil-works/pi-ai`，支持自定义 `base_url` 与模型名；不重复定义一套完整 provider 接口或事件协议；pi-ai 类型限制在 `src/lib/ai/` 内（Agent 运行时经 `lib/ai` 提供的模型/`streamFn` 接入 pi-agent-core）；`content`、`assets`、`publish`、`traffic`、`report` 等非 Agent 模块不得直接依赖 pi-ai
- [ ] `src/lib/ai/` 薄封装提供：流式文本/工具调用/用量适配，返回用量结构（`usage_ledger` 表在票 11 建立）；`generateObject` 结构化输出 helper 基于 pi-ai 完成调用，解析 JSON 并用 Zod 校验，畸形 JSON 或校验失败返回 `invalid_output`；超时与取消基于 `AbortSignal` 映射为 `timeout` / `cancelled`；错误分类为 `provider` / `rate_limit` / `timeout` / `invalid_output` / `cancelled`，错误消息经脱敏，不包含 API Key 或请求头
- [ ] 确定性假模型：测试与评测用 `MODEL_PROVIDER=fake` 配合 pi-ai `fauxProvider`（若锁定版本缺少错误/延迟注入，在测试内用薄假 `streamFn` 补齐）；支持脚本化文本、工具调用、错误/延迟；未提供脚本时返回可预测固定响应；不发起任何网络请求
- [ ] 设置页（`/settings/model`）在配置不完整时也能正常渲染：显示当前提供方、模型名、Base URL（非敏感）、Key 是否已配置（只显示已配置/未配置，不回显 Key）与缺失变量提示；「测试连接」走 Server Action，服务端读取完整配置、发一条极短提示并设超时，成功/失败有中文分类反馈，不回显请求头
- [ ] API Key 永不出现在客户端组件、页面 HTML、错误消息或日志中：公开配置对象无 Key 字段、错误消息脱敏测试、页面 HTML 不含测试密钥测试
- [ ] 未配置模型或模型配置非法时，应用可正常构建/启动，04–09 非 Agent 页面与 E2E 不依赖模型环境变量仍通过；本票不实现 Agent 工具循环、Run 账本与对话 UI（见票 11/13）
- [ ] 契约测试覆盖：配置解析与缺项中文错误、公开配置不含 Key、脱敏、流式增量与工具调用、畸形 JSON 返回 `invalid_output`、超时/取消、限流分类、错误分类、假模型确定性；真实模型调用只做可选手动冒烟，不进入常规自动化测试
- [ ] `typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 模块放 `src/lib/ai/`：`config.ts`（环境变量、公开配置）、`errors.ts`（分类与脱敏）、`structured.ts`（Zod 结构化输出）、`connection.ts`（测试连接）、`index.ts`（供运行时取模型/`streamFn`）；不再创建独立的 `ModelProvider` 接口、事件类型或第二套 `FakeProvider`。
- 连接测试只发一条极短提示并校验返回；失败时展示分类后的中文错误，不回显请求头。
- `generateObject` 走提示 + JSON 解析 + Zod 校验，不依赖各端点 `response_format` 支持差异。
- 本票为 Agent 阶段第一票；票 11 使用这里的模型/`streamFn`，票 13 负责模型未配置/Worker 未启动时的侧边栏降级；非 Agent 模块保持无模型依赖。

## Comments

- 2026-12-26：路线调整，原票 04 改为 09 并排到非 Agent 阶段之后；按讨论改为复用 pi-ai，不再自建完整提供方抽象与假提供方，`lib/ai` 只保留薄封装。
