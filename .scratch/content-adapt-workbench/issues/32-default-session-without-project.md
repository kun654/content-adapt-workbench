# 32: 默认会话（不绑定内容项目）

**What to build:** 助手侧栏的项目/会话面板与「新会话」流程支持「默认（不绑定任何项目）」：默认会话可正常发送消息、运行、流式输出与审批，可查看按日期分组的历史对话；不注册依赖项目的业务工具，只使用记忆/风格偏好工具与已授权 MCP 工具，记忆仅限全局，PromptPlan 明确声明未绑定项目。既有项目会话行为保持不变。

**Blocked by:** 无（基于票 31）

**Status:** 已完成

## 验收标准

- [x] 迁移 0017 将 `agent_runs.project_id` 改为可空（保留外键 cascade 与索引），schema 同步；`createAgentRun` 允许 `projectId` 缺省或 `null`，提供时仍校验项目存在。
- [x] 默认会话运行的注册表只含记忆/风格偏好工具与已授权 MCP 工具；Worker 对 `projectId=null` 的运行按 PromptPlan 快照重建会话级注册表；默认会话拒绝写入/检索/更新/删除项目级记忆，只检索与注入全局记忆。
- [x] `PromptPlan` 对默认会话生成「未绑定任何内容项目」摘要与系统提示；`buildMemoryPromptContext`、`resolveSkillsForRun` 支持无项目；MCP 写入/发布提议在默认会话写入 `external_actions.project_id = NULL`。
- [x] 新增 `GET /api/chat` 返回默认会话状态（`projectId: null`，`runs` 为 `project_id IS NULL` 的运行，`memories: []`）；`ProjectChatState.projectId` 可为 `null`；`RunStatusView.projectId` 与 xray 摘要/页面支持空项目（不生成 `/projects/null` 链接）。
- [x] 助手侧栏项目面板提供「默认（不绑定任何项目）」选项；顶部「新会话」先选项目或默认；默认会话可查看按日期分组的历史对话、发送消息、审批与停止；无项目时也能使用默认会话；项目记忆入口在默认会话不显示项目自动记忆撤销。
- [x] 文档同步：spec、本票、`docs/architecture.md`、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test`（定向或全量）。

## 技术说明与边界

- **迁移**：`agent_runs` 在 SQLite 中重建为 `__new_agent_runs`（`project_id` 可空 + 外键 `ON DELETE cascade`），复制原数据、重建 3 个索引；`drizzle/meta/_journal.json` 与 snapshot 由 drizzle-kit 生成。
- **上下文哨兵**：`ToolContext.projectId` 保持 `string`，默认会话传空字符串；记忆工具据此拒绝项目级作用域，MCP 提议将空字符串归一为 `null`。
- **默认会话状态**：`src/lib/agent/chat.ts` 复用同一运行事件投影，新增 `getDefaultChatState`；路由 `src/app/api/chat/route.ts`。
- **测试计划**：store（无项目创建运行/事件 payload）、worker（默认会话只注册记忆工具且不调用项目工具）、记忆工具（拒绝项目级、只检索全局）、prompt-plan、chat/API 默认状态、xray 空项目；E2E 覆盖面板选择默认、默认会话新建与历史切换、发送/审批路径。

## Comments
- 2026-12-30：用户要求新会话可选择「默认（不绑定任何项目）」。先记录范围、实现决策、边界与测试计划，再实现迁移、后端上下文与侧栏 UI。
- 2026-12-30：已完成并验证（**工作区未提交**，待用户检查）。实现：`drizzle/0017_default_session_runs.sql` 重建 `agent_runs` 使 `project_id` 可空（保留 `ON DELETE cascade` 与 3 个索引），schema 与 snapshot/journal 同步；`createAgentRun` 接受缺省/`null` `projectId`，默认会话走 `createConversationRuntimeToolRegistry`（仅 5 个记忆/偏好工具 + 已授权 MCP 工具），Worker 对 `run.projectId === null` 动态重建会话级注册表并以空字符串作为工具上下文项目哨兵；记忆工具在无项目上下文拒绝项目级保存/检索并拒绝跨项目更新/删除，`search_memories` 默认仅全局；`buildMemoryPromptContext` 无项目时按 `scope=global` 检索；`resolveSkillsForRun` 可选项目；`buildPromptPlan` 输出默认会话摘要与系统提示；`proposeExternalAction` 的 `projectId` 可为 `null`；自动抽取跳过默认会话的项目级候选；`GET /api/chat` + `getDefaultChatState`，`ProjectChatState`/`RunStatusView`/xray 摘要接受空项目，`/xray` 默认会话不渲染 `/projects/null` 链接；侧栏项目面板新增「默认会话（不绑定任何项目）」选项，默认会话可发送、审批、停止并按日期分组查看历史，无项目时默认可用；假模型 `e2e-writing` 无项目 ID 时返回默认会话文本或在「请记住」时调用全局 `save_memory`。测试：新增 `src/lib/agent/default-session.test.ts`（5 测试：创建/PromptPlan、记忆作用域、Worker+审批落库、状态接口、xray），补充 MCP `projectId: null` 与 fake 脚本单测；Vitest 100 文件 617 测试通过；Playwright 43 测试通过（3.3m；`agent-sidebar.spec.ts` 新增默认会话端到端用例）；typecheck、lint（0 error/0 warning）、build 全部通过；`npm run eval` 未重跑。
