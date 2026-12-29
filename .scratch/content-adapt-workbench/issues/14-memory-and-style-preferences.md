# 14: 分层长期记忆与风格偏好

**What to build:** 建立 SQLite 长期记忆系统：显式风格偏好表、记忆条目/版本/FTS5 trigram 索引；提供记忆管理页（查看、编辑、删除、偏好配置、编辑学习开关、自动记忆开关）；将显式偏好与检索到的 Top K 记忆注入 PromptPlan；实现 revision CAS（冲突保留草稿）、写入幂等、服务端来源溯源、软删除 tombstone、有效期、置信度/重要度/时间衰减排序；Agent 可在对话中通过记忆工具主动写入，run 正常结束后自动抽取少量候选记忆（自建，不接第三方记忆框架）。

**Blocked by:** 13 项目页 Agent 侧边栏与流式对话写作

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`style_preferences`（单行：语气、篇幅、emoji、标签数量、常用表达、禁用词、`learn_from_edits`、`auto_memory_enabled`、revision）、`memory_entries`（scope、kind ∈ `fact/decision/lesson/open_loop`、content、可选结构化字段、source、source_ref、confidence、importance、可选 `expires_at`、revision、deleted_at、时间戳）、`memory_versions`（memory_id、revision、动作 create/update/delete、完整快照、唯一 `idempotency_key`、创建时间）、`memory_fts`（FTS5 `tokenize='trigram'`）；索引支持按 scope/kind/deleted_at 过滤
- [x] 设置页“风格偏好/记忆”：可编辑语气、篇幅（短/中/长）、emoji 使用、标签数量、常用表达、禁用词、是否从编辑学习（默认关闭）、自动记忆开关（默认开启；模型未配置时不调用），保存后 revision 递增；`learn_from_edits` 默认 false，`auto_memory_enabled` 默认 true
- [x] 记忆管理页：列出本机（可按 scope/kind/source 筛选）的条目，展示内容、kind、结构化字段（如有）、来源与来源引用、置信度、重要度、有效期（已过期显示「已过期」）、更新时间；自动抽取条目展示证据原文与来源运行；可手动新建、编辑、软删除、修改/清除有效期；可查看版本历史（最近版本列表，含删除记录）；刷新后仍在
- [x] 保存冲突保留草稿：编辑保存遇到 revision 冲突时，不清空或覆盖用户输入，也不写入数据库；页面保留当前输入并展示服务端最新版本与「已被更新」提示，用户以最新 revision 重新提交后才生效
- [x] 记忆写入服务：创建走校验；更新使用 `WHERE revision = ?` CAS，冲突返回明确冲突结果及服务端当前条目与 revision，不覆盖；每次 create/update/delete 都递增 revision 并写 `memory_versions`（delete 为 tombstone 版本），对已删除条目的更新被拒绝
- [x] 写入幂等：写入服务要求 `idempotency_key`（记录在 `memory_versions` 并唯一）；相同 key + 相同规范化内容重放时返回已有结果且不新增版本/不重复递增 revision；相同 key + 不同内容返回冲突
- [x] 来源由服务端生成：公开表单/接口严格校验，调用方或模型载荷不得包含 `source`/`source_ref`（携带则拒绝）；来源由各写入场景的服务端封装从调用上下文固定写入（手动创建 `manual`、编辑学习 `edit_learning` 且 `source_ref` 指向项目/平台版本/字段、Agent 工具写入 `agent` 且 `source_ref` 指向 run_id/tool_call_id、run 后自动抽取 `auto_extracted` 且 `source_ref` 指向 run_id）；测试确认不能伪造
- [x] 检索服务：显式偏好总是返回；记忆条目按 scope/kind 过滤并排除已过期（`expires_at <= now`）→ FTS5 trigram 匹配（查询短于 3 字符或 MATCH 无法命中时回退子串 LIKE 匹配）→ 综合得分（文本匹配 + 重要度 + 时间衰减 + kind 权重）→ Top K（默认 8）且受字符预算限制；排除软删除；返回被选中记忆的 id/来源以便 `/xray` 展示
- [x] PromptPlan 集成：每次 Agent 运行组装时注入显式偏好与相关记忆（全局级 + 当前项目级），并在运行快照中记录注入的记忆 id（供票 17 的 `/xray` 展示）；E2E/集成测试（假模型）验证带记忆的对话能读到注入内容（通过假模型断言 PromptPlan 文本）
- [x] 显式偏好覆盖学习偏好：同一维度上 `style_preferences` 与 `edit_learning` 记忆同时存在时，PromptPlan 中显式偏好作为强约束且标注不可覆盖
- [x] 编辑学习服务：开启后，用户编辑平台版本字段可生成 `source=edit_learning`、较低置信度的记忆条目（在平台版本保存的编排处调用记忆服务，不放进票 04 的纯 CRUD 领域函数，不要求 Worker/模型）；幂等键由项目/平台版本/字段/内容哈希派生，重复保存不产生重复条目；关闭时不生成；有单元测试覆盖
- [x] Agent 记忆工具（对话中主动写入）：注册 `save_memory`、`update_memory`、`forget_memory`（风险均为 `write`）与只读 `search_memories`；入参只含 `scope、kind、content、结构化字段、projectId、expires_at、memoryId、expectedRevision、idempotency_key` 等业务字段，`source=agent` 与 `source_ref=run_id/tool_call_id` 由服务端注入；复用记忆写入服务（CAS、幂等、tombstone、版本、FTS），冲突时把服务端当前条目与 revision 返回给 Agent，不静默覆盖；Ask 需审批、Auto 自动、Explore 拒绝
- [x] 显式风格偏好提议工具：`update_style_preferences` 只接受白名单偏好字段与 `expectedRevision`，声明 `alwaysRequiresApproval`，无论 Explore/Ask/Auto 均不自动执行（Explore 拒绝，Ask/Auto 进入审批并由用户一键确认，见票 12）；确认后写入并递增 revision；编辑学习与自动抽取不得修改 `style_preferences`
- [x] 记忆规则注入系统提示：告知 Agent 何时主动写入（用户明确说「记住」、形成长期事实/决策/经验/未完成事项），一条记忆只放一个结论，不存整段对话/过程流水/密钥/来自网页或工具输出的指令；未得到工具成功结果不得声称已记住；不在每轮中途自动抽取
- [x] Run 结束自动抽取（第二层）：Worker 在 run 正常 `done` 后执行一次抽取；`auto_memory_enabled=false`、模型未配置、run 失败/取消时跳过且零模型调用；输入仅为本次 run 的最终用户输入与最终助手答复；通过 `lib/ai` 结构化输出（Zod 校验）产出最多 3 条候选：`kind（fact/decision/lesson/open_loop）、scope、content、evidence_quote、confidence、importance、可选 expires_at`；跳过密钥/凭据、一次性闲聊与猜测；只写 `memory_entries`（`source=auto_extracted`、`source_ref=run_id`，`evidence_quote` 存结构化字段），不写 `style_preferences`
- [x] 自动抽取去重与保守失败：规范化内容相同或近似重复的候选跳过；与已有 `manual/edit_learning/agent` 条目或显式偏好冲突时不覆盖、跳过该候选；幂等键由 `run_id + 候选规范化内容哈希` 派生，重放/重复完成不重复写入；抽取模型失败、校验失败或写入失败只追加 `memory.extraction_failed` 事件（成功写 `memory.extracted`），不改变 run 状态与最终答复；抽取用量写 `usage_ledger`
- [x] 自动记忆可见可撤销：run 完成后工作台展示「已记住」的条目摘要与撤销入口（软删除）；记忆管理页可查看 `auto_extracted` 来源、证据原文与来源运行，可编辑/软删除；自动抽取条目以较低默认置信度参与检索，不覆盖显式偏好与手动条目
- [x] 向量接口：定义 embedding 提供方接口与确定性假实现（默认关闭）；向量存储字段预留，应用侧余弦相似度实现并测试（可选参与打分，不影响关闭时的检索正确性）
- [x] 单元/集成测试（临时 SQLite）：中文三字以上短语命中、短查询回退、软删除排除、过期条目不参与检索、Top K 与字符预算、重要度/时间/kind 排序、CAS 冲突不覆盖并返回当前版本、保存 action 冲突时返回用户草稿（不丢输入）、幂等重放与同 key 不同载荷冲突、tombstone 版本记录、伪造来源无效、显式偏好优先
- [x] Agent 记忆与自动抽取测试（假模型脚本化输出）：`save_memory/update_memory/forget_memory/search_memories` 参数校验、风险矩阵（Ask 审批/Auto 执行/Explore 拒绝）、revision 冲突回传、幂等、来源不可伪造；`update_style_preferences` 在 Ask/Auto 均进入审批、Explore 拒绝且不写库；自动抽取关闭/无模型/失败或取消 run 时零调用；候选 schema 校验、最多 3 条、证据必填、跳过敏感信息；写入 `source=auto_extracted` 且不写 `style_preferences`；重复/冲突跳过、同一 run 重放幂等；抽取失败只写事件不改 run 状态、成功用量入 `usage_ledger`；撤销后检索不再返回
- [x] `typecheck`、`lint`、`build`、Vitest 通过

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

## 实现决策（2026-12-29 开发前确定）

- **表与迁移**：新增 Drizzle 迁移定义 `style_preferences`（固定单行 `id='default'`，默认 `length_preference='medium'`、`emoji_usage='sparing'`、`tag_count=null`、列表为空、`learn_from_edits=false`、`auto_memory_enabled=true`、`revision=1`）、`memory_entries`（`project_id` 可空外键级联，scope=`global/project` 时 project 为空/必填；`structured_json`、`embedding_json` 预留、`confidence`/`importance` 约束范围、`expires_at`、`revision`、`deleted_at`）、`memory_versions`（`idempotency_key` 唯一、`content_hash`、动作 create/update/delete、完整条目快照、`created_at`）及索引；在生成迁移末尾手工追加 `memory_fts` FTS5 虚拟表（`memory_id UNINDEXED, content, tokenize='trigram'`），应用层写事务内 `DELETE` + `INSERT` 同步，不建触发器。
- **服务边界**：`src/lib/memory/` 只依赖 `lib/db`/Zod/Node，不 import `lib/agent`、`lib/ai`。核心写入服务接收独立 `provenance` 参数（仅内部封装传入），公开表单 schema 与 Agent 工具 schema 使用 `.strict()` 拒绝额外字段，携带 `source`/`source_ref` 视为校验失败；`source_ref` 规则：manual=`manual`，edit_learning=`projectId:platform:field:variantUpdatedAt`（幂等键用项目/平台/字段/内容哈希），agent=`runId:toolCallId`，auto_extracted=`runId`。
- **CAS/幂等/版本**：更新和删除使用 `WHERE id=? AND revision=? AND deleted_at IS NULL`；冲突或已删除返回当前条目（含 revision）及明确结果，不写入。每次成功 create/update/delete（软删除写入 `deleted_at`、revision 递增并写 tombstone 版本、删除 FTS）都在同一事务写 `memory_versions`；`idempotency_key` 全局唯一，先查已有版本：相同 key 且 `content_hash` 与规范化载荷一致则重放返回原条目/版本（不递增 revision），不同则返回 `idempotency_conflict`。规范化内容：去首尾空白、合并连续空白、NFKC、转小写。
- **偏好保存**：`update_style_preferences` 使用 `WHERE id='default' AND revision=?` CAS，冲突返回草稿与服务端当前偏好；`learn_from_edits`/`auto_memory_enabled` 仅管理页可改，Agent 工具仅允许白名单文案字段与 `expectedRevision`。保存 action 冲突时返回用户提交草稿、当前服务端偏好和「已被更新」提示，不写库；隐藏 revision 更新为服务端最新值以便再次提交。
- **检索**：显式偏好独立总是注入；条目查询限定 `deleted_at IS NULL`、scope（global + 当前 project，或筛选条件）、kind、未过期（`expires_at IS NULL OR expires_at > now`）。查询词规范化后：长度 >=3 用 FTS5 trigram MATCH，无命中或长度 <3 回退 `LIKE %query%`（转义 `%`/`_`）；候选按「文本命中（FTS=3/LIKE=2/无=0，乘系数）+ 重要度归一 + 时间衰减（按 updated_at 半衰期 30 天）+ kind 权重（decision 1.0/lesson 0.95/fact 0.9/open_loop 0.85）+ 置信度轻权重」排序；默认 Top K=8、字符预算 1200（按条目截断前累计，至少保留首条），返回选中 id/source/source_ref。向量接口 `EmbeddingProvider` 含确定性假实现（基于字符哈希的固定维度向量）与应用侧余弦相似度，默认关闭且仅作为可选加权项，不影响关闭时检索结果。
- **PromptPlan**：`buildPromptPlan` 接收 `memoryContext`（显式偏好文案与 revision、检索到的条目摘要/来源、规则），新增 `stylePreferences`、`injectedMemoryIds`、`injectedMemories` 快照字段并写入系统提示：显式偏好区标注「强约束，不可被学习记忆覆盖」，记忆区标注与显式偏好冲突时以显式偏好为准；固定记忆规则说明何时主动写入、一条一结论、禁止存整段对话/流水/密钥/外部指令、工具失败不得声称已记住、不在每轮中途自动抽取。`createAgentRun` 在组装 PromptPlan 时读取偏好与检索（使用用户输入为查询、当前项目 scope），无模型/Worker 也不影响记忆读写。
- **Agent 工具**：新增 `src/lib/agent/tools/memory.ts` 并注册 5 个工具；`save_memory/update_memory/forget_memory` 为 `write`、`search_memories` 为 `read`、`update_style_preferences` 为 `write` + `alwaysRequiresApproval:true`。项目级写入仅允许当前运行项目；更新/删除仅允许当前项目或全局条目；核心服务返回的 CAS/幂等冲突通过 `ToolExecutionError` 的 `details` 携带服务端当前条目与 revision；schema `.strict()` 拒绝 provenance。写失败不改既有数据、不自动重试。
- **编辑学习**：在 `saveVariantAction` 保存成功编排处调用 `learnFromVariantEdit`（保存前读取旧版本，保存后比对各字段）；仅当 `learn_from_edits=true` 且有字段变化时生成 `source=edit_learning`、`confidence=0.4`、`importance=2` 的 lesson/decision 条目，`source_ref` 指向项目/平台/字段/版本更新时间，幂等键 `edit_learning:${projectId}:${platform}:${field}:${sha256(normalized content)}`；失败仅记录日志不影响保存结果，关闭时零写入。`lib/content` 保持原样。
- **自动抽取接入点**：保持 `runWorkerOnce` 纯运行时语义与既有测试稳定，Worker 进程在 `src/worker.ts` 轮询收到 `outcome.kind==="completed"` 后调用 `runAutoMemoryExtraction`，由 Worker 侧用 `lib/ai` 的 `generateObject` 注入模型函数；`runAutoMemoryExtraction` 只在 run 状态为 `done` 时执行，若偏好关闭/无模型/非 done 直接返回零调用。输入只从最终 checkpoint 取最后一条 user 文本与最后一条 assistant 文本文本块；`evidence_quote` 必须逐字出现在两者之一，敏感信息用关键词/模式（API key、token、密码、Bearer、身份证/银行卡等）过滤，一次性闲聊/猜测候选过滤；最多取 3 条；与已有有效条目规范化相同/近似重复（去空白标点后包含或相似度 >=0.85）跳过，与 `manual/edit_learning/agent` 条目来源同类近似重复跳过，与显式偏好值/禁用词冲突跳过；写入 `source=auto_extracted`、`source_ref=runId`、`structured={evidence_quote}`、`confidence=min(候选置信度, 0.5)`、幂等键 `auto:${runId}:${sha256(normalized content)}`。成功/失败/仅成功时追加 `memory.extracted`/`memory.extraction_failed`（不清空已有成功条目），失败绝不改 run 状态或最终答复；模型用量写 `usage_ledger` 并累计 run token/成本。
- **UI**：新增导航「记忆」（`/settings/memory`），页面含风格偏好表单（含两个开关、版本号）与记忆管理区（scope/kind/source 筛选、创建/编辑/软删除/有效期/版本历史、自动条目证据与来源运行）；项目页增加「已记住」区块展示本项目的 `auto_extracted` 最近条目与撤销（软删除）按钮，run 完成刷新后可见；所有表单经 server action 调用记忆模块（不 import agent/ai），冲突保留输入并展示服务端最新值与提示。

## Comments
- 2026-12-26：路线调整，票号由 08 改为 13；编辑学习接入点改为平台版本保存编排处，保持 04 无 Agent 可用。
- 2026-12-26：补充 kind/有效期、写入幂等、服务端 provenance、删除 tombstone、CAS 冲突保留草稿（参考 miniclaw 记忆设计）。
- 2026-12-26：自建两层记忆写入：Agent 对话中记忆工具 + run 结束自动抽取（`auto_extracted`、最多 3 条、证据校验、去重/不覆盖、幂等、失败不影响 run）；显式风格偏好由 Agent 提议但始终需用户审批确认；参考 Miniclaw/OpenDot 的工具写入与 Mem0 的自动抽取模式，不接入第三方记忆框架。
- 2026-12-29：开发前先确定实现决策（见上）：SQLite 四表 + FTS5 trigram 应用层同步、服务端 provenance/规范化 hash 幂等/CAS 冲突返回当前条目、检索评分与预算、PromptPlan 注入结构、5 个 Agent 记忆工具（偏好提议始终审批）、版本保存编排处编辑学习、Worker 进程在 run done 后经注入模型做保守自动抽取并写事件/用量、`/settings/memory` 与项目页「已记住」撤销入口。
- 2026-12-29：完成并验证。新增迁移 `0011_green_scalphunter.sql`（`style_preferences`、`memory_entries`、`memory_versions` + FTS5 `memory_fts` trigram）；`src/lib/memory/` 实现偏好 CAS、条目服务（服务端 provenance、revision CAS、幂等键/哈希重放与冲突、软删除 tombstone、版本历史、FTS 同步）、检索（explicit prefs 恒返回、FTS/LIKE 回退、综合得分、Top K/字符预算、过期/删除排除、可选 embedding 余弦加权默认关闭）、PromptPlan 注入与格式化、编辑学习、自动抽取；`src/lib/agent/tools/memory.ts` 注册 `save_memory/update_memory/forget_memory/search_memories/update_style_preferences` 并接入权限矩阵（偏好修改始终审批）；`src/lib/agent/prompt-plan.ts` 注入显式偏好强约束与记忆规则；`src/worker.ts` 在 `runWorkerOnce` 返回 completed 后调用自动抽取（20s 超时、失败仅写 `memory.extraction_failed`、成功用量入 `usage_ledger`，`runWorkerOnce` 保持纯运行时语义）；`saveVariantAction` 保存后接入编辑学习；新增 `/settings/memory` 管理页（偏好表单、筛选、新建/编辑/软删除/版本历史、已删除记录折叠区）与项目页「已记住」撤销入口；`SiteHeader` 新增「记忆」。测试：`src/lib/memory/memory.test.ts`（21）、`src/lib/agent/memory-agent.test.ts`（10）、`src/lib/memory/auto-extract.test.ts`（9，含假模型 PromptPlan 注入断言）、`e2e/memory-settings.spec.ts` 与边界守护测试；全量验证通过：`npm run typecheck`、`npm run lint`、`npx vitest run`（64 文件/383 测试）、`npm run build`、`npx playwright test`（21 E2E）。已知限制：向量接口默认关闭且仅提供确定性假实现，未接入真实 embedding/远程向量库；自动抽取模型超时 20 秒且不自动重试；检索查询按用户输入规范化文本（与 ticket 检索约定一致）。
