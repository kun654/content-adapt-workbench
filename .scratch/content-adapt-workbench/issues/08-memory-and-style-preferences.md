# 08: 分层长期记忆与用户风格偏好

**What to build:** 建立 SQLite 长期记忆系统：显式风格偏好表、记忆条目/版本/FTS5 trigram 索引；提供记忆管理页（查看、编辑、删除、偏好配置、编辑学习开关）；将显式偏好与检索到的 Top K 记忆注入 PromptPlan；实现 revision CAS、来源溯源、软删除、置信度/重要度/时间衰减排序与跨用户隔离。

**Blocked by:** 07 项目页 Agent 侧边栏与流式对话写作

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`user_style_preferences`、`memory_entries`、`memory_versions`、`memory_fts`（FTS5 `tokenize='trigram'`）；索引支持按 user/scope/kind/deleted_at 过滤
- [ ] 设置页“风格偏好”：可编辑语气、篇幅（短/中/长）、emoji 使用、标签数量、常用表达、禁用词、是否从编辑学习（默认关闭），保存后 revision 递增；`learn_from_edits` 默认 false
- [ ] 记忆管理页：列出当前用户（可按 scope/kind 筛选）的条目，展示内容、结构化字段（如有）、来源与来源引用、置信度、重要度、更新时间；可手动新建、编辑、软删除；可查看版本历史（至少最近版本列表）；刷新后仍在
- [ ] 记忆写入服务：创建走校验；更新使用 `WHERE revision = ?` CAS，冲突返回明确冲突结果而非覆盖；每次更新写 `memory_versions`；删除为软删除（设置 `deleted_at`），软删除后不再参与检索；所有读写按 userId 隔离
- [ ] 检索服务：显式偏好总是返回；记忆条目按 scope/kind 过滤 → FTS5 trigram 匹配（查询短于 3 字符或 MATCH 无法命中时回退子串 LIKE 匹配）→ 综合得分（文本匹配 + 重要度 + 时间衰减 + kind 权重）→ Top K（默认 8）且受字符预算限制；排除软删除与其他用户；返回被选中记忆的 id/来源以便 `/xray` 展示
- [ ] PromptPlan 集成：每次 Agent 运行组装时注入显式偏好与相关记忆（用户级 + 当前项目级），并在运行快照中记录注入的记忆 id；E2E/集成测试（假模型）验证带记忆的对话能读到注入内容（通过假模型断言 PromptPlan 文本）
- [ ] 显式偏好覆盖学习偏好：同一维度上 `user_style_preferences` 与 `edit_learning` 记忆同时存在时，PromptPlan 中显式偏好作为强约束且标注不可覆盖
- [ ] 编辑学习服务：开启后，用户编辑平台版本字段可生成 `source=edit_learning`、较低置信度的记忆条目（hook 接入见 09）；关闭时不生成；有单元测试覆盖
- [ ] 向量接口：定义 embedding 提供方接口与确定性假实现（默认关闭）；向量存储字段预留，应用侧余弦相似度实现并测试（可选参与打分，不影响关闭时的检索正确性）
- [ ] 单元/集成测试（临时 SQLite）：中文三字以上短语命中、短查询回退、软删除排除、跨用户隔离、Top K 与字符预算、重要度/时间排序、CAS 冲突、版本记录、显式偏好优先
- [ ] `typecheck`、`lint`、`build`、Vitest 通过

## 技术说明

- 记忆模块放 `src/lib/memory/`（preferences、entries、search、prompt-injection、embeddings）。
- FTS5 同步可在应用层写入/更新/软删除时同事务执行（`DELETE` + `INSERT`），避免依赖触发器难以调试；检索 SQL 需处理 trigram 对 <3 字符查询的限制。
- `memory_fts` 存 `memory_id`、`content`（可含结构化文本）；软删除时从 FTS 删除。
- 记忆内容在日志中脱敏/省略。

## Comments
