# 11: Durable Agent Runtime 与 Worker

**What to build:** 建立 SQLite 支撑的持久化 Agent 运行时：运行账本、事件流、任务队列、租约与心跳、检查点、崩溃恢复、幂等工具调用、预算/步数/超时限制；独立 Worker 进程（`npm run worker`）用 pi-agent-core 驱动单一主 Agent 工具循环；提供创建运行与 SSE 事件流接口。用一个只读示例工具打通完整链路并用假模型测试。

**Blocked by:** 10 模型提供方与模型设置（复用 pi-ai）

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`agent_runs`、`agent_run_events`、`tool_calls`、`agent_jobs`、`usage_ledger`，字段满足 spec「Agent 运行时」定义；`(run_id, seq)` 唯一、`tool_calls.idempotency_key` 唯一、外键按运行级联；`agent_jobs.attempts` 在每次成功认领时递增，并与 `lease_owner` 一起作为租约 fencing token
- [x] 运行状态机可用：`queued → running → done | failed`（`waiting_approval`/`paused` 在票 12 接入，但状态枚举与检查点结构先预留）；状态只能按允许的转移变化
- [x] 任务领取互斥：Worker 在 `BEGIN IMMEDIATE` 事务中认领 `agent_jobs` 并写租约（`lease_owner`、`lease_expires_at`）；两个 Worker 并发认领同一任务只有一个成功（测试覆盖）
- [x] 心跳续租；租约过期的 `running` 运行被回收重新入队并保留检查点；Worker 重启后能继续未完成运行且**不重复执行已完成的工具调用**（测试覆盖）
- [x] **租约 fencing**：`agent_jobs.attempts` 每次成功认领时 +1，与 `lease_owner` 一起作为单调递增的 fencing token（租约代次）。Worker 的所有受租约保护写入——心跳、run 状态/检查点更新、事件追加、`tool_calls` 创建/更新/完成、审批 `dispatching` 抢占及恢复回收——必须在同一事务内先校验 `agent_jobs.id = ? AND status = 'running' AND lease_owner = ? AND attempts = ?`，影响行数必须为 1；校验失败（0 行）意味着租约已丢失：旧 Worker 必须立即停止推进，不得写入检查点、事件、工具结果或审批状态，只记录不含敏感信息的本地告警
- [x] 租约丢失保护：心跳条件更新影响 0 行即视为租约丢失；Worker 在每次模型调用前、工具调用前、写入 dispatch 标记前及提交工具结果前必须确认租约仍有效；失效则放弃执行，避免旧 Worker 与接管 Worker 双写
- [x] **恢复事件**（追加到 `agent_run_events`，与对应状态变更同事务，遵循 `(run_id, seq)` 唯一）：
  - `run.requeued`：租约过期回收且无 `dispatching` 副作用时写入；payload 至少包含 `reason: "lease_expired"`、`previous_lease_owner`、`previous_attempts`、`checkpoint_step`
  - `run.resumed`：Worker 认领一个存在检查点的运行并准备从检查点恢复时写入；payload 至少包含 `from_step`、`skipped_completed_tool_calls`、`lease_owner`、`attempts`
  - 恢复路径中检测到 `dispatching` 的审批/工具调用时，写 `approval.uncertain`（票 12）与 `run.failed`（`error_kind = "uncertain"`），不得写 `run.requeued`
- [x] 恢复与 fencing 测试：模拟租约过期 → 断言 job/run 回到 queued、写 `run.requeued` 且 `seq` 唯一；新 Worker 认领后写 `run.resumed` 并从检查点继续；旧 Worker（旧 `lease_owner`/`attempts`）尝试写检查点、事件、工具结果与 dispatch 标记均被拒绝且数据库无变化；SSE 断线重连后能收到恢复事件
- [x] 检查点：每完成一次工具调用落库（消息历史、已完成调用、用量、步数）；恢复时从检查点继续
- [x] 事件只追加，`seq` 单调递增；SSE 接口 `GET /api/runs/[id]/events` 按 `seq` 轮询推送并支持 `Last-Event-ID` 断点续传；不存在的运行返回 404（测试覆盖）
- [x] 创建运行接口（server action 或 `POST /api/runs`）：为指定内容项目提交输入创建 `agent_runs` + `agent_jobs`，返回 runId；初始消息落库
- [x] Worker 使用 pi-agent-core 的 Agent 循环（`beforeToolCall`/`afterToolCall` 钩子预留票 12 的审批拦截），通过票 10 的 `lib/ai` 获取 pi-ai 模型/`streamFn`；工具注册表含参数校验（Zod）与统一错误结构，首个只读工具 `get_project_summary`（只能读运行上下文指定的、真实存在的项目）；业务工具在票 15 接入
- [x] 预算与保护：最大步数、最大工具调用数、墙钟超时、单次运行 token 上限（环境变量可配，默认值合理）；无进展保护（连续重复相同工具+参数时中止）；错误分类写入运行记录并发出 `run.failed` 事件
- [x] 用量写入 `usage_ledger`（prompt/completion tokens、模型、提供方、run_id）
- [x] 测试用临时 SQLite + 票 10 的假模型 + 可控时钟驱动（提交运行 → 推进 Worker → 读事件/状态）：正常完成、工具校验失败、模型错误、超时、崩溃恢复不重复执行、并发认领互斥、SSE 续传
- [x] `npm run worker` 脚本可独立启动，支持 `SIGTERM` 优雅退出（释放租约或完成当前步骤）；`openai-compatible` 配置缺失时输出明确中文错误并退出，不拖垮 Web；`typecheck`、`lint`、`build`、Vitest 通过
- [x] 解耦约束：`src/lib/agent/` 与 Worker 不被 `content`、`assets`、`publish`、`traffic`、`report` 等领域模块导入；Worker 未启动或模型配置缺失时，`npm run build` 与 04–09 页面/E2E 不受影响

## 技术说明

- 运行时模块放 `src/lib/agent/`（`runtime`、`worker`、`events`、`tools`、`prompt-plan`）；Worker 入口 `src/worker.ts`。
- PromptPlan 本票先组装：系统规则 + 项目状态摘要 + 可用工具清单 + 近期消息，并随运行快照保存；技能与记忆注入在票 14/16 接入。
- SQLite 每次操作同步执行，避免在事务中 `await`；需要长事务时使用 `db.transaction(...)`。
- SSE 端点用 ReadableStream 轮询数据库并心跳保活；客户端断开时停止轮询。
- 不引入 Redis / 外部队列 / 多 worker 实例假设；`lease_owner` 用 `hostname:pid:随机后缀`。
- 模型接入只通过票 10 的 `lib/ai`（pi-ai 模型/`streamFn`）；Worker 启动时读取模型配置，缺项直接退出并打印中文原因；Web 进程不依赖 Worker。
- 工具注册表与业务工具分离：本票只注册 `get_project_summary` 用于打通链路，票 15 的业务工具只做参数适配并调用已有领域服务。
- 租约 fencing 由运行时统一封装（如 `assertLease` / `fencedTx`）：传入 job 的 `lease_owner` 与 `attempts`，任何受保护写都在同一事务中先做条件校验，禁止散落各处的无校验 UPDATE；工具执行在事务外，结果落库前再次校验租约。
- `attempts` 同时作为重试计数与租约代次：每次成功认领 +1，单调递增；不要在其他路径重置。旧 Worker 写入被 fencing 拒绝时只做本地告警，不追加运行事件。
- 恢复事件与状态变更同事务写入；`run.requeued`/`run.resumed`/`run.failed` 均走同一事件追加逻辑，`seq` 保持单调递增。

## 实现决策（2026-12-28 开发前确定）

**范围与边界**

- 依赖：新增锁定版本 `@earendil-works/pi-agent-core@1.12.0`（与已装 pi-ai 1.12.0 同版本）与运行 `npm run worker` 所需的 `tsx@4.23.16`（`src/worker.ts` 使用 `@/` 路径别名，Node 原生类型剥离无法解析 tsconfig paths）。
- 新增表按票 11 验收列表：`agent_runs`、`agent_run_events`、`tool_calls`、`agent_jobs`、`usage_ledger`；`approvals` 表与审批状态机留在票 12。为与票 12 的恢复语义衔接，`tool_calls.status` 先包含 `pending/dispatching/completed/failed/rejected/uncertain`：工具执行前在受 fencing 保护的事务里把工具调用从 `pending` 置为 `dispatching`，结果落库时置 `completed`/`failed`；恢复扫描发现 `dispatching` 视为结果不确定，置 `uncertain`、run 置 `failed(error_kind="uncertain")`、job 置 `done`，追加 `approval.uncertain`（payload 含 `tool_call_id`、`tool_name`、提示「结果不确定，请人工核对」；票 12 再补 `approval_id`）与 `run.failed`，不写 `run.requeued`。其余过期租约回收写 `run.requeued`。
- 运行状态：`queued/running/waiting_approval/paused/done/failed`；允许转移表集中在 `src/lib/agent/state.ts`，所有迁移使用 `WHERE status = 旧状态` 条件更新，影响 0 行即报状态冲突。票 11 实际使用 `queued→running`、`running→done|failed`、`running→queued`（租约回收/优雅停机）；`waiting_approval/paused` 仅保留枚举与合法转移。
- 租约与 fencing：`claimNextJob` 在 `BEGIN IMMEDIATE` 事务内选取 `queued AND available_at <= now` 的任务，条件更新 `status='running'`、`lease_owner`、`lease_expires_at`、`attempts = attempts + 1`，并同步 run 为 `running`。`attempts` 只在此处递增。`src/lib/agent/fencing.ts` 提供 `assertLeaseTx`、`fencedWrite(db, lease, fn)`、`heartbeatLease`：每个受保护写都在同一 `BEGIN IMMEDIATE` 事务中先条件更新 `agent_jobs`（`id/status='running'/lease_owner/attempts`，`changes === 1`）再写入；失败抛 `LeaseLostError`。Worker 在心跳失败、`prepareRequest`、`beforeToolCall`、工具执行前 `dispatching` 写入前、工具结果提交前检查租约；租约丢失标记后 `agent.abort()`，不写检查点/事件/结果，只输出不含敏感信息的本地告警。
- 事件：只追加，`(run_id, seq)` 唯一，`appendRunEventTx` 在同一事务内取 `max(seq)+1`。类型：`run.queued`、`message.user`、`run.started`、`run.requeued`、`run.resumed`、`assistant.delta`、`assistant.message`、`tool.started`、`tool.completed`、`usage.recorded`、`run.completed`、`run.failed`、`approval.uncertain`。`run.requeued` payload 至少含 `reason`（`lease_expired` 或 `worker_shutdown`）、`previous_lease_owner`、`previous_attempts`、`checkpoint_step`；`run.resumed` 含 `from_step`、`skipped_completed_tool_calls`、`lease_owner`、`attempts`。
- 检查点：`{version:1, step, messages, completedToolCalls, usage}`；`messages` 为不含 `system` 的 pi-ai `Message[]`（user/assistant/toolResult），`step` 为已完成助手轮次数，`completedToolCalls` 来自 toolResult 消息的 toolCallId。初始检查点只含用户输入消息；每个工具调用完成并产生 toolResult 消息时落库；运行完成时把最终助手消息一并写入。恢复时用已保存 PromptPlan 的 `systemPrompt`、当前注册工具和检查点消息重建 `Agent` 后 `continue()`；transcript 末尾为 toolResult 或 user 才可续跑。同一 `idempotency_key = runId:toolCallId` 的工具调用已有 `completed` 记录时直接回放已存结果，不重复执行。
- PromptPlan：`{version:1, systemRules, projectSummary, availableTools:[{name,description,riskLevel}], recentMessages, systemPrompt, builtAt}`；创建运行时组装并存入 `agent_runs.prompt_plan_json`，`systemPrompt` 汇总规则、项目摘要与工具说明，`recentMessages` 为消息快照（消息本身经检查点传入模型）。
- Worker：`runWorkerOnce({db?, runtime?, config?, env?, owner?, registry?, clock?, shutdownSignal?})` 先 `recoverExpiredRuns(now)`，再认领一个任务并执行完整流程（正常完成/失败/租约丢失/优雅停机重新入队），无任务返回 `idle`。使用 pi-agent-core `Agent`：`streamFn = runtime.streamFn`、`model = runtime.model`、`toolExecution:"sequential"`、`convertToLlm` 默认；`prepareRequest` 计模型请求次数并检查租约，`finishTurn` 预留给无进展/后续扩展，`beforeToolCall` 做租约检查并预留票 12 审批拦截，`afterToolCall` 预留结果审计。预算：`AGENT_MAX_STEPS`（默认 12，按模型请求次数，超限前中止下一次请求）、`AGENT_MAX_TOOL_CALLS`（默认 20）、`AGENT_WALL_TIMEOUT_MS`（默认 120000，定时器触发 `agent.abort()`）、`AGENT_MAX_RUN_TOKENS`（默认 20000，按累计 input+output）、`AGENT_MAX_INPUT_CHARS`（默认 4000）、`AGENT_NO_PROGRESS_THRESHOLD`（默认 3，连续相同工具+参数在副作用前中止）、`AGENT_LEASE_MS`（默认 30000）、`AGENT_HEARTBEAT_MS`（默认 10000，运行期取 `min(heartbeatMs, max(50, floor(leaseMs/2)))`）、`WORKER_POLL_MS`（默认 1000）。环境变量非法/非正数时回落默认值。失败分类：模型错误经 `detectAiErrorKind` 映射 `provider/rate_limit/timeout/invalid_output/cancelled`；预算/无进展/不确定分别 `budget_exceeded`/`no_progress`/`uncertain`。助手回复完成后写一条 `usage_ledger`（prompt/completion tokens、model、provider、costMicros）并累计 `agent_runs` 与检查点 usage；零用量错误回复不写账本。
- 工具注册表：`src/lib/agent/tools/registry.ts` 定义 `ToolDefinition`（`name`、`description`、`riskLevel` 必填、`alwaysRequiresApproval?`、`schema` Zod、`execute`）与 `ToolRegistry`（重复注册/非法风险级别抛错）；`toAgentTools(registry, ctx, hooks)` 用 `z.toJSONSchema` 生成 pi-ai 校验用 JSON Schema，`prepareArguments` 先用 Zod `safeParse`，失败抛统一 JSON 错误结构 `{ok:false,error:{code:"validation_error",message}}`（pi-agent-core 转为工具错误结果）；`execute` 内再以 Zod 校验并返回统一结果 `{ok:true,data}` 或 `{ok:false,error:{code,message}}`（`details` 存同一结构，`content` 为 JSON 文本，错误置 `isError:true`）；执行前检查预算、无进展和租约并置 `dispatching`，执行在事务外，结果提交走 fencing。`get_project_summary`：Zod `{projectId: string min(1)}`，校验 `projectId === ctx.projectId` 且项目真实存在（经 `getProject` 领域服务），返回 `{id,title,status,body,updatedAt}`；越权/不存在返回统一错误，不读其他项目。
- 接口：`POST /api/runs`（`src/app/api/runs/route.ts`）校验 JSON `{projectId, input}`，项目不存在 404、输入非法 400，成功 201 `{runId, jobId, status}`；`GET /api/runs/[id]/events`（`src/app/api/runs/[id]/events/route.ts`）SSE 轮询 250ms、约 15s 心跳注释、支持 `Last-Event-ID`（也接受 `?lastEventId=`），推送 `id: seq`/`event: type`/`data: {seq,type,payload}`；运行结束且事件推完后关闭流，不存在返回 404，客户端断开清理定时器。`src/worker.ts` 加载 `.env`（存在时）、先用 `getModelRuntime()` 校验配置（`ModelConfigError` 输出中文原因退出 1），再循环 `runWorkerOnce`；`SIGTERM/SIGINT` 中止当前模型调用并通过 fenced 写入把运行重新入队（`run.requeued`，`reason:"worker_shutdown"`），清理后退出。
- 安全/解耦：错误消息与事件不写 API Key（沿用 `lib/ai` 脱敏）；`lib/agent` 不 import Next/React；非 Agent 领域模块与客户端组件不引用 `lib/agent`；Worker 未启动或模型配置缺失不影响 `npm run build` 与 04–09 页面/E2E。
- 测试计划：`src/lib/agent/config.test.ts`（默认值与非法值回落）；`state.test.ts`（合法/非法状态转移）；`fencing.test.ts`（租约校验、旧租约写检查点/事件/tool_calls/run 状态/dispatch 标记全部被拒且库无变化）；`store.test.ts`（两连接认领互斥、attempts 递增、心跳续租、租约过期回收与 `run.requeued`/`run.resumed`、`dispatching` → `uncertain` + `approval.uncertain` + `run.failed` 且不写 `run.requeued`、`(run_id,seq)` 唯一）；`worker.test.ts`（临时 SQLite + 假模型：正常完成、工具调用+最终答复、工具校验失败被回传给模型、越权项目拒绝、模型错误分类、墙钟超时、最大步数/工具调用/token 预算、无进展保护、优雅停机重新入队后续跑不重复执行已完成工具、用量落账）；`tools.test.ts`（注册表校验、`get_project_summary` 成功/越权/不存在）；`api.test.ts`（创建运行 201/400/404、SSE 404、事件推送、`Last-Event-ID` 续传与恢复事件）。验证：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test`。

## Comments
- 2026-12-26：路线调整，票号由 05 改为 10；依赖改为票 10；补充 Worker 与模型未接入时的解耦约束。
- 2026-12-26：补充租约 fencing（`lease_owner + attempts`）、旧 Worker 写入保护与恢复事件（`run.requeued` / `run.resumed` / 不确定态 `run.failed`）。
- 2026-12-28：开始实现票 11。按上述实现决策先落库表迁移、状态机/租约 fencing/恢复、工具注册表与 `get_project_summary`、pi-agent-core Worker、创建运行与 SSE 接口、`npm run worker` 入口及测试；`approvals` 表与审批流程留待票 12。
- 2026-12-28：完成并验证票 11。实现摘要：新增迁移 `drizzle/0008_grey_gamma_corps.sql`（`agent_runs` / `agent_jobs` / `agent_run_events` / `tool_calls` / `usage_ledger`）；`src/lib/agent/` 落地 `types/config/db-tx/state/fencing/events/prompt-plan/store/worker` 与 `tools/{registry,get-project-summary}`；`POST /api/runs` 与 `GET /api/runs/[id]/events` SSE；`src/worker.ts`（`npm run worker`，`tsx@4.23.16`）；新增依赖 `@earendil-works/pi-agent-core@1.12.0`。实现补充：新增 `src/package.json` 仅声明 `"type":"module"`，原因是 `tsx` 在无 `"type":"module"` 的包内按 CJS 加载 `src/worker.ts`，会因 `pi-ai`/`pi-agent-core` 仅提供 ESM export 而报 `ERR_PACKAGE_PATH_NOT_EXPORTED`；该文件让 Worker 及依赖链按 ESM 加载（`npm run build` 与 E2E 已验证不受影响）。测试：`src/lib/agent/` 8 个测试文件 43 个测试覆盖配置/状态机/工具注册表/租约 fencing/任务认领互斥/心跳/过期回收/`dispatching` 不确定/Tool 结果回放/Worker 正常完成、工具校验失败、越权项目、模型错误分类、墙钟超时、最大步数/工具调用/token、无进展、租约丢失、优雅停机重跑不重复执行、过期租约恢复、SSE 推送/续传/恢复事件与 404、CLI 缺配置退出。验证结果（2026-12-28）：`npm run typecheck` 通过、`npm run lint` 通过、`npx vitest run` 55 个测试文件 288 个测试通过、`npm run build` 通过、`npx playwright test` 18 个 E2E 通过。未做/已知限制：`approvals` 表、权限矩阵与审批 UI 留待票 12；无对话/审批页面入口（票 12–13）；`npm run worker` 已本机冒烟可用的 `fake` 启动；`SIGTERM/SIGINT` 优雅停机逻辑由 `shutdownSignal` 单测覆盖，但当前 Windows 开发机无法向子进程投递 POSIX 信号触发真实信号处理器，建议在 Linux/容器环境发 `SIGTERM` 手动确认一次；真实 OpenAI 兼容端点冒烟仍为可选手动项。
- 2026-12-28：补记运行时选型对比，见 `docs/adr/0005-agent-runtime-pi-agent-core-vs-pi-durable.md`。结论：维持 `pi-agent-core@1.12.0` + 自建 durable runtime，暂不引入 `@earendil-works/pi-durable@1.12.0`（README 标注 Experimental；其 Harness/Conversation/Entry/Task/Submission/Storage 抽象与票 11 五表契约、fencing、SSE 及票 12 审批状态机存在适配与双状态源成本，且会外包核心故障恢复能力）。明确这是票 11 完成后的补记，当时未做 `pi-durable` spike；重评触发条件与 1 天 spike 验收项已写入 ADR。
