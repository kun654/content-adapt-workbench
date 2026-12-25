# 05: Durable Agent Runtime 与 Worker

**What to build:** 建立 SQLite 支撑的持久化 Agent 运行时：运行账本、事件流、任务队列、租约与心跳、检查点、崩溃恢复、幂等工具调用、预算/步数/超时限制；独立 Worker 进程（`npm run worker`）用 pi-agent-core 驱动单一主 Agent 工具循环；提供创建运行与 SSE 事件流接口。用一个只读示例工具打通完整链路并用假模型测试。

**Blocked by:** 04 模型提供方抽象与模型设置

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`agent_runs`、`agent_run_events`、`tool_calls`、`agent_jobs`、`usage_ledger`，字段满足 spec「Agent 运行时」定义；`(run_id, seq)` 唯一、`tool_calls.idempotency_key` 唯一、外键按用户/运行级联
- [ ] 运行状态机可用：`queued → running → done | failed`（`waiting_approval`/`paused` 在 06 接入，但状态枚举与检查点结构先预留）；状态只能按允许的转移变化
- [ ] 任务领取互斥：Worker 在 `BEGIN IMMEDIATE` 事务中认领 `agent_jobs` 并写租约（`lease_owner`、`lease_expires_at`）；两个 Worker 并发认领同一任务只有一个成功（测试覆盖）
- [ ] 心跳续租；租约过期的 `running` 运行被回收重新入队并保留检查点；Worker 重启后能继续未完成运行且**不重复执行已完成的工具调用**（测试覆盖）
- [ ] 检查点：每完成一次工具调用落库（消息历史、已完成调用、用量、步数）；恢复时从检查点继续
- [ ] 事件只追加，`seq` 单调递增；SSE 接口 `GET /api/runs/[id]/events` 按 `seq` 轮询推送并支持 `Last-Event-ID` 断点续传；非本人运行返回 403/404（测试覆盖）
- [ ] 创建运行接口（server action 或 `POST /api/runs`）：登录用户为自有内容项目提交输入创建 `agent_runs` + `agent_jobs`，返回 runId；初始消息落库
- [ ] Worker 使用 pi-agent-core 的 Agent 循环（`beforeToolCall`/`afterToolCall` 钩子预留 06 的审批拦截），接入 04 的提供方；工具注册表含参数校验（Zod）与统一错误结构，首个只读工具 `get_project_summary`（只能读当前运行上下文用户的项目）
- [ ] 预算与保护：最大步数、最大工具调用数、墙钟超时、单次运行 token 上限（环境变量可配，默认值合理）；无进展保护（连续重复相同工具+参数时中止）；错误分类写入运行记录并发出 `run.failed` 事件
- [ ] 用量写入 `usage_ledger`（prompt/completion tokens、模型、提供方、run_id、user_id）
- [ ] 测试用临时 SQLite + 假提供方 + 可控时钟驱动（提交运行 → 推进 Worker → 读事件/状态）：正常完成、工具校验失败、模型错误、超时、崩溃恢复不重复执行、并发认领互斥、SSE 续传
- [ ] `npm run worker` 脚本可独立启动，支持 `SIGTERM` 优雅退出（释放租约或完成当前步骤）；`typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 运行时模块放 `src/lib/agent/`（`runtime`、`worker`、`events`、`tools`、`prompt-plan`）；Worker 入口 `src/worker.ts`。
- PromptPlan 本票先组装：系统规则 + 项目状态摘要 + 可用工具清单 + 近期消息，并随运行快照保存；技能与记忆注入在 08/13 接入。
- SQLite 每次操作同步执行，避免在事务中 `await`；需要长事务时使用 `db.transaction(...)`。
- SSE 端点用 ReadableStream 轮询数据库并心跳保活；客户端断开时停止轮询。
- 不引入 Redis / 外部队列 / 多 worker 实例假设；`lease_owner` 用 `hostname:pid:随机后缀`。

## Comments
