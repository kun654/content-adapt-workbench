# 10: 模型提供方与模型设置（复用 pi-ai）

**What to build:** 复用 `@earendil-works/pi-ai`（锁定版本）作为模型统一接口与假模型来源，在 `src/lib/ai/` 只写配置解析、错误分类与脱敏、Zod 结构化输出和连接测试等薄封装；增加 `/settings/model` 设置页显示当前提供方/模型/Key 是否已配置并提供服务端「测试连接」。服务端统一持有 API Key，不暴露给浏览器；未配置模型时不影响 04–09 的非 Agent 功能。

**Blocked by:** 09 发布辅助 A 与 B（连接器发布预填 + 回执识别）（非 Agent 阶段完成后再开始）

**Status:** 已完成

## 验收标准

- [x] 模型配置全部来自环境变量并集中解析在 `src/lib/ai/config.ts`：`MODEL_PROVIDER`（`openai-compatible` | `fake`，默认 `fake`）、`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`；`openai-compatible` 三项缺失时给出明确中文错误（只列变量名不打印值）；非法 `MODEL_PROVIDER` 报错并列出合法值；`fake` 不要求 Key/Base URL，默认模型名固定
- [x] OpenAI 兼容调用通过 `@earendil-works/pi-ai`，支持自定义 `base_url` 与模型名；不重复定义一套完整 provider 接口或事件协议；pi-ai 类型限制在 `src/lib/ai/` 内（Agent 运行时经 `lib/ai` 提供的模型/`streamFn` 接入 pi-agent-core）；`content`、`assets`、`publish`、`traffic`、`report` 等非 Agent 模块不得直接依赖 pi-ai
- [x] `src/lib/ai/` 薄封装提供：流式文本/工具调用/用量适配，返回用量结构（`usage_ledger` 表在票 11 建立）；`generateObject` 结构化输出 helper 基于 pi-ai 完成调用，解析 JSON 并用 Zod 校验，畸形 JSON 或校验失败返回 `invalid_output`；超时与取消基于 `AbortSignal` 映射为 `timeout` / `cancelled`；错误分类为 `provider` / `rate_limit` / `timeout` / `invalid_output` / `cancelled`，错误消息经脱敏，不包含 API Key 或请求头
- [x] 确定性假模型：测试与评测用 `MODEL_PROVIDER=fake` 配合 pi-ai `fauxProvider`（若锁定版本缺少错误/延迟注入，在测试内用薄假 `streamFn` 补齐）；支持脚本化文本、工具调用、错误/延迟；未提供脚本时返回可预测固定响应；不发起任何网络请求
- [x] 设置页（`/settings/model`）在配置不完整时也能正常渲染：显示当前提供方、模型名、Base URL（非敏感）、Key 是否已配置（只显示已配置/未配置，不回显 Key）与缺失变量提示；「测试连接」走 Server Action，服务端读取完整配置、发一条极短提示并设超时，成功/失败有中文分类反馈，不回显请求头
- [x] API Key 永不出现在客户端组件、页面 HTML、错误消息或日志中：公开配置对象无 Key 字段、错误消息脱敏测试、页面 HTML 不含测试密钥测试
- [x] 未配置模型或模型配置非法时，应用可正常构建/启动，04–09 非 Agent 页面与 E2E 不依赖模型环境变量仍通过；本票不实现 Agent 工具循环、Run 账本与对话 UI（见票 11/13）
- [x] 契约测试覆盖：配置解析与缺项中文错误、公开配置不含 Key、脱敏、流式增量与工具调用、畸形 JSON 返回 `invalid_output`、超时/取消、限流分类、错误分类、假模型确定性；真实模型调用只做可选手动冒烟，不进入常规自动化测试
- [x] `typecheck`、`lint`、`build`、Vitest 通过

## 实现决策（2026-12-28 开发前确定）

- 范围：仅模型配置解析、pi-ai 薄封装（流式/工具调用/用量、`generateObject`、连接测试、错误分类与脱敏）、`MODEL_PROVIDER=fake` 确定性假模型与 `/settings/model` 页面；不实现 Agent 循环、Run 账本、Worker、对话 UI（票 11/13）。
- 模块与落位：`src/lib/ai/` 下 `config.ts`（环境变量解析、公开配置、`ModelConfigError`）、`errors.ts`（`AiError`、分类、脱敏）、`runtime.ts`（pi-ai Models/Provider 创建、fake 脚本句柄、`streamFn`、流式事件与 `complete`/用量适配）、`structured.ts`（`generateObject`）、`connection.ts`（测试连接）、`index.ts`（barrel）；页面 `src/app/settings/model/page.tsx`，仅展示服务端传入的公开配置；客户端组件 `src/components/settings/model-connection-test.tsx` 只调用 Server Action；`src/app/actions/model.ts` 为唯一引入 `lib/ai` 的 Action。`SiteHeader` 新增「模型设置」导航项。
- 配置：`MODEL_PROVIDER` 默认 `fake`，合法值 `fake` / `openai-compatible`，非法值报错并列出合法值；`fake` 模型名默认固定 `fake-model`（可用 `MODEL_NAME` 覆盖，不要求 Key/Base URL）；`openai-compatible` 要求 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`，缺失只列变量名，Base URL 需为 http/https。`PublicModelConfig` 无 `apiKey` 字段，仅有 `apiKeyConfigured` 布尔值。
- pi-ai 接入：OpenAI 兼容端点用 `createModels()` + `createProvider()` + `openAICompletionsApi()`（lazy 子路径）构造自定义模型（`api: "openai-completions"`，`baseUrl` 与 `MODEL_NAME` 来自配置），API Key 通过 provider 自定义 auth 在服务端注入；假模型用 `fauxProvider()`，默认队列为空时补一条固定文本响应，暴露 `setResponses/appendResponses` 供测试脚本化文本、工具调用、错误与延迟；不发起任何网络请求（测试中的 OpenAI 兼容集成仅连本机 `127.0.0.1` mock）。
- 流与错误：`streamFn` 与 `stream/complete` 沿用 pi-ai `AssistantMessageEventStream`，在出口包装：将流内错误消息脱敏并用 `AiError` 中文分类消息替换；通过 `AbortSignal` 绑定外部取消与超时（默认 `complete`/`generateObject` 不强制超时，`connection` 默认 15s），超时/取消立即在流出口合成 timeout/cancelled 终态事件并中止上游，不等待端点配合。错误分类顺序：`invalid_output`（结构化解析/校验）→ 当前流超时/取消标记 → 状态码/消息模式（429/限流 → `rate_limit`，408/504/timeout → `timeout`，Abort → `cancelled`）→ 其余 `provider`；脱敏移除传入密钥、`Authorization/Bearer/x-api-key/api-key` 片段与 `sk-` 形状 token，截断过长文本。不输出日志。
- 结构化输出：`generateObject` 在用户提示后附 `z.toJSONSchema(schema)` 与「只返回 JSON」指令，调用 `complete` 后解析文本（先去 ```json 围栏，再尝试整段 JSON 与首尾括号截取），失败或 Zod 校验失败抛 `AiError("invalid_output")`；返回 `{ object, usage, model, provider }`。
- 用量：`AiUsage = { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens, costUsd }`，由 pi-ai `message.usage` 映射；`ChatResult` 含 `text/toolCalls/stopReason/usage`。
- 连接测试：`testModelConnection({ env?, timeoutMs?, signal? })` 读取当前环境配置，配置无效返回 `{ ok: false, kind: "config", message }`（中文，不含值）；有效时发送极短提示（如「只回复 pong」）并校验非空文本（或工具调用？——本票按非空文本校验），成功返回 `{ ok: true, message, latencyMs, model, provider }`；模型错误返回 `{ ok: false, kind: AiErrorKind, message }`。
- 安全边界：API Key 仅存于服务端解析结果；公开配置与页面 HTML 不含 Key；错误消息脱敏；`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`、`lib/projects`、`lib/shared`、`lib/db`、`connector/` 不 import `lib/ai`/pi 包；客户端组件不 import `lib/ai`。未配置/配置非法时 build、启动与 04–09 E2E 照常通过。
- 测试计划：`config.test.ts`（默认 fake、缺项中文错误只列变量名、非法 provider、fake 不要求 key、公开配置无 key、非法 URL）；`errors.test.ts`（分类矩阵、脱敏含 key/headers、截断）；`runtime.test.ts`（fake 默认固定响应确定性、脚本化文本/工具调用/usage、错误注入与分类、限流、超时、取消、`streamFn` 形态、本机 mock OpenAI 兼容端点验证 base_url/模型名/429 分类）；`structured.test.ts`（JSON 围栏、schema 校验、畸形 JSON/schema 失败 invalid_output、超时/取消）；`connection.test.ts`（fake 成功、配置缺失失败、错误分类、不泄露 key）；`boundary.test.ts`（非 Agent 模块不引用 lib/ai/pi 包）；页面 HTML 不含测试密钥测试；`e2e/model-settings.spec.ts`（默认 fake 下页面渲染、缺失变量/配置展示与「测试连接」成功反馈）。

## 技术说明

- 模块放 `src/lib/ai/`：`config.ts`（环境变量、公开配置）、`errors.ts`（分类与脱敏）、`structured.ts`（Zod 结构化输出）、`connection.ts`（测试连接）、`index.ts`（供运行时取模型/`streamFn`）；不再创建独立的 `ModelProvider` 接口、事件类型或第二套 `FakeProvider`。
- 连接测试只发一条极短提示并校验返回；失败时展示分类后的中文错误，不回显请求头。
- `generateObject` 走提示 + JSON 解析 + Zod 校验，不依赖各端点 `response_format` 支持差异。
- 本票为 Agent 阶段第一票；票 11 使用这里的模型/`streamFn`，票 13 负责模型未配置/Worker 未启动时的侧边栏降级；非 Agent 模块保持无模型依赖。

## Comments

- 2026-12-26：路线调整，原票 04 改为 09 并排到非 Agent 阶段之后；按讨论改为复用 pi-ai，不再自建完整提供方抽象与假提供方，`lib/ai` 只保留薄封装。
- 2026-12-28：开始实现票 10；已按上文「实现决策」先更新 spec 与票据。锁定 `@earendil-works/pi-ai@1.12.0`（Node >=22.19，当前环境 v24.21.0）。
- 2026-12-28：完成票 10 并验证通过。实现摘要：`src/lib/ai/` 新增 `config.ts`（默认 `fake`、`fake-model`、缺项只列变量名、公开配置无 Key）、`errors.ts`（五类 `AiError`、中文标签、Key/Authorization/Bearer/x-api-key/`sk-` 脱敏与截断）、`runtime.ts`（pi-ai `createModels/createProvider + openAICompletionsApi` 接入 `openai-compatible`；非 `api.openai.com` 域名使用 `max_tokens` 与关闭 store/developer/reasoning 的通用 compat 开关；`fake` 经 `fauxProvider` 默认固定回复、可脚本化文本/工具/错误/延迟；`streamFn`/`stream`/`complete` 在出口脱敏、分类并即时收口超时/取消；`AiUsage` 映射）、`structured.ts`（`generateObject` 提示 + JSON 围栏/括号提取 + Zod 校验，失败 `invalid_output`）、`connection.ts`（`testModelConnection`，默认 15s 超时，返回中文分类结果）。`/settings/model` 服务端页面（`force-dynamic`）+ `ModelSettingsPanel` + 客户端 `ModelConnectionTest` 经 `src/app/actions/model.ts` 调连接测试；`SiteHeader` 新增「模型设置」；`.env.example`/README 增补模型环境变量。未实现（按计划留给后续票）：Agent 循环、Run 账本、Worker、对话 UI；真实模型只做可选手动冒烟（未执行）。验证：`npm run typecheck` 通过、`npm run lint` 通过、`npx vitest run` 47 文件 245 测试通过、`npm run build` 通过、`npx playwright test` 18 测试通过（含新增 `e2e/model-settings.spec.ts`）。改动未提交。
