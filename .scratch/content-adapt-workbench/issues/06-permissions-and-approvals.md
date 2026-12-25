# 06: 权限模式与人工审批（HITL）

**What to build:** 在运行时中加入 Explore / Ask / Auto 三种权限模式与工具风险分级（read / draft / write / irreversible / external）；高风险工具调用在执行前暂停运行、写入审批记录，用户批准后恢复执行、拒绝后把拒绝结果回传给 Agent；全部操作可审计且跨用户拒绝。

**Blocked by:** 05 Durable Agent Runtime 与 Worker

**Status:** 可交给AI

## 验收标准

- [ ] 运行记录保存权限模式；工具定义声明风险级别，注册表在注册时要求显式给出
- [ ] 权限矩阵实现并有表驱动测试：
  - `Explore`：仅 `read` 放行；`draft`/`write`/`irreversible`/`external` 一律拒绝（不是进入审批，直接返回拒绝原因）
  - `Ask`：`read`/`draft` 自动放行；`write`/`external`/`irreversible` 进入审批
  - `Auto`：`read`/`draft`/`write` 自动放行；`external`/`irreversible` 仍进入审批
- [ ] 需要审批时：不执行工具；写入 `approvals`（pending，含 run_id、tool_call_id、user_id、工具名、参数、风险级别）与 `approval.requested` 事件；运行进入 `waiting_approval` 并释放/保持租约（不阻塞 Worker 轮询其他任务）
- [ ] 批准：仅归属用户可批准；状态改为 approved，运行恢复 `running` 并执行原工具调用（结果记入同一次工具调用与检查点）；拒绝：状态 rejected，工具调用标记 rejected，将「用户拒绝，原因/备注」作为工具结果返回给 Agent，继续循环让 Agent 调整或结束
- [ ] 批准/拒绝接口与校验：非本人或不存在返回 404/403；已处理过的审批不可重复处理（幂等/冲突处理）；对已取消运行的审批拒绝处理
- [ ] 审批超过 24 小时未处理自动过期（Worker 清理或读取时判定），运行以明确原因失败/取消；用户停止运行会取消 pending 审批
- [ ] 审批操作写事件并可审计；`tool_calls` 记录风险级别与状态
- [ ] 测试（临时 SQLite + 假提供方）：Ask 模式下 write 工具暂停 → 批准后执行且只执行一次；拒绝后 Agent 收到拒绝结果并按假提供方脚本结束；Explore 直接拦截；Auto 对 write 放行、对 irreversible 仍需审批；跨用户审批被拒；恢复后不重复执行
- [ ] 提供最小运行状态/审批查询服务供 07 的 UI 调用；`typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 审批门放在 `beforeToolCall` 钩子：命中拦截时抛出/返回运行时约定的暂停信号，由运行时持久化并结束本轮；批准后 Worker 从检查点恢复并直接执行已批准的调用。
- `approvals` 与 `tool_calls` 一一对应；审批结果与工具结果均带时间戳。
- 本票不做完整侧边栏 UI（见 07），但需提供审批所需的读取/批准/拒绝 server action 或 API。

## Comments
