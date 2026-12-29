# ADR 0005：Agent 运行时选型——pi-agent-core + 自建 Durable Runtime（暂不采用 pi-durable）

- 状态：已采纳
- 日期：2026-12-28
- 相关：票据 11（Durable Agent Runtime 与 Worker）、12（权限与审批）、17（可观测性与成本）、18（评测）
- 说明：本 ADR 是票 11 完成后的补记选型对比。票 11 实现时已按 spec 与票据采用 `pi-agent-core` + 自建 durable runtime，当时未单独对 `@earendil-works/pi-durable` 做 spike；本文如实记录现有结论、依据与重评条件，不追溯性宣称当时已完成完整对比验证。

## 背景

票 10 已用 `@earendil-works/pi-ai` 完成模型配置、流式文本/工具调用、错误分类与假模型。票 11 需要在此之上提供：

- SQLite 运行账本与任务队列：`agent_runs`、`agent_jobs`、`agent_run_events`、`tool_calls`、`usage_ledger`；
- `BEGIN IMMEDIATE` 事务认领、`lease_owner + attempts` 租约 fencing、心跳续租；
- 检查点、崩溃恢复、已完成工具调用幂等回放、`dispatching` 结果不确定态；
- 预算/超时/无进展保护、错误分类、用量账本；
- 工具注册表与统一错误结构，以及为票 12 预留的 `beforeToolCall` 审批拦截；
- 事件只追加日志与 SSE（`Last-Event-ID` 断点续传）。

同一生态里存在 `@earendil-works/pi-durable@1.12.0`（README 自述 “Durable conversation, task, and document runtime for Pi”）。需要明确为什么当前不直接采用它。

## 候选方案

### 方案 A（已采用）：`pi-agent-core` + 自建 durable layer

- `pi-ai`：模型提供方、流式事件、faux provider、工具调用协议。
- `pi-agent-core`：单进程 Agent 循环、工具执行、`prepareRequest` / `beforeToolCall` / `afterToolCall` 钩子与事件流。
- `src/lib/agent`：本项目的运行账本、队列、租约 fencing、检查点、幂等、事件流与 Worker；与 Drizzle/SQLite 业务表同库同事务边界。

### 方案 B（暂不采用）：直接使用 `@earendil-works/pi-durable`

2026-12-28 通过 npm 元数据与包 README 核对到的事实：

- 包版本 `1.12.0`，README 首行标注 **Experimental**，并说明 API 可能随版本无预告变化。
- 抽象为 `Harness` / `Session` / `Conversation`（不可变 `entries`）/ `Document`（Chord）/ `Task` / `Submission` / `Signal` / `Task Graph` 与独立 `Storage` 后端（Memory、SQLite、JSONL、Durable Object 等）。
- 它不是建立在 `pi-agent-core` 之上的薄层：README 说明其基于 `pi-ai` 与 `@earendil-works/chord`，自带生成/工具/压缩等内置任务与状态文档。
- npm 元数据列出依赖 `@earendil-works/chord`、`pi-ai`、`pi-schema`、`pi-codemode`、`pi-telemetry`、`pi-images`、`photon`、`diff`，解包体积约 5 MB。

## 决策

**保持方案 A：`pi-agent-core` + 自建 durable runtime；暂不将 `@earendil-works/pi-durable` 引入依赖。**

## 理由

1. **与既定数据契约和验收强绑定**
   票 11 的表结构、`attempts` fencing、`tool_calls.idempotency_key`、`(run_id, seq)` 事件流与 SSE 是 spec 和测试明确要求的。`pi-durable` 的抽象是 `Conversation/Entry/Task/Submission` 和自己的 Storage；直接替换意味着重写 spec/票据，或叠加投影适配层，形成两套状态源并增加一致性风险。

2. **票 12 人工审批需要精确控制副作用边界**
   后续 `approvals` 表、`Explore/Ask/Auto` 权限矩阵、`beforeToolCall` 拦截、`dispatching` 抢占与 `uncertain` 不自动重试，需要在同一 SQLite 事务与 fencing 语义下衔接。自建 runtime 可以直接把审批、工具调用、运行状态和恢复事件放在同一套受控写入路径里；采用 `pi-durable` 则需要重新理解并验证其 task/hook/signal 语义能否满足同样的恢复边界。

3. **降低实验性 API 与依赖面风险**
   `pi-durable` 明确标注 Experimental，且其事件、任务、文档与存储抽象比当前单用户本地工作台所需复杂得多（sleep/signal/task graph/Durable Object/compaction 等目前用不上）。新增一组实验性依赖会扩大升级和兼容面，却不能替代票 11 已验收的核心语义。

4. **测试可控性与作品集目标**
   自建层可以围绕不变量做故障注入测试：两连接认领互斥、旧租约写入全部被拒、过期回收、`dispatching` 不确定、优雅停机后不重复执行已完成工具。对求职作品集而言，租约 fencing、崩溃恢复、幂等回放和 SSE 断点续传本身就是核心能力证明；直接使用完整 harness 会把这些能力变成框架调用，难以讲清和验证内部不变量。

5. **复用边界清晰，不是重造整个框架**
   方案 A 没有重写模型接入、流式事件或 Agent 工具循环：这些继续复用 pi-ai 与 pi-agent-core；自建部分只覆盖工作台业务需要的持久化与调度层（状态机、fencing、恢复、事件、账本、预算），规模与职责可控。

## 代价与风险

- 自建层需要自己维护与测试（当前约千行 runtime 代码与 8 个测试文件），必须持续通过故障注入测试证明恢复与 fencing 不变量。
- 相比 `pi-durable`，当前不提供通用的持久化睡眠/外部信号/任务图/子 Agent/多种存储后端/内置会话压缩等能力；若后续票 13+ 需要这些能力，可能需要补实现或重新评估。
- 未做真实 `pi-durable` 集成 spike，因此对「接入现有 Drizzle 业务库与 SSE 投影的实际成本」只有基于文档与公开元数据的判断，没有代码级基准。

## 何时重新评估

出现以下任一情况时，另开分支做 1 天以内的 spike 并更新本 ADR：

- 需要长时休眠唤醒、外部事件（webhook/人工审批）信号、复杂任务图或多 Agent 协作；
- `pi-durable` 稳定为非 Experimental 且 API 兼容承诺明确；
- 需要 Durable Object/多存储后端/横向多实例，而 SQLite 单 Worker 约束不再适用；
- 自建 runtime 的维护成本明显超过业务收益。

Spike 验收项：能否在现有 SQLite/Drizzle 迁移体系内共存、是否产生双状态源、能否保留 `dispatching → uncertain` 与审批原子性、SSE 事件/成本账本是否可完整投影、现有票 11 故障测试能否通过。

## 影响

- 当前依赖与 schema 不变：继续使用 `@earendil-works/pi-agent-core@1.12.0` 与 `@earendil-works/pi-ai@1.12.0`，不新增 `pi-durable` 及其传递依赖。
- 票 12 直接在现有 `beforeToolCall` / `tool_calls.dispatching` / `fencing` 上扩展审批状态，不改变运行时选型。
- 若未来重评并切换，应先更新 spec、票据、架构文档与迁移方案，再引入依赖。
