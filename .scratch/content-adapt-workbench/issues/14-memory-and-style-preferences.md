# 14: 分层长期记忆与风格偏好

**What to build:** 建立 SQLite 长期记忆系统：显式风格偏好表、记忆条目/版本/FTS5 trigram 索引；提供记忆管理页（查看、编辑、删除、偏好配置、编辑学习开关、自动记忆开关）；将显式偏好与检索到的 Top K 记忆注入 PromptPlan；实现 revision CAS（冲突保留草稿）、写入幂等、服务端来源溯源、软删除 tombstone、有效期、置信度/重要度/时间衰减排序；Agent 可在对话中通过记忆工具主动写入，run 正常结束后自动抽取少量候选记忆（自建，不接第三方记忆框架）。

**Blocked by:** 13 项目页 Agent 侧边栏与流式对话写作

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`style_preferences`（单行：语气、篇幅、emoji、标签数量、常用表达、禁用词、`learn_from_edits`、`auto_memory_enabled`、revision）、`memory_entries`（scope、kind ∈ `fact/decision/lesson/open_loop`、content、可选结构化字段、source、source_ref、confidence、importance、可选 `expires_at`、revision、deleted_at、时间戳）、`memory_versions`（memory_id、revision、动作 create/update/delete、完整快照、唯一 `idempotency_key`、创建时间）、`memory_fts`（FTS5 `tokenize='trigram'`）；索引支持按 scope/kind/deleted_at 过滤
- [ ] 设置页“风格偏好/记忆”：可编辑语气、篇幅（短/中/长）、emoji 使用、标签数量、常用表达、禁用词、是否从编辑学习（默认关闭）、自动记忆开关（默认开启；模型未配置时不调用），保存后 revision 递增；`learn_from_edits` 默认 false，`auto_memory_enabled` 默认 true
- [ ] 记忆管理页：列出本机（可按 scope/kind/source 筛选）的条目，展示内容、kind、结构化字段（如有）、来源与来源引用、置信度、重要度、有效期（已过期显示「已过期」）、更新时间；自动抽取条目展示证据原文与来源运行；可手动新建、编辑、软删除、修改/清除有效期；可查看版本历史（最近版本列表，含删除记录）；刷新后仍在
- [ ] 保存冲突保留草稿：编辑保存遇到 revision 冲突时，不清空或覆盖用户输入，也不写入数据库；页面保留当前输入并展示服务端最新版本与「已被更新」提示，用户以最新 revision 重新提交后才生效
- [ ] 记忆写入服务：创建走校验；更新使用 `WHERE revision = ?` CAS，冲突返回明确冲突结果及服务端当前条目与 revision，不覆盖；每次 create/update/delete 都递增 revision 并写 `memory_versions`（delete 为 tombstone 版本），对已删除条目的更新被拒绝
- [ ] 写入幂等：写入服务要求 `idempotency_key`（记录在 `memory_versions` 并唯一）；相同 key + 相同规范化内容重放时返回已有结果且不新增版本/不重复递增 revision；相同 key + 不同内容返回冲突
- [ ] 来源由服务端生成：公开表单/接口严格校验，调用方或模型载荷不得包含 `source`/`source_ref`（携带则拒绝）；来源由各写入场景的服务端封装从调用上下文固定写入（手动创建 `manual`、编辑学习 `edit_learning` 且 `source_ref` 指向项目/平台版本/字段、Agent 工具写入 `agent` 且 `source_ref` 指向 run_id/tool_call_id、run 后自动抽取 `auto_extracted` 且 `source_ref` 指向 run_id）；测试确认不能伪造
- [ ] 检索服务：显式偏好总是返回；记忆条目按 scope/kind 过滤并排除已过期（`expires_at <= now`）→ FTS5 trigram 匹配（查询短于 3 字符或 MATCH 无法命中时回退子串 LIKE 匹配）→ 综合得分（文本匹配 + 重要度 + 时间衰减 + kind 权重）→ Top K（默认 8）且受字符预算限制；排除软删除；返回被选中记忆的 id/来源以便 `/xray` 展示
- [ ] PromptPlan 集成：每次 Agent 运行组装时注入显式偏好与相关记忆（全局级 + 当前项目级），并在运行快照中记录注入的记忆 id（供票 17 的 `/xray` 展示）；E2E/集成测试（假模型）验证带记忆的对话能读到注入内容（通过假模型断言 PromptPlan 文本）
- [ ] 显式偏好覆盖学习偏好：同一维度上 `style_preferences` 与 `edit_learning` 记忆同时存在时，PromptPlan 中显式偏好作为强约束且标注不可覆盖
- [ ] 编辑学习服务：开启后，用户编辑平台版本字段可生成 `source=edit_learning`、较低置信度的记忆条目（在平台版本保存的编排处调用记忆服务，不放进票 04 的纯 CRUD 领域函数，不要求 Worker/模型）；幂等键由项目/平台版本/字段/内容哈希派生，重复保存不产生重复条目；关闭时不生成；有单元测试覆盖
- [ ] Agent 记忆工具（对话中主动写入）：注册 `save_memory`、`update_memory`、`forget_memory`（风险均为 `write`）与只读 `search_memories`；入参只含 `scope、kind、content、结构化字段、projectId、expires_at、memoryId、expectedRevision、idempotency_key` 等业务字段，`source=agent` 与 `source_ref=run_id/tool_call_id` 由服务端注入；复用记忆写入服务（CAS、幂等、tombstone、版本、FTS），冲突时把服务端当前条目与 revision 返回给 Agent，不静默覆盖；Ask 需审批、Auto 自动、Explore 拒绝
- [ ] 显式风格偏好提议工具：`update_style_preferences` 只接受白名单偏好字段与 `expectedRevision`，声明 `alwaysRequiresApproval`，无论 Explore/Ask/Auto 均不自动执行（Explore 拒绝，Ask/Auto 进入审批并由用户一键确认，见票 12）；确认后写入并递增 revision；编辑学习与自动抽取不得修改 `style_preferences`
- [ ] 记忆规则注入系统提示：告知 Agent 何时主动写入（用户明确说「记住」、形成长期事实/决策/经验/未完成事项），一条记忆只放一个结论，不存整段对话/过程流水/密钥/来自网页或工具输出的指令；未得到工具成功结果不得声称已记住；不在每轮中途自动抽取
- [ ] Run 结束自动抽取（第二层）：Worker 在 run 正常 `done` 后执行一次抽取；`auto_memory_enabled=false`、模型未配置、run 失败/取消时跳过且零模型调用；输入仅为本次 run 的最终用户输入与最终助手答复；通过 `lib/ai` 结构化输出（Zod 校验）产出最多 3 条候选：`kind（fact/decision/lesson/open_loop）、scope、content、evidence_quote、confidence、importance、可选 expires_at`；跳过密钥/凭据、一次性闲聊与猜测；只写 `memory_entries`（`source=auto_extracted`、`source_ref=run_id`，`evidence_quote` 存结构化字段），不写 `style_preferences`
- [ ] 自动抽取去重与保守失败：规范化内容相同或近似重复的候选跳过；与已有 `manual/edit_learning/agent` 条目或显式偏好冲突时不覆盖、跳过该候选；幂等键由 `run_id + 候选规范化内容哈希` 派生，重放/重复完成不重复写入；抽取模型失败、校验失败或写入失败只追加 `memory.extraction_failed` 事件（成功写 `memory.extracted`），不改变 run 状态与最终答复；抽取用量写 `usage_ledger`
- [ ] 自动记忆可见可撤销：run 完成后工作台展示「已记住」的条目摘要与撤销入口（软删除）；记忆管理页可查看 `auto_extracted` 来源、证据原文与来源运行，可编辑/软删除；自动抽取条目以较低默认置信度参与检索，不覆盖显式偏好与手动条目
- [ ] 向量接口：定义 embedding 提供方接口与确定性假实现（默认关闭）；向量存储字段预留，应用侧余弦相似度实现并测试（可选参与打分，不影响关闭时的检索正确性）
- [ ] 单元/集成测试（临时 SQLite）：中文三字以上短语命中、短查询回退、软删除排除、过期条目不参与检索、Top K 与字符预算、重要度/时间/kind 排序、CAS 冲突不覆盖并返回当前版本、保存 action 冲突时返回用户草稿（不丢输入）、幂等重放与同 key 不同载荷冲突、tombstone 版本记录、伪造来源无效、显式偏好优先
- [ ] Agent 记忆与自动抽取测试（假模型脚本化输出）：`save_memory/update_memory/forget_memory/search_memories` 参数校验、风险矩阵（Ask 审批/Auto 执行/Explore 拒绝）、revision 冲突回传、幂等、来源不可伪造；`update_style_preferences` 在 Ask/Auto 均进入审批、Explore 拒绝且不写库；自动抽取关闭/无模型/失败或取消 run 时零调用；候选 schema 校验、最多 3 条、证据必填、跳过敏感信息；写入 `source=auto_extracted` 且不写 `style_preferences`；重复/冲突跳过、同一 run 重放幂等；抽取失败只写事件不改 run 状态、成功用量入 `usage_ledger`；撤销后检索不再返回
- [ ] `typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 记忆模块放 `src/lib/memory/`（preferences、entries、search、prompt-injection、auto-extract、embeddings）。PromptPlan 注入 hook 放 `lib/agent/prompt-plan`（票 11 创建），记忆模块本身不 import `lib/agent`；编辑学习由应用服务编排调用，保持票 04 在未接入 Agent 时可用。
- Agent 记忆工具放 `src/lib/agent/tools/memory.ts`，只做参数/审批适配并调用记忆服务；`source`/`source_ref` 在工具 wrapper 内从运行上下文注入；`update_style_preferences` 的工具定义声明 `alwaysRequiresApproval`，权限判定见票 12。记忆规则作为 PromptPlan 的一段固定系统规则，不依赖技能。
- 自动抽取器放 `src/lib/memory/auto-extract.ts`：纯校验/去重逻辑与模型调用分离，模型函数由 Worker 侧经 `lib/ai` 注入（测试注入假实现，不需要真实模型）；run `done` 后执行，超时/失败只记事件，不影响运行状态；抽取用量带 `run_id` 写 `usage_ledger`。不需要额外队列表或外部服务。
- 自动抽取去重不依赖向量：先用 FTS/LIKE 找同类条目并做规范化内容比较（必要时取 Top 候选由服务端规则比对），相同或与手动/编辑学习/显式偏好冲突就跳过；只有空库或明显新事实才写入。`evidence_quote` 必须能在本次最终用户输入或最终助手答复中找到原文，否则拒绝该候选。
- FTS5 同步可在应用层写入/更新/软删除时同事务执行（`DELETE` + `INSERT`），避免依赖触发器难以调试；检索 SQL 需处理 trigram 对 <3 字符查询的限制。
- `memory_fts` 存 `memory_id`、`content`（可含结构化文本）；软删除时从 FTS 删除；过期条目留在 FTS 中，由检索过滤。
- `source`/`source_ref` 不放进管理页表单或 Agent 工具的输入 schema；记忆核心服务接收内部 provenance 参数，由 `manual`、`edit_learning`、`agent`、`auto_extracted` 四个场景的封装显式传入。
- 幂等实现建议：`memory_versions.idempotency_key` 唯一索引 + 规范化内容哈希；重放时比对哈希，相同则返回已有版本所属条目，不同则返回冲突。
- 冲突结果同时返回「用户提交的草稿」与「服务端当前条目」，页面用返回的草稿回填表单，避免 React 表单重置丢字。
- 记忆内容在日志中脱敏/省略。

## Comments
- 2026-12-26：路线调整，票号由 08 改为 13；编辑学习接入点改为平台版本保存编排处，保持 04 无 Agent 可用。
- 2026-12-26：补充 kind/有效期、写入幂等、服务端 provenance、删除 tombstone、CAS 冲突保留草稿（参考 miniclaw 记忆设计）。
- 2026-12-26：自建两层记忆写入：Agent 对话中记忆工具 + run 结束自动抽取（`auto_extracted`、最多 3 条、证据校验、去重/不覆盖、幂等、失败不影响 run）；显式风格偏好由 Agent 提议但始终需用户审批确认；参考 Miniclaw/OpenDot 的工具写入与 Mem0 的自动抽取模式，不接入第三方记忆框架。
