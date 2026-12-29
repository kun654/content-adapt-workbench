# 17: 可观测性 `/xray` 与成本账本

**What to build:** Agent 运行可观测性：`/xray` 运行列表与详情时间线（PromptPlan 快照、消息、工具参数/结果、审批、token/成本/延迟、错误），结构化 JSON 日志，成本计算与每日/总预算，以及可选的 OTel/Langfuse 导出接口；敏感信息脱敏。

**Blocked by:** 16 声明式技能与外部数据源（MCP 只读工具）

**Status:** 已完成

## 实现决策（开发前先定，2026-12-30）

- **模块与页面**：新增 `src/lib/observability/`（`redact.ts` 脱敏、`pricing.ts` 单价与成本、`budget.ts` 日/总预算、`logger.ts` 结构化 JSON 日志、`trace-exporter.ts` 导出器/白名单/采样/失败隔离、`xray.ts` `/xray` 查询与纯函数时间线、`index.ts`）；页面 `src/app/xray/{layout,page,[runId]/page}.tsx` + `src/components/xray/*`（服务端组件，自建 `AppShell` 布局）；`/agent` 页头与项目页侧边栏运行条目提供 `/xray/[runId]` 入口。
- **数据与迁移**：`usage_ledger` 增加 `cost_status`（`priced/unpriced`）、`admission_wait_ms`、`provider_latency_ms`，`cost_micros` 改为可空（`null` 表示未定价/unknown）；已有记录迁移后按未定价处理（不伪造历史成本）。`agent_runs.cost_micros` 仅累计已定价调用成本，token 照常累计；`usage.recorded` 事件载荷增加 `cost_status`、`cost_micros`（可空）、`admission_wait_ms`、`provider_latency_ms`。迁移用 `npm run db:generate` 生成。
- **成本单位与单价**：统一「微美元（micros USD）」，`1 USD = 1,000,000 micros`；单价按每百万 token 的微美元数配置：集中在 `pricing.ts` 的默认表（键 `provider:model`）并可被环境变量 `MODEL_PRICE_INPUT_PER_MTOK_MICROS` / `MODEL_PRICE_OUTPUT_PER_MTOK_MICROS`（对当前模型生效，均须为非负整数）覆盖。`cost_micros = round((promptTokens × inputPrice + completionTokens × outputPrice) / 1_000_000)`。查不到单价或环境变量非法时 `cost_status=unpriced`、`cost_micros=null`，界面显示「未定价」，不显示为 0；已知成本汇总不把未定价当免费。
- **延迟拆分**：Worker 包装 `runtime.streamFn`：每次模型请求的准入起点为 `prepareRequest` 通过预算/租约检查之后，提供方起点为实际调用 `streamFn` 的时刻，提供方终点为 `stream.result()` 结束（含错误/中止）时刻；`admission_wait_ms = providerStart - admissionStart`、`provider_latency_ms = providerEnd - providerStart`。每次模型调用（`usage_ledger` 行与 `usage.recorded` 事件）分别记录；`/xray` 头部与每个模型调用都分别展示，并展示运行墙钟总耗时。
- **预算**：环境变量 `AGENT_DAILY_TOKEN_BUDGET`、`AGENT_TOTAL_TOKEN_BUDGET`、`AGENT_DAILY_COST_BUDGET_MICROS`、`AGENT_TOTAL_COST_BUDGET_MICROS`（可选正整数；缺省/非法/0 视为不限制）；「日」按 Asia/Shanghai 自然日。token 预算始终按全部调用累计；成本预算只累计 `cost_status='priced'` 调用，存在未定价调用时在 `/xray` 预算区与预算拒绝错误中提示未定价次数。`createAgentRun` 超限时抛 `AgentRunCreationError("budget_exceeded")`（`POST /api/runs` 返回 429 与中文说明）；Worker 在每次模型请求准入前复查预算，超限则以 `budget_exceeded` 失败并给出明确原因。
- **结构化日志**：`logger.ts` 输出单行 JSON 到 stdout/stderr，不落业务库；固定 `ts`、`level`、`event` 与字段白名单（`run_id`、`job_id`、`project_id`、`tool`、`tool_call_id`、`duration_ms`、`admission_wait_ms`、`provider_latency_ms`、`error_kind`、`status`、`model_provider`、`model_name`、`prompt_tokens`、`completion_tokens`、`cost_status`、`attempts` 等），其它字段直接丢弃；字符串值经脱敏（API Key、Bearer、Cookie、密码等）并截断。不记录正文、记忆内容、工具参数/结果、PromptPlan、密钥或请求头。Worker 生命周期、模型调用、工具调用/失败、审批等待与运行结果写结构化日志，CLI 启动/停机状态同样输出结构化 JSON 事件（`worker_started`/`worker_stopping` 等）；模型配置错误仍保留可读中文提示并以非零退出。
- **导出器**：`TraceExporter` 接口 + 默认 no-op；仅当 `OBSERVABILITY_EXPORT=otel|langfuse` 且配置齐全才启用（`otel` 需 `OTEL_EXPORTER_OTLP_ENDPOINT`；`langfuse` 需 `LANGFUSE_PUBLIC_KEY`、`LANGFUSE_SECRET_KEY`，可选 `LANGFUSE_BASE_URL`），未启用或配置不全零网络调用。配置与密钥只在服务端 `trace-exporter.ts` 读取，不进入浏览器、PromptPlan、模型输入、数据库快照、span 属性或日志。导出器入口统一执行元数据白名单过滤：只保留显式字段（span 名、时间、耗时、状态、SHA-256 哈希截断的 run/项目标识、工具名/风险级别/状态、审批状态、策略、权限模式、模型提供方/名称、错误类型、token 数、成本状态与微美元成本），丢弃消息/PromptPlan/记忆/偏好/工具参数与结果/标题/正文/文件路径/密钥/Cookie/请求头；本地 `/xray` 展示不受此白名单限制（但显示前仍做密钥/密码/Cookie 脱敏与超长折叠）。
- **采样与失败隔离**：`OBSERVABILITY_SAMPLE_RATE`（0–1，默认 1 全量）按 `SHA-256(run_id + ":" + span 名)` 稳定判定；状态为 error 或 span 名以 `approval` 开头（审批相关）始终导出。`TraceDispatcher.emit` 立即返回，后台执行导出并带 `OBSERVABILITY_EXPORT_TIMEOUT_MS`（默认 3000）超时；同步抛错、异步拒绝、超时均被捕获，仅写不含敏感信息的 `trace_export_failed` 结构化告警，不改变运行/审批状态与本地事件账本。Worker 在运行、模型调用、工具调用、审批请求/完成节点发 span；审批 API 在批准/拒绝成功后发 `approval.decision` span。
- **`/xray` 界面**：列表按创建时间倒序展示本机全部运行（状态、策略、权限模式、项目、模型、步数、prompt/completion token、耗时、成本或「未定价」、创建时间），支持按状态与项目筛选（URL query）；顶部展示当日/累计 token 与已定价成本预算使用情况、未定价调用数与提示。详情页头部汇总模型与提供方、prompt/completion token、总耗时（墙钟）、已知成本 + 未定价调用数、准入等待合计、提供方耗时合计；时间线按 `seq` 展示用户/助手消息、模型调用（含两项延迟与成本状态）、工具开始/完成/失败（参数、结果、耗时，超 300 字截断并可展开）、审批请求/决定（状态、原因、决定时间）、运行排队/开始/恢复/完成/失败；PromptPlan 快照展示技能、数据源工具、显式偏好（脱敏）、记忆 id、可用工具、系统规则摘要（脱敏、可展开）与最近消息；审批区展示每次审批状态、决定时间、原因与参数。
- **测试计划**：Vitest 覆盖单价与成本计算（已知/未定价/非法环境变量）、预算检查（token 始终生效、成本仅计已定价、未定价提示、超限拒绝 429、Worker 准入复查）、准入等待与提供方延迟分别入库（注入时钟的假提供方，无需真实等待）、日志字段白名单与脱敏、导出白名单过滤（不含正文/记忆/参数/密钥）、确定性采样（同输入稳定、错误与审批始终导出）、导出器同步抛错/异步拒绝/超时均不阻塞且记录告警、假导出器收到 run/model/tool/approval span、`/xray` 查询与时间线纯函数、`/api/runs` 预算错误映射、Agent 侧边栏 `/xray` 链接存在；Playwright E2E 完成一次带工具调用与审批的运行后在 `/xray` 看到时间线、PromptPlan、审批、用量与模型调用延迟，列表筛选与超长内容展开可用，390px 无横向滚动。门禁 typecheck、lint、build、Vitest、Playwright 全通过。

## 验收标准

- [x] `/xray`：列出本机全部运行（按时间倒序，显示状态、策略、权限模式、项目、模型、步数、token、耗时、成本、创建时间），可按状态/项目简单筛选
- [x] 运行详情页：时间线展示事件（消息、工具开始/完成/失败、审批请求/决定、运行完成/失败/取消），每项含时间戳与耗时；展示 PromptPlan 快照（技能、偏好、记忆 id、可用工具、系统规则摘要，敏感值脱敏）；工具调用可见参数与结果（超长截断并可展开）；审批可见决定结果与时间；头部汇总 token（prompt/completion）、成本、总延迟、模型与提供方，并分开显示**准入等待**（admission wait：等待并发槽/限流/预算/重试退避等未发出请求的时间）与**提供方耗时**（provider latency：请求发出到响应/流结束）；每次模型调用也展示这两项
- [x] 成本与延迟账本：`usage_ledger` 增加成本字段与 `admission_wait_ms`、`provider_latency_ms`；模型单价配置（环境变量或集中价格表，按每百万 token 计算，单位统一微美元/微元并明确）；每次模型调用记录两项延迟与用量；**未定价模型成本记为 `unknown`（空值）而非 0**，`/xray` 显示「未定价」并单独统计未定价调用数，已知成本汇总不把未定价当免费；支持按日与总 token/成本预算检查（token 预算始终生效；成本预算只累计已定价调用，存在未定价调用时提示），超出时新运行被拒绝或报明确错误，环境变量可配
- [x] 结构化日志：Worker 与关键服务输出 JSON 日志（`ts`、`level`、`event`、`run_id`、`tool`、`duration_ms`、`error_kind` 等），日志中不包含 API Key、密码、Cookie、完整记忆内容/正文；提供脱敏工具与测试
- [x] 导出配置与密钥边界：导出默认关闭，只有显式设置 `OBSERVABILITY_EXPORT=otel|langfuse` 且配置齐全时才启用；未启用或配置不全时零网络调用、不影响启动；导出配置与密钥只在服务端导出器读取，不进入浏览器、PromptPlan、模型输入、数据库快照、span/事件属性或日志
- [x] 导出元数据白名单：导出 span/事件只允许显式列出的元数据（span/事件名、哈希或截断后的 run/项目标识、工具名/风险级别/状态、审批状态、策略、权限模式、模型提供方/名称、错误类型、token 数、耗时、成本状态）；禁止导出消息与 PromptPlan 内容、记忆/偏好全文、工具参数与结果、内容标题/正文、文件路径、API Key/Cookie/请求头；`/xray` 本地展示不受此限
- [x] 确定性采样：默认全量导出；可配置采样率，是否导出按 `hash(run_id + span 名)` 稳定判定，重试/重复导出结果一致；错误与审批相关 span 始终导出
- [x] 导出失败隔离：导出器抛错、超时或未配置不改变运行/审批状态，不影响本地事件与账本；导出在后台进行、不阻塞工具与模型主流程，失败只记录不含敏感信息的本地告警
- [x] 项目页侧边栏提供当前运行跳转 `/xray` 详情的入口（或显示 run id/链接）
- [x] 测试：成本计算（已知 token 与单价）、预算超限拒绝与 token 预算、未定价记 unknown 且不计为 0、准入等待与提供方延迟分开记录（注入时钟/延迟的假提供方）、日志脱敏、白名单导出不含正文/记忆/工具参数与密钥、确定性采样、导出器抛错与超时不阻塞运行、假导出器收到关键事件；`typecheck`、`lint`、`build`、Vitest 通过
- [x] Playwright E2E：完成一次带工具调用与审批的运行 → 打开 `/xray` 看到时间线、PromptPlan、审批与用量。

## 完成说明（2026-12-30）

- 实现摘要：`src/lib/observability/`（`redact.ts`、`logger.ts`、`pricing.ts`、`budget.ts`、`trace-exporter.ts`、`xray.ts`、`display.ts`、`index.ts`）；迁移 `drizzle/0016_safe_starfox.sql`（`usage_ledger` 新增 `cost_status`/`admission_wait_ms`/`provider_latency_ms`，`cost_micros` 可空，旧记录迁移为 `NULL,'unpriced',0,0`）；`src/lib/agent/{store,worker}.ts` 接入预算复查、延迟拆分、成本计算、JSON 日志与 span；`src/worker.ts` 输出 JSON 生命周期事件并 `finally` flush 导出器；审批 API 经 `src/lib/agent/approval-trace.ts` 发 `approval.decision`；新增 `/xray` 列表页与 `/xray/[runId]` 详情页（`src/app/xray/`、`src/components/xray/`），`/agent` 与项目页侧边栏加入口；`.env.example` 补充票 17 变量说明。
- 审查改进：`buildTimeline` 对 `run.failed` 且 `error_kind="cancelled"` 显示「运行已取消」/`cancelled`；`redact.ts` 增加 JSON 形式 Cookie 脱敏；`xray.ts` `redactUnknown` 对敏感对象键（Authorization/Cookie/API Key/Token/密码/Secret）整体替换为 `[已隐藏]`；PromptPlan 系统规则/项目摘要/风格偏好与工具参数/结果超 300 字截断并可展开；`createTraceRuntime` 直接返回配置的 `mode`。
- 验证：`npm run typecheck` 通过；`npm run lint` 通过；`npx vitest run` 88 个测试文件、558 个测试全部通过；`npm run build` 通过（含 `/xray`、`/xray/[runId]`）；`npx playwright test` 32 项 E2E 全部通过（含新增 `e2e/xray.spec.ts`：审批后从侧边栏进入运行详情、时间线、截断展开、两项延迟、PromptPlan、列表与状态/项目筛选/清除、390px 无横向溢出；离线假连接器/fake 模型，不联网）。
- 已知边界：只有配置单价（默认冻结表 `DEFAULT_MODEL_PRICES` 为空，可用 `MODEL_PRICE_*` 环境变量覆盖当前模型）时成本为 `priced`，否则为 `unpriced` 且 `cost_micros=null`，界面显示「未定价」；真实 OTel/Langfuse 导出仅以假导出器与本地 mock HTTP 测试验证，未对真实后端做联网冒烟（按技术说明不进入 CI）。

## 技术说明

- 模块放 `src/lib/observability/`（logger、trace-exporter、pricing、budget）与页面 `src/app/xray/`。
- 定义导出器接口（no-op 默认实现 + 测试用假导出器）；在运行/工具/审批/模型调用关键节点发出 span/事件；真实导出仅做可选冒烟，不进入 CI。
- 价格表仅用于估算展示，不承诺账单精度；未知模型单价记为 `unknown`（`cost_status` 可区分 `priced/unpriced`），界面显示「未定价」，**不要显示为 0**。
- 导出器失败/超时必须被捕获（调用带超时，异步执行不阻塞主流程），不影响 Agent 运行；导出内容同样脱敏。白名单在导出器入口统一过滤，避免各调用点各自漏字段。
- 采样判定使用稳定哈希（同一 run/span 多次导出结论一致），实现上可用 FNV/SHA-256 截断；默认采样率 1.0，不配置即全量。
- 日志写入 stdout/stderr（Docker 友好），不落业务库（运行账本已落库）。

## Comments
- 2026-12-26：路线调整，票号由 14 改为 16；依赖同步更新。
- 2026-12-26：补充元数据白名单、确定性采样、导出失败隔离、准入等待与提供方延迟拆分、未定价记 unknown（参考 OpenDot 可观测设计）。
- 2026-12-30：开发前决策已写入 spec「可观测性与成本账本（票 17 开发前确定）」与本票「实现决策」：`src/lib/observability/` 模块拆分、`usage_ledger` 迁移字段与未定价语义、微美元单价与预算环境变量、Worker 延迟拆分口径、日志字段白名单、导出器白名单/确定性采样/失败隔离、`/xray` 页面与测试计划；先完成文档再实现与验证。
