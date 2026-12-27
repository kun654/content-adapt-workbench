# 16: 声明式技能与外部数据源（MCP 只读工具）

**What to build:** 运营技能以声明式 Markdown 文件/表管理（内置技能 + 用户可启用/停用/自定义编辑，版本化），按运行场景解析并注入 PromptPlan；外部数据源支持配置 MCP 服务器，把 MCP 只读工具注册进工具注册表（external 风险，需审批）并有测试夹具。

**Blocked by:** 15 Agent 业务工具与 AI 增强（适配、检查、排期、周报）

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`skills`（slug 唯一、name、description、body Markdown、enabled、version、builtin 标志、created_at/updated_at）、`data_sources`（name、kind `mcp`、config JSON（command/args/env 或 url，敏感值提示）、enabled、status、created_at/updated_at）
- [ ] 内置技能文件（仓库 `skills/*.md`，frontmatter 含 name/description/applies_to（平台/场景）/tools 白名单可选）：至少包含「小红书运营」「公众号长文」「多平台适配」「运营周报」「发布前合规检查」；启动/迁移时同步到 `skills` 表（幂等，不覆盖用户自定义的技能）
- [ ] 技能解析器：解析 frontmatter + 正文；按运行场景（对话/适配/检查/周报）与项目平台选择匹配技能；技能正文作为 PromptPlan 的一个组件注入，并记录使用了哪些技能；技能不能授予工具权限或改变风险级别
- [ ] 技能管理页（`/settings/skills`）：列出内置与自定义技能，可启用/停用（新运行生效）、新建/编辑自定义技能（名称、描述、适用场景、正文）、查看版本；保存校验必填项与长度；刷新后仍在
- [ ] 自定义技能编辑有版本递增与历史（至少保留版本号与更新时间；如实现版本快照需可查看最近版本）
- [ ] MCP 适配器：支持 stdio 传输的最小 MCP 客户端（通过官方 `@modelcontextprotocol/sdk` 或等价库，锁定版本），可连接、列出工具、调用只读工具；MCP 工具以 `external` 风险注册，参数 schema 转换并校验，工具名命名空间隔离（如 `mcp:<source>:<tool>`），结果大小限制与超时
- [ ] 数据源管理页（`/settings/data-sources`）：添加/编辑/启用/停用 MCP 服务器配置（不暴露敏感字段回显）；「测试连接」列出可用工具并展示；保存前清理/不记录 env 中的密钥到日志
- [ ] 测试夹具 MCP 服务器（仓库内小脚本）：提供 1–2 个只读工具与 1 个写工具；测试验证只读工具可列出/调用、写工具不被注册或被拒绝、审批拦截（external 风险在任何模式下都需审批）、超时/崩溃错误处理
- [ ] PromptPlan 与 `/xray` 快照记录注入的技能 slug 与启用的数据源工具名（票 17 展示）
- [ ] 单元/集成测试 + Playwright E2E：新建自定义技能并启用 → 对话运行（假模型断言 PromptPlan 含技能正文）→ 停用后新运行不含；MCP 连接测试用夹具服务器
- [ ] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/skills/`（parse、resolve、service）与 `src/lib/mcp/`（client、registry、config）。
- 技能只注入提示词，不执行任意代码；MCP 工具调用走统一工具注册表与票 12 审批门，默认 `external`；MVP 不实现写入型 MCP 工具（列出来但拒绝或仅注册只读工具，需在实现中明确并测试）。
- MCP 进程生命周期由 Worker 管理（按运行/按数据源复用与关闭），超时与异常需回收子进程。
- 若 MCP 依赖体积较大，优先使用官方 SDK 的 stdio client 最小集成；避免引入完整 Agent 框架替代现有运行时。

## Comments
- 2026-12-26：路线调整，票号由 13 改为 15；依赖与引用同步更新。
