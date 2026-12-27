# 11: Durable Agent Runtime 与 Worker

**What to build:** 建立 SQLite 支撑的持久化 Agent 运行时：运行账本、事件流、任务队列、租约与心跳、检查点、崩溃恢复、幂等工具调用、预算/步数/超时限制；独立 Worker 进程（`npm run worker`）用 pi-agent-core 驱动单一主 Agent 工具循环；提供创建运行与 SSE 事件流接口。用一个只读示例工具打通完整链路并用假模型测试。

**Blocked by:** 10 模型提供方与模型设置（复用 pi-ai）

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`agent_runs`、`agent_run_events`、`tool_calls`、`agent_jobs`、`usage_ledger`，字段满足 spec「Agent 运行时」定义；`(run_id, seq)` 唯一、`tool_calls.idempotency_key` 唯一、外键按运行级联；`agent_jobs.attempts` 在每次成功认领时递增，并与 `lease_owner` 一起作为租约 fencing token
- [ ] 运行状态机可用：`queued → running → done | failed`（`waiting_approval`/`paused` 在票 12 接入，但状态枚举与检查点结构先预留）；状态只能按允许的转移变化
- [ ] 任务领取互斥：Worker 在 `BEGIN IMMEDIATE` 事务中认领 `agent_jobs` 并写租约（`lease_owner`、`lease_expires_at`）；两个 Worker 并发认领同一任务只有一个成功（测试覆盖）
- [ ] 心跳续租；租约过期的 `running` 运行被回收重新入队并保留检查点；Worker 重启后能继续未完成运行且**不重复执行已完成的工具调用**（测试覆盖）
- [ ] **租约 fencing**：`agent_jobs.attempts` 每次成功认领时 +1，与 `lease_owner` 一起作为单调递增的 fencing token（租约代次）。Worker 的所有受租约保护写入——心跳、run 状态/检查点更新、事件追加、`tool_calls` 创建/更新/完成、审批 `dispatching` 抢占及恢复回收——必须在同一事务内先校验 `agent_jobs.id = ? AND status = 'running' AND lease_owner = ? AND attempts = ?`，影响行数必须为 1；校验失败（0 行）意味着租约已丢失：旧 Worker 必须立即停止推进，不得写入检查点、事件、工具结果或审批状态，只记录不含敏感信息的本地告警
- [ ] 租约丢失保护：心跳条件更新影响 0 行即视为租约丢失；Worker 在每次模型调用前、工具调用前、写入 dispatch 标记前及提交工具结果前必须确认租约仍有效；失效则放弃执行，避免旧 Worker 与接管 Worker 双写
- [ ] **恢复事件**（追加到 `agent_run_events`，与对应状态变更同事务，遵循 `(run_id, seq)` 唯一）：
  - `run.requeued`：租约过期回收且无 `dispatching` 副作用时写入；payload 至少包含 `reason: "lease_expired"`、`previous_lease_owner`、`previous_attempts`、`checkpoint_step`
  - `run.resumed`：Worker 认领一个存在检查点的运行并准备从检查点恢复时写入；payload 至少包含 `from_step`、`skipped_completed_tool_calls`、`lease_owner`、`attempts`
  - 恢复路径中检测到 `dispatching` 的审批/工具调用时，写 `approval.uncertain`（票 12）与 `run.failed`（`error_kind = "uncertain"`），不得写 `run.requeued`
- [ ] 恢复与 fencing 测试：模拟租约过期 → 断言 job/run 回到 queued、写 `run.requeued` 且 `seq` 唯一；新 Worker 认领后写 `run.resumed` 并从检查点继续；旧 Worker（旧 `lease_owner`/`attempts`）尝试写检查点、事件、工具结果与 dispatch 标记均被拒绝且数据库无变化；SSE 断线重连后能收到恢复事件
- [ ] 检查点：每完成一次工具调用落库（消息历史、已完成调用、用量、步数）；恢复时从检查点继续
- [ ] 事件只追加，`seq` 单调递增；SSE 接口 `GET /api/runs/[id]/events` 按 `seq` 轮询推送并支持 `Last-Event-ID` 断点续传；不存在的运行返回 404（测试覆盖）
- [ ] 创建运行接口（server action 或 `POST /api/runs`）：为指定内容项目提交输入创建 `agent_runs` + `agent_jobs`，返回 runId；初始消息落库
- [ ] Worker 使用 pi-agent-core 的 Agent 循环（`beforeToolCall`/`afterToolCall` 钩子预留票 12 的审批拦截），通过票 10 的 `lib/ai` 获取 pi-ai 模型/`streamFn`；工具注册表含参数校验（Zod）与统一错误结构，首个只读工具 `get_project_summary`（只能读运行上下文指定的、真实存在的项目）；业务工具在票 15 接入
- [ ] 预算与保护：最大步数、最大工具调用数、墙钟超时、单次运行 token 上限（环境变量可配，默认值合理）；无进展保护（连续重复相同工具+参数时中止）；错误分类写入运行记录并发出 `run.failed` 事件
- [ ] 用量写入 `usage_ledger`（prompt/completion tokens、模型、提供方、run_id）
- [ ] 测试用临时 SQLite + 票 10 的假模型 + 可控时钟驱动（提交运行 → 推进 Worker → 读事件/状态）：正常完成、工具校验失败、模型错误、超时、崩溃恢复不重复执行、并发认领互斥、SSE 续传
- [ ] `npm run worker` 脚本可独立启动，支持 `SIGTERM` 优雅退出（释放租约或完成当前步骤）；`openai-compatible` 配置缺失时输出明确中文错误并退出，不拖垮 Web；`typecheck`、`lint`、`build`、Vitest 通过
- [ ] 解耦约束：`src/lib/agent/` 与 Worker 不被 `content`、`assets`、`publish`、`traffic`、`report` 等领域模块导入；Worker 未启动或模型配置缺失时，`npm run build` 与 04–09 页面/E2E 不受影响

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

## Comments
- 2026-12-26：路线调整，票号由 05 改为 10；依赖改为票 10；补充 Worker 与模型未接入时的解耦约束。
- 2026-12-26：补充租约 fencing（`lease_owner + attempts`）、旧 Worker 写入保护与恢复事件（`run.requeued` / `run.resumed` / 不确定态 `run.failed`）。
