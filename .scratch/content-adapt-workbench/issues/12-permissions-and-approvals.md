# 12: 权限模式与人工审批（HITL）

**What to build:** 在运行时中加入 Explore / Ask / Auto 三种权限模式与工具风险分级（read / draft / write / irreversible / external）；高风险工具调用在执行前暂停运行、写入审批记录与不可变调用快照；用户批准后经单赢家 dispatch 恢复执行，拒绝后把拒绝结果回传给 Agent；已发出但结果未落库记为 `uncertain` 且不自动重试；全部操作可审计。

**Blocked by:** 11 Durable Agent Runtime 与 Worker

**Status:** 可交给AI

## 验收标准

- [ ] 运行记录保存权限模式；工具定义声明风险级别，注册表在注册时要求显式给出；工具可声明 `alwaysRequiresApproval`（用于 `update_style_preferences`），声明后无论 Ask/Auto 都进入审批
- [ ] 权限矩阵实现并有表驱动测试：
  - `Explore`：仅 `read` 放行；`draft`/`write`/`irreversible`/`external` 一律拒绝（不是进入审批，直接返回拒绝原因）
  - `Ask`：`read`/`draft` 自动放行；`write`/`external`/`irreversible` 进入审批
  - `Auto`：`read`/`draft`/`write` 自动放行；`external`/`irreversible` 仍进入审批；声明 `alwaysRequiresApproval` 的 `write` 工具（如修改显式风格偏好）进入审批
- [ ] 需要审批时：不执行工具；先完成参数 Zod 校验；写入 `approvals`（pending，含 run_id、tool_call_id、工具名、已校验参数的规范化 JSON 快照、风险级别、工具定义指纹（名称+风险级别+参数 schema 的哈希）、`expires_at` = 24 小时后）与 `approval.requested` 事件；运行进入 `waiting_approval` 并释放/保持租约（不阻塞 Worker 轮询其他任务）
- [ ] 审批绑定不可变快照：恢复执行只使用审批时保存的工具名、参数、风险级别与定义指纹，不重新向模型取参数；dispatch 前若工具已不存在或定义指纹变化，拒绝 dispatch、审批置 `cancelled`，运行以明确原因失败，要求作为新调用重新审批；本票不支持修改参数后复用旧审批
- [ ] 审批状态机：`pending → approved → dispatching → completed`，`pending → rejected | expired | cancelled`，`approved → cancelled`（仅未写 dispatch 标记时），`dispatching → uncertain`；`completed` 表示工具已返回并落库结果（无论业务成功或错误）；除 `pending` 外任何状态不能回到 `pending`，终态不可再迁移
- [ ] 批准：仅 `pending`、未过期且运行仍为 `waiting_approval` 的审批可处理；状态改为 `approved`，运行恢复 `running`；Worker 在副作用前校验当前 job 租约 fencing（票 11：`lease_owner + attempts`），再用持久化条件更新抢占 dispatch 标记（只有 `approved` 且未标记的审批能成功），赢得标记后才执行快照中的调用；工具结果、检查点与 `completed` 同事务落库（提交前再次校验租约）；拒绝：状态 `rejected`，工具调用标记 `rejected`，将「用户拒绝，原因/备注」作为工具结果返回给 Agent，继续循环让 Agent 调整或结束
- [ ] 取消竞态：用户停止运行会取消 `pending` 审批以及尚未写入 dispatch 标记的 `approved` 审批；取消与批准/过期并发时由带状态条件的更新决定唯一赢家；dispatch 标记写入前取消成功则该调用永不执行，标记写入后取消不再阻止执行、结果照常记录
- [ ] 结果不确定：dispatch 标记写入后、结果落库前 Worker 崩溃或租约过期，恢复时**不重新执行**该调用；审批与工具调用标记 `uncertain`，运行以明确原因失败，同事务追加 `approval.uncertain`（payload 含 approval_id、tool_call_id、tool_name、提示「结果不确定，请人工核对」）与 `run.failed`（`error_kind = "uncertain"`）事件，不写 `run.requeued`；查询接口给出「结果不确定，请人工核对」；用户只能核对后发起新调用，不能重放旧审批
- [ ] 审批恢复与 fencing：
  - 抢占 `approved → dispatching` 前必须通过租约 fencing；校验失败则不得写 dispatch 标记、不得执行工具（旧 Worker 放弃执行，由接管 Worker 恢复处理）
  - 工具执行在事务外；提交结果、检查点与 `completed` 前再次校验租约，失配时旧 Worker 不得落库任何结果
  - `approved` 尚未 dispatch 时租约过期：按票 11 回收并写 `run.requeued`，新 Worker 写 `run.resumed` 后重新校验工具存在、定义指纹与 `expires_at`，通过后按快照抢占 dispatch 并只执行一次；校验失败则审批 `cancelled`、run `failed`
  - `dispatching` 时租约过期/崩溃：恢复回收直接走 `uncertain` 分支（`approval.uncertain` + `run.failed`），不重新入队、不重复执行；旧 Worker 若稍后恢复并尝试提交结果，必须被 fencing 拒绝
- [ ] 过期：以落库的 `expires_at` 为准，批准/拒绝在事务内判断是否过期，不依赖清理任务；过期后不可处理，运行以明确原因失败/取消。批准/拒绝接口：不存在返回 404；重复批准/拒绝、对已处理/已过期/已取消/`uncertain` 的审批操作返回冲突且无副作用
- [ ] 审批决定、dispatch、完成、取消、`uncertain` 均带时间戳并可审计；`tool_calls` 记录风险级别、状态（含 `rejected`/`uncertain`）与 `idempotency_key`
- [ ] 测试（临时 SQLite + 假提供方 + 可注入崩溃点的假工具）：Ask 模式下 write 工具暂停 → 批准后只执行一次；拒绝后 Agent 收到拒绝结果并按假提供方脚本结束；Explore 直接拦截；Auto 对 write 放行、对 irreversible 仍需审批；声明 `alwaysRequiresApproval` 的 write 工具在 Ask 与 Auto 都进入审批、Explore 拒绝；重复批准/重复投递只有一个生效且工具仅执行一次；过期或已取消的审批不能批准且不执行；定义指纹变化时拒绝执行；恢复时使用审批快照中的原参数；dispatch 前崩溃恢复后最多执行一次；dispatch 标记后或副作用后崩溃不自动重试，标记 `uncertain` 并停止；取消与批准并发只有一个赢家
- [ ] 审批 fencing 与恢复测试：模拟租约过期后新 Worker 接管（`attempts` +1）——旧 Worker 写 dispatch 标记、工具结果、检查点、审批状态或事件均被 fencing 拒绝且数据库无变化；dispatch 前租约过期恢复后只执行一次并产生 `run.requeued` + `run.resumed`；dispatch 后租约过期恢复产生 `approval.uncertain` + `run.failed(error_kind="uncertain")`，不重新入队、不重复执行工具
- [ ] 提供最小运行状态/审批查询服务供 12 的 UI 调用（含 pending / approved / rejected / expired / cancelled / uncertain）；`typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 审批门放在 `beforeToolCall` 钩子：命中拦截时抛出/返回运行时约定的暂停信号，由运行时持久化并结束本轮；批准后 Worker 从检查点恢复。`beforeToolCall` 在权限模式判定后额外检查工具定义的 `alwaysRequiresApproval`，命中时走同一审批流程（审批快照、指纹、状态机与 fencing 不变）。
- 所有状态迁移与 dispatch 抢占用带条件的 `UPDATE`（影响行数必须为 1）在事务内完成；dispatch 标记与工具执行分开，**不要在持有事务时调用工具**。工具结果、检查点与 `completed` 同步落库，保证「有结果 = 已完成」。
- `uncertain` 是对「副作用可能已经发生」的诚实记录，不自动补偿、不自动重试；不要为了消掉它而放宽 dispatch 条件。
- 审批的 Worker 侧写入（抢占 dispatch、提交 `completed`、置 `uncertain`）必须与票 11 的租约 fencing 一致：在同一事务内校验 `agent_jobs.status = 'running' AND lease_owner = ? AND attempts = ?`；Web 侧的批准/拒绝/取消不做 job 租约校验，但必须用审批状态条件更新保证唯一赢家。
- 恢复事件：`approval.uncertain` 由恢复回收在把 `dispatching` 置 `uncertain` 时追加，与 `run.failed` 同事务；事件只追加，`seq` 递增；旧 Worker 被 fencing 拒绝时不写事件。
- `approvals` 与 `tool_calls` 一一对应；审批结果、dispatch、完成时间与工具结果均带时间戳。
- 本票不做完整侧边栏 UI（见 13），但需提供审批所需的读取/批准/拒绝 server action 或 API。

## Comments
- 2026-12-26：路线调整，票号由 06 改为 11；依赖与侧边栏引用同步更新。
- 2026-12-26：补充不可变审批快照、单赢家 dispatch、`uncertain` 不自动重试、取消竞态与崩溃测试（参考 OpenDot 审批设计）。
- 2026-12-26：补充审批侧租约 fencing、dispatch 前/后租约过期恢复语义与 `approval.uncertain` 恢复事件。
- 2026-12-26：增加 `alwaysRequiresApproval` 工具标记：修改显式风格偏好的工具在 Ask/Auto 均需用户审批，Explore 拒绝（票 14）。
