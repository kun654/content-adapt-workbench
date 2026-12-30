# 31: 全局助手侧边栏与设置中心左右布局

**What to build:** 把 Agent 从独立 `/agent` 页面改为由全局「助手」按钮唤出的侧边栏：可拖拽调整宽度、默认每次打开都是新会话、顶部展示项目自动记忆（可撤销）、提供新会话按钮、会话选择、技能与 MCP 数据源选择，底部只保留输入框与发送按钮；执行模式默认值移入设置。设置中心改为成熟 Agent 产品的左侧菜单 + 右侧细节布局（不再使用卡片网格与卡片式细节项），左栏至少包含模型设置（执行模式、模型接入、连接测试）、平台（连接状态、检查/打开登录、禁用/启用）、MCP 数据源、技能、记忆与数据导入。保留现有 Agent 运行时、审批、SSE、技能注入与 MCP 授权/待确认任务安全边界。

**Blocked by:** 无（基于票 10–14、26、30 已落地能力）

**Status:** 已完成

## 验收标准

- [x] 全局壳新增「助手」按钮（桌面右下悬浮、手机底部导航上方悬浮），点击打开右侧助手侧边栏；`/agent` 不再作为主导航项，旧路径重定向到 `/data`；助手侧栏关闭时不可见，打开后可在任意主页面使用。
- [x] 助手侧边栏可在桌面端拖拽左边缘左右拉伸（宽度约 360–760px，受视口约束），支持键盘方向键/Home/End 调节，宽度写入 `localStorage` 持久化；手机端为全屏侧栏且无横向溢出；桌面端打开时主内容预留同等宽度，不遮挡操作。
- [x] 侧栏顶部展示当前项目的「已记住」（`remembered-section` / `remembered-memory`）自动记忆条目，可逐条撤销（撤销后从列表消失、不再参与检索）；无自动记忆时给出简短空态。
- [x] 侧栏默认每次打开都是新会话（会话选择为空 = 新会话），有「新会话」按钮；会话选择列出当前项目最近运行（默认新会话），无运行中的新会话显示空态；存在运行中/待审批会话时给出中文提示并可一键切换到该会话或在新会话中等待，避免审批被隐藏。
- [x] 侧栏底部只保留输入框与发送按钮；权限模式选择从底部移除，改由「设置 → 模型设置 → 执行模式」配置默认值（保存在本机浏览器，侧栏显示只读当前执行模式并可跳转设置），新运行使用该默认值；停止运行按钮保留在运行中会话标题区，失败重试保留。
- [x] 会话选择下方提供技能与 MCP 数据源选择（默认自动匹配）：技能可改为手动勾选（仅注入所选已启用技能），MCP 可改为手动勾选数据源（仅注册所选已启用数据源的有效授权工具）；`POST /api/runs` / `createAgentRun` 支持可选 `skillIds` 与 `dataSourceIds`（缺省保持现有自动行为，显式空数组表示本次不注入技能/不注册 MCP 工具）；新会话重置为自动。原权限审批、Explore/Ask/Auto、写入/发布 MCP 只产生待确认任务等边界不变。
- [x] 设置中心新增嵌套布局：左侧菜单（模型设置、平台、MCP 数据源、技能、记忆、数据与导入）+ 右侧页面细节；`/settings` 重定向到 `/settings/model`；各子页保留原 h1 标题、表单、testid、`aria-current="page"` 与 `/settings/*` URL；设置细节区改为平面分区/列表/分隔线，不再使用卡片网格或 Card 外壳（`/settings` 总览卡片移除）。
- [x] 模型设置页包含「执行模式」选择与「模型接入」摘要（提供方、模型名、Base URL、API Key 状态）及测试连接；执行模式保存在本机浏览器，标注仅影响新运行。
- [x] 平台设置页（`/settings/connections`）展示连接器状态、四平台登录/连接状态、适配器版本/验证日期、上次成功同步与失败原因；每平台提供「打开登录」「立即同步」「禁用/启用」；禁用由本机连接器持久化（连接器 `state.json` 的 `disabledPlatforms`，`/status` 返回、`/platform-state` 切换），禁用后平台无法打开登录或同步、定时同步跳过该平台，启用后恢复；连接器离线/未确认风险/未配对时按钮禁用并给出中文提示；E2E 使用假连接器验证禁用/启用与刷新持久化。
- [x] 兼容既有安全边界：模型 API Key/MCP 环境变量不回显；连接器不读取/导出 Cookie 或密码；技能不能授予工具权限；MCP 写入/发布工具仍只生成待确认任务；不新增外部依赖；不改 `.env`；不改变演示数据仅开发模式展示。
- [x] 文档同步：spec、本票、`docs/design-system.md`、`docs/architecture.md`、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md`；本票勾选验收、追加完成评论并更新 `Status: 已完成`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **助手侧栏**：`AppShell` 持有打开状态与宽度（`localStorage` 键 `workbench:assistant-width`），全局渲染 `AssistantSidebar`（`src/components/agent/agent-sidebar.tsx` 重写为客户端组件），关闭即卸载以重置为新会话并关闭 SSE；打开时拉取 `/api/projects`、`/api/projects/[id]/chat`。项目上下文优先取当前 `/projects/[id]`，否则沿用本机上次选择或第一个项目；项目选择器始终可见。桌面端通过 CSS 变量 `--assistant-width` 给主内容预留右侧空间（`md` 及以上），手机端全屏覆盖；拖拽使用 Pointer Events，分隔条 `role="separator"` 可键盘调节。
- **会话与记忆**：沿用运行账本投影，不新增会话表；每次发送仍创建一个 run，发送成功后选中该 run。`getProjectChatState` 增加 `memories`（当前项目最近 5 条 `auto_extracted` 记忆）、`availableSkills`（已启用技能 id/name/slug）与 `availableDataSources`（已启用数据源 id/name）。新增 `POST /api/projects/[projectId]/memories/forget`（校验项目归属，调用既有 `forgetManualMemory` 与幂等键）供侧栏撤销；`ProjectChatState` 与 `ChatRunView` 保持向后兼容新增字段。项目页移除内嵌侧栏与「已记住」卡片，改由全局侧栏承担。
- **运行选项**：`createAgentRun` Zod 增加可选 `skillIds`/`dataSourceIds` 数组（≤20，去空白、非空）；`resolveSkillsForRun` 支持 `skillIds` 过滤（仍要求 enabled）；`dataSourceIds` 在创建时按 `listActiveMcpTools` 过滤为工具名列表并仅注册这些 MCP 工具，后续 Worker 仍按 PromptPlan 快照与当前有效授权重建注册表，安全边界不变。`ChatRunView` 不新增持久化字段。
- **执行模式**：`src/lib/agent/execution-mode.ts` 提供浏览器偏好键与解析函数；设置页客户端组件选择默认模式写入 `localStorage`，助手发送时读取，不改变服务端默认（API 缺省仍 `ask`）。
- **平台禁用**：连接器 `connector/state.ts` 增加 `disabledPlatforms`（仅接受 4 个平台 id）；`ConnectorRuntime` 增加 `setPlatformDisabled` 并在 `openLogin`/`sync`/`syncComments` 对禁用平台返回中文拒绝；`createSyncScheduler` 增加可选 `isDisabled` 回调在定时 tick 跳过；`/status` 返回 `disabledPlatforms`，新增 `POST /platform-state`；工作台客户端/Server Action `setPlatformDisabledAction` 调用该端点，平台卡片显示已禁用并禁用登录/同步。假连接器同步实现 `/platform-state` 与状态。
- **设置布局**：新增 `src/app/(main)/settings/layout.tsx` + 客户端 `SettingsNav`，左侧导航使用 `SETTINGS_TABS`（模型设置、平台、MCP 数据源、技能、记忆、数据与导入），右侧为子页；`/settings` 使用 `redirect("/settings/model")`；新增平面 `SettingsSection` 组件替换设置页 Card 外壳与卡片网格，保留全部既有表单/testid/文案口径；`PlatformCard` 改为平面行样式并新增禁用/启用操作。
- **测试计划**：更新 `nav.test.ts`；新增执行模式/技能与 MCP 选择/记忆路由/状态投影单元测试；连接器 state/runtime/scheduler/server 测试补 `disabledPlatforms` 与禁用行为；`agent-sidebar.spec.ts` 改为全局助手（打开/新会话/会话切换/审批跨刷新/会话记忆/拖拽与键盘缩放/执行模式设置/手机全屏），受影响的 `ui-shell.spec.ts`、`e2e-workbench.spec.ts`、`xray.spec.ts`、`skills-data-sources.spec.ts` 更新为通过「助手」按钮打开；`connector.spec.ts` 增加平台禁用/启用；全量门禁。

## Comments
- 2026-12-30：用户要求「agent换成用助手按钮唤出的侧边栏，能左右拉伸，记忆迁移到agent栏顶部，还有新会话按钮，底部只保留输入发送框，会话选择（默认每次打开都是新会话），mcp，skill选择。设置中细节项不要做成卡片形式，参考成熟agent产品那种点开设置后左侧菜单右侧设置细节那种，左侧栏有模型设置（执行模式，模型接入等），mcp，skill，平台（检查登录状态，登录与禁用）等」。先记录范围、实现决策、数据/安全边界与测试计划，再实现代码与测试。
- 2026-12-30：已完成并验证（**工作区未提交**，待用户检查）。实现：`AppShell` 持有助手打开状态与宽度（`localStorage` 键 `workbench:assistant-width`，`useSyncExternalStore` 订阅），全局右下悬浮「助手」按钮（手机底部导航上方）；`AgentSidebar` 重写为全局 `AssistantSidebar`，含顶部「已记住」自动记忆与逐条撤销、项目/会话选择（默认新会话）、「新会话」按钮、技能与 MCP 手动选择器（默认自动）、只读执行模式 chip 跳转设置、进行中会话提示、底部仅输入框与发送按钮；桌面左缘 `role="separator"` 拖拽/Pointer capture 拉伸 360–760px（受视口约束）并支持方向键/Home/End，打开时 `.app-content` 预留 `--assistant-width`，手机全屏；关闭即卸载重置新会话并断开 SSE。`/agent` 改为重定向 `/data`，主导航收敛为发布/数据/热点三项；项目页移除内嵌侧栏与「已记住」卡片。新增 `POST /api/projects/[projectId]/memories/forget`、`GET /api/projects`；`createAgentRun` 支持 `skillIds`/`dataSourceIds`（显式空数组表示本次不注入技能/不注册 MCP 工具）；`getProjectChatState` 增加 `memories`/`availableSkills`/`availableDataSources`。设置中心改为 `settings/layout.tsx` + `SettingsNav` 左侧菜单（模型设置/平台/MCP 数据源/技能/记忆/数据与导入）+ 右侧平面 `SettingsSection` 分区，`/settings` 重定向 `/settings/model`，移除 Card 外壳/卡片网格；模型设置新增本机执行模式选择（仅影响新运行）；连接器新增 `disabledPlatforms` 持久化、`POST /platform-state` 与平台卡片禁用/启用（禁用拒绝打开登录/同步/评论同步，定时任务跳过）；假连接器同步支持。`next.config.ts` 关闭 `devIndicators`，避免 Next 开发徽标遮挡右上角助手关闭按钮与手机设置入口。测试：Vitest 99 文件 610 测试通过（新增 `execution-mode.test.ts`、store/skills/connector state/runtime/scheduler/server 与 nav/client 断言）；Playwright 42 E2E 通过（3.0m；重写 `agent-sidebar.spec.ts`，更新 `ui-shell`/`connector`/`xray`/`e2e-workbench`/`skills-data-sources`/`zz-data-export-reset`）；`npm run typecheck`、`npm run lint`、`npm run build` 全部通过。边界未变：不改 `.env`，不新增外部依赖，模型 Key/MCP 环境变量不回显，连接器不读取 Cookie/密码，MCP 写入/发布仍只创建待确认任务，演示数据仍仅开发模式展示；四平台 `verifiedAt` 保持 `null`。本地 dev server 验证前已停止，需用户重新 `npm run dev` 查看。
