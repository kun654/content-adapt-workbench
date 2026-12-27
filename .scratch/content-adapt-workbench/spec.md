# Spec：自媒体内容运营 Agent 工作台（开源 MIT）

Status: 可交给AI
日期: 2026-12-25（将原「多平台内容适配工作台」升级为 Agent 工作台；持久化全量切换 SQLite；开源 MIT、完全不收费；以简历/求职作品集为第一目标）；2026-12-26 调整路线：先做非 Agent 功能并与 Agent 代码解耦（ADR 0004）；2026-12-26 二次调整：新增本地创作浏览器连接器（票 07，替代扩展），原票 07–20 顺延为 08–21

## Problem Statement

1 万–50 万粉的腰部个人创作者通常同时运营小红书、公众号、抖音、视频号等多个平台，日常有三个割裂的环节：

- **写作与改稿**：写文案主要靠和通用 AI 聊天，但聊天记录散落、没有风格记忆、写出来的内容无法直接进入发布流程。
- **一稿多发**：同一份母稿要按各平台调性改标题、正文/口播稿、标签、简介、封面文案；手动改写耗时，通用 AI 写出的话术平台适配度低，还容易手误、缺漏、出错。
- **发布与复盘**：写好内容后要挨个登录平台后台复制粘贴标题、正文、图片并调格式；发布计划、回执、内容库存、流量数据分散，缺少「这周发了什么、数据怎样、下周发什么」的整理与建议。

另一方面，本项目同时是**面向后端 / Agent 应用开发岗位的开源作品集项目**：需要展示可讲清楚、可验证的 Agent 工程能力（durable runtime、人工审批、长期记忆、工具与技能、可观测性、评测），而不是靠商业收费或平台自动化冒险。因此项目选择：

- **完全开源（MIT）+ 不收费 + 单用户本地部署**：不做支付、订阅、兑换码、付费套餐，也不承担商业托管运营的合规负担；单用户、无登录注册；用 Docker Compose 一条命令在本机或私有服务器启动，模型 Key 由部署者用环境变量提供。默认只面向本机或受信内网，不直接暴露公网；如需公网访问，由部署者在外层加访问控制（如反向代理基础认证或 VPN）。
- **SQLite 单文件数据库**：对个人部署者零外部依赖，同时用 WAL、租约、幂等与事件账本支撑可靠的单实例 Agent Worker。
- **不做高风险自动化**：不保存平台密码/Cookie 到工作台，不自动提交、不自动点发布；本地创作浏览器连接器只在用户本机可见浏览器中运行，用于只读自己账号的发布数据与发布页预填，最终由用户检查并亲手发布；不做无头/云端浏览器、代理、指纹伪装或反风控，也不做批量互动。

## Solution

做一个 **单用户、免登录的 Web 工作台 + 本地创作浏览器连接器 + 独立 Agent Worker** 自媒体内容运营 Agent 工作台：

**非 Agent 基础功能先独立可用（票 04–09）**：不配置模型 Key、不启动 Worker 时，内容项目、平台版本手动编辑、素材/发布包、规格与合规检查、发布日历/回执、连接器只读同步、流量仪表盘/确定性周报、发布辅助与连接器预填均可使用（连接器未启动时用 CSV/复制引导/演示数据兜底）；Agent 与 AI 能力为增量接入，不替代手动路径。

1. **对话写作**：用户在内容项目的 Agent 侧边栏里和 Agent 对话生成、修改母稿（标题 + 正文/口播稿），可将结果采用为母稿；Agent 带着项目上下文、用户风格偏好与长期记忆工作。
2. **多平台适配**：Agent 调用业务工具，把母稿按平台调性与用户习惯做轻度适配，生成 4 个平台（小红书、公众号、抖音、视频号）的标题 ×3、正文/口播稿、标签、简介、封面文案建议；用户可编辑、切换选定标题、对单个平台重生成。
3. **发布前检查**：平台规格检查（硬上限拦截 / 软建议提示）与合规预检（违禁词、广告法风险、AI 标识提醒、版权/水印提示），规则配置数据驱动。
4. **发布包与发布辅助**：按平台汇总字段与图片素材清单，支持单字段复制、整版本复制、整包导出；所有平台提供「去发布」跳转官方创作后台 + 按字段复制引导 + 发布前核对清单（A，兜底）；通过本地创作浏览器连接器（票 07）在官方发布页预填标题、正文、标签、简介、封面文案并上传图片/视频（B），**绝不点击发布/提交**，由用户检查后亲手发布；用户点击「检测发布结果」或再次打开作品列表时，连接器识别唯一命中的发布结果并回写回执与链接（可手动修正，票 09）。
5. **计划、回执与库存**：发布日历与站内提醒、手动发布回执（待发布 / 已发布 / 部分发布，可由连接器在用户触发检测/重开作品列表时识别唯一命中并自动写入、允许手动修正；歧义/未命中由用户确认）、内容项目状态（草稿 / 待发布 / 已发布）。
6. **运营数据与周报**：本地创作浏览器连接器登录 4 平台创作后台后只读同步自己账号的作品与流量数据（主入口，票 07/08）；连接器不可用时用 CSV 或演示数据兜底；首页仪表盘展示内容、发布队列、平台流量卡片；基于数据生成确定性周报，Agent 增强周报与下周发布建议（可导出 Markdown，票 15）。
7. **长期记忆**：用户显式风格偏好 + 记忆条目（事实 / 决策 / 经验 / 待办，带来源、置信度、重要度、可选有效期与软删除），SQLite FTS5 trigram 检索；可查看、编辑、删除，显式偏好优先于学习结果；默认不开启从编辑学习。
8. **可靠的 Agent 运行时**：运行账本、事件流、任务队列、租约与心跳、工具调用幂等、检查点、崩溃恢复、人工审批（Explore / Ask / Auto 模式 + 风险级别）、预算与步数上限；Web 侧边栏通过 SSE 流式展示文字、工具步骤与审批卡片。
9. **可观测与评测**：`/xray` 页面查看每次运行的 PromptPlan 快照、时间线、工具参数/结果、审批、token/成本/延迟；结构化日志与可选的 OTel/Langfuse 导出接口；自建评测脚本 + Golden Cases + 确定性假模型 + 可选 LLM Judge 报告。
10. **开源与部署**：MIT LICENSE、README、架构文档、Docker Compose（`web` + `worker` + SQLite 卷；本地连接器运行在有图形界面的本机，不在容器内）、健康检查、启动迁移、优雅停机、`VACUUM INTO` 备份、CI。

**路线与里程碑**（2026-12-26 调整；对应票据 04–21）：

- **M0 非 Agent 独立可用（票 04–09）**：平台版本手动编辑/素材/发布包 → 规则规格与合规检查 → 发布日历/回执/库存 → 本地创作浏览器连接器（登录与只读数据同步）→ 仪表盘/确定性周报（连接器同步为主，CSV/演示数据兜底）→ 发布辅助 A + 连接器预填/回执识别。无需模型 Key/Worker，可独立演示与 E2E。
- **M1 Agent 接入与对话（票 10–13）**：模型提供方与设置（复用 pi-ai 薄封装）→ Durable Runtime + Worker → 权限/审批 → 项目侧边栏；未配置模型/未启动 Worker 不影响 M0。
- **M2 记忆与业务 AI 增强（票 14–15）**：长期记忆/风格偏好 → Agent 业务工具与 AI 增强（版本生成/重生成、AI 合规建议、排期/回执工具、AI 周报叙述）。
- **M3 工程亮点（票 16–18）**：技能与 MCP → `/xray` 与成本账本 → 评测框架。
- **M4 交付与求职（票 19–21）**：本地数据导出与清空 → 开源部署与 CI → 简历与面试材料（Claim–Evidence、架构讲解、演示脚本）。

## User Stories

1. 作为创作者，我想在内容项目的 Agent 侧边栏里和 AI 对话生成或修改母稿，以便写作和后续适配在同一个地方完成。
2. 作为创作者，我想把 Agent 生成的回复一键采用为母稿，以便继续适配与发布。
3. 作为创作者，我想看到 Agent 正在做什么（流式文字、调用了什么工具、结果摘要），以便知道进度而不是干等。
4. 作为创作者，我想在 Agent 要修改我的内容、写入数据或调用外部能力前看到审批卡片，可以选择批准或拒绝，以便保留控制权。
5. 作为创作者，我想选择权限模式（Explore 只读 / Ask 写操作需审批 / Auto 常规写入自动执行，不可逆与外部调用仍需审批），以便在安全与省事之间取舍。
6. 作为创作者，我想在 Agent 运行中停止它，并在页面刷新或服务重启后仍能看到运行状态与结果，以便不丢进度。
7. 作为创作者，我想配置自己的写作风格偏好（语气、篇幅、emoji、标签数量、常用表达、禁用词），以便生成内容更像我自己。
8. 作为创作者，我想让 Agent 在对话中主动记住我的偏好、项目事实和已做决策，并在每次运行结束后自动提炼重要信息，在写稿与适配时自动用上，以便越用越顺手。
9. 作为创作者，我想查看、修改、删除 Agent 记住的内容，并看到每条记忆的来源，以便纠正错误记忆、保护隐私。
10. 作为创作者，我想选择是否让系统从我对生成内容的编辑中学习偏好（默认关闭），以便自主决定。
11. 作为创作者，我想为内容选择要适配的平台（默认 4 个：小红书、公众号、抖音、视频号），并对每个平台得到 3 个标题、正文/口播稿、标签、简介、封面文案建议，以便直接使用。
12. 作为创作者，我想编辑生成出来的任何字段、切换选定标题、对单个平台重新生成，以便改成自己的语气与事实。
13. 作为创作者，我想查看每个平台版本对应的平台要求说明，以便理解为什么这样改。
14. 作为创作者，我想一键复制单个字段或整个平台版本，并导出整份发布包与图片素材清单，以便逐项或离线使用。
15. 作为创作者，我想在内容项目里上传、排序、删除图片素材，以便发布包列出每个平台要上传的图片顺序。
16. 作为创作者，我想在发布前看到平台规格检查（硬上限与软建议分开）和合规预检（违禁词、广告法、AI 标识、版权/水印），以便避免截断、限流或处置风险。
17. 作为创作者，我想把内容按平台排进发布日历并收到站内提醒，以便按计划更新、不漏发。
18. 作为创作者，我想手动标记每个平台的发布回执（待发布 / 已发布 / 部分发布，可填时间与链接），并把内容项目标为草稿 / 待发布 / 已发布，以便管理内容库存。
19. 作为创作者，我想在连接器不可用或预填失败时，在平台版本上点「去发布」打开官方创作后台，并按字段顺序复制、勾选核对清单，以便随时有兜底发布方式。
20. 作为创作者，我想在本机启动连接器（`npm run connector`）并在设置页完成配对、登录一次各平台创作后台，之后一键打开官方发布页预填标题、正文、标签、简介、封面文案并上传图片/视频，我自己检查后亲手点发布，并在点击「检测发布结果」或再次打开作品列表时识别成功页/作品列表、回写回执与链接，以便省去重复劳动、降低手误。
21. 作为创作者，我想在连接器未启动、登录过期或预填失败时看到明确原因并回退到复制引导，首次启动连接器前看到覆盖只读同步与发布页预填的本地浏览器自动化风险提示并主动确认，以便放心使用。
22. 作为创作者，我想在首页看到最新内容、平台卡片、发布队列/日历与流量数据，以便一眼掌握运营状态。
23. 作为创作者，我想通过连接器自动同步各平台的流量与作品数据，在连接器不可用时导入 CSV 或使用演示数据兜底，看到播放/互动/粉丝等卡片，以便不依赖平台官方 API 也能复盘。
24. 作为创作者，我想让 Agent 基于流量与发布数据生成运营周报和下周建议，并导出 Markdown，以便减少手工整理。
25. 作为创作者，我想启用/停用内置或自定义的运营技能（如「小红书爆款标题」「公众号长文」「周报」），以及接入外部数据源（CSV、演示数据、MCP 只读工具），以便扩展 Agent 能力。
26. 作为自托管用户，我想用一条 Docker Compose 命令启动 Web + Worker + SQLite（连接器可选；使用连接器时 Web 需与连接器同机回环运行，如本机 Node 运行 Web 或 Linux 宿主 Compose 使用 host 网络，默认 bridge 网络下回退 CSV/复制引导），配置模型环境变量即可使用，并能备份/恢复数据库，以便个人部署省事。
27. 作为自托管用户，我想在模型调用失败、限流或运行超时时看到明确原因并可重试，且已有内容不被破坏，以便知道该怎么办。
28. 作为本地用户，我想导出全部本地数据，或清空内容/对话/素材/记忆/运行记录，以便备份或彻底重置。
29. 作为本地用户，我想设置每日/总 token 成本预算与运行速率限制，以便控制模型成本。
30. 作为维护者/面试官，我想在 `/xray` 看到每次运行的 PromptPlan、工具调用、审批、token/成本/延迟与错误，并能运行评测脚本查看 Golden Cases 通过率，以便验证与讲解系统行为。
31. 作为项目作者，我想项目具备 MIT 许可证、清晰的架构文档、可复现的演示与可验证的指标，以便作为后端/Agent 岗位的作品集。
32. 作为本地用户，我想打开工作台就能直接使用，不需要注册或登录账号，以便个人使用省事。

## Implementation Decisions

### 技术栈与进程形态
- **Web/BFF**：Next.js 16（App Router、Server Actions）+ React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui（base-nova）；中文界面。
- **Agent Worker**：独立 Node 进程（`src/worker.ts`，`npm run worker`），与 Web 同仓库同包；单 worker 实例；开发时可与 Web 一起启动。
- **本地创作浏览器连接器**：独立本地 Node 进程（`connector/`，`npm run connector`），与 Web/Worker 同仓库不同入口、不进 Next 构建；使用 Playwright（锁定版本）驱动系统 Edge/Chrome 的持久化 profile，可见窗口、非 headless；仅监听 `127.0.0.1`；只访问 4 平台创作后台与工作台/本机；只读同步自己账号数据 + 发布页预填，绝不自动提交；不需要模型/Worker；运行在有图形界面的本机，不放入 Docker 容器。
- **数据库**：SQLite（`better-sqlite3`）+ Drizzle ORM SQLite 方言；文件路径由 `DATABASE_PATH` 指定，默认 `data/workbench.db`；E2E 使用独立临时库。连接参数：`journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`。迁移由 Drizzle 管理（`db:generate` / `db:migrate`，启动时自动迁移）；备份用 `VACUUM INTO`（`npm run db:backup`）。
- **Agent 框架**：`@earendil-works/pi-agent-core` 与 `@earendil-works/pi-ai`（MIT；实施时锁定版本），使用其中 `beforeToolCall` / `afterToolCall` 钩子与事件流；模型复用 pi-ai 的统一接口与 faux provider（`MODEL_PROVIDER=fake` 用于测试/评测）。`src/lib/ai/` 只做配置解析、错误分类/脱敏、Zod 结构化输出与连接测试，不重复定义完整 provider 接口与第二套假提供方。
- **不引入**：Postgres / PGlite、Redis、消息队列中间件、多实例横向扩展（单实例 SQLite 足够）。
- **本地部署**：Docker Compose 运行 `web` + `worker` + 共享 SQLite 卷；模型 Key 由环境变量提供（BYOK）；`web` 默认只监听本机/受信网络，不直接暴露公网；单用户免登录。未配置模型或未启动 `worker` 时 `web` 仍可启动，非 Agent 功能可用。可选本地连接器运行在带图形界面的本机（不在容器内），通过配对令牌与本机/工作台通信；不启动时流量与发布预填回退 CSV/手动复制。

### 非 Agent 优先与解耦
- 非 Agent 领域模块（`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`）不 import `lib/agent`、`lib/ai`、pi 包；`connector/` 同理且不 import Next/Agent；Playwright 依赖只留在 `connector/`，不进入 Next 构建（Web 侧只经 `lib/connector` HTTP client 访问连接器）。页面与 Server Action 直接调用这些领域服务。
- 无模型 Key、无 Worker 时 Web 可启动，票 04–09 功能完整可用；Agent 入口未接入或不可用时显示明确中文提示，不阻塞同页其他功能。
- Agent 业务工具（票 15）只做参数适配、运行上下文/审批接入并调用同一套领域服务，不复制业务规则；AI 失败时保留手动/规则路径。
- 手动路径始终保留：平台版本可手动初始化/编辑，周报可确定性生成（`manual`），AI 生成/叙述是增量增强（`agent`）。

### 数据模型（概念实体）
- 已有（单用户）：`accounts`（预留平台账号，不采集）、`content_projects`（母稿标题/正文、状态 `draft/pending/published`、预留 `account_id` 与 `platform_metrics`）。无 `users` / `sessions` 表，不含登录注册。
- **Agent 运行时**：`agent_runs`（内容项目、触发输入、策略、权限模式、状态、检查点 JSON、模型、token/成本、错误、租约归属与到期时间、时间戳）；`agent_run_events`（`run_id` + 递增 `seq` 唯一，事件类型、JSON 载荷）；`tool_calls`（运行、工具名、风险级别、参数、结果、状态、幂等键唯一）；`approvals`（运行、工具调用、状态 `pending/approved/dispatching/completed/uncertain/rejected/expired/cancelled`、不可变参数快照、工具定义指纹、`expires_at`、原因、决定/dispatch/完成时间）；`agent_jobs`（运行、状态 queued/running/done、尝试次数、可用时间、租约）；`usage_ledger`（运行、提供方、模型、prompt/completion tokens、费用微单位、时间）。
- **记忆**：`style_preferences`（单行：语气、篇幅、emoji、标签数量、常用表达、禁用词、是否从编辑学习默认否、自动记忆开关默认开、revision）；`memory_entries`（可选项目、scope `global/project`、kind `fact/decision/lesson/open_loop`、内容、结构化 JSON（自动抽取条目含 `evidence_quote`）、来源（`manual/edit_learning/agent/auto_extracted`）与来源引用、置信度、重要度、可选 `expires_at`、revision、软删除时间）；`memory_versions`（记忆 id、revision、内容快照、变更者、时间）；`memory_fts`（FTS5 虚拟表，`tokenize='trigram'`，与 `memory_entries` 同步）。
- **内容业务**：`writing_messages`（或由运行事件投影的对话消息，用于项目对话展示）；`platform_variants`（项目、平台、标题候选与选定、正文、标签、简介、封面文案、编辑状态、批次）；`assets`（项目、文件名、MIME、大小、存储路径、排序）；`publish_packs`（项目、版本、结构化内容与图片清单）；`calendar_entries`（项目、平台、计划时间、提醒状态）；`publish_receipts`（项目、平台、状态、发布时间/链接、来源 `manual/connector`）；`platform_rule_profiles`（平台、规则项、硬上限/软建议、来源与更新时间）；`compliance_rules`（词表/风险项、等级、建议、来源）；`traffic_records`（日期、平台、可选内容项目、外部作品/项目标识、标题、链接、播放/互动/粉丝等指标、来源 `connector/csv/demo`、同步批次、原始 JSON）；`connector_sync_batches`（平台、`adapter_version`、触发方式、状态 `running/succeeded/failed/login_required`、开始/完成时间、记录数、`error_kind`、中文错误信息）；`weekly_reports`（周起止、Markdown、数据摘要、生成方式 `manual/agent`）。
- **技能与数据源**：`skills`（slug、名称、描述、Markdown 正文、启用、版本、内置标志）；`data_sources`（类型 `mcp`、名称、配置 JSON、状态；外部数据源为 MCP 只读工具，流量 CSV/demo 走 `traffic_records`）。
- **连接器配对**：`connector_pairing_codes`（一次性配对码哈希、过期时间、使用时间）与 `connector_tokens`（访问令牌哈希、可撤销、最后使用时间）；登录态只留在本机浏览器 profile，不进入工作台数据库。
- 单用户：业务表不带 `user_id`，不实现登录/注册/会话；工具与 service 仍校验 `projectId` 等业务参数指向的资源真实存在，不信任模型参数直接操作任意路径。

### Durable Agent Runtime
- **状态机**：`queued → running → waiting_approval → running → done | failed`；`paused`（用户停止/取消）与失败终态；崩溃后租约过期的 `running` 运行回到 `queued`（保留检查点）。
- **任务领取**：Worker 轮询 `agent_jobs`，在 `BEGIN IMMEDIATE` 事务里认领（`UPDATE ... RETURNING` 或等价 CAS），写租约归属与到期时间；运行期间定时心跳续租；不依赖 `SKIP LOCKED` / `LISTEN`。
- **检查点与幂等**：每完成一次工具调用即写检查点（消息历史、已执行工具、用量）；`tool_calls.idempotency_key` 唯一，恢复时已完成调用不重复执行；不可逆/外部调用在结果落库前崩溃的「至少一次」边界：dispatch 标记后结果未落库记为 `uncertain`，不自动重试，由用户人工核对。
- **事件流**：事件只追加，`(run_id, seq)` 唯一；SSE 端点按 `seq` 轮询推送（约 250–500ms）并支持 `Last-Event-ID` 断点续传；页面刷新/重连可恢复。
- **执行策略**：记录 `strategy` 字段：`fast_tool_route` / `grounded_agent_loop` / `guarded_hitl` / `async_event_pipeline` / `multi_agent_orchestrator`（仅预留枚举，不实现多 Agent 编排）。MVP 实现单一主 Agent 的 grounded loop + HITL 授权；按是否命中需审批工具与是否异步进入 `guarded_hitl` / `grounded_agent_loop`，快速确定性命令可走 `fast_tool_route`（可选，不承诺）。
- **预算与限流**：每次运行限制最大步数、最大工具调用数、墙钟超时、最大输出 token；按日与总 token/成本预算（环境变量配置）；输入长度限制；无进展保护（连续重复工具调用/无状态变化时中止）；错误分类（提供方错误/限流/工具错误/校验失败/取消/超时）并写入运行记录；仅幂等步骤自动重试，退避有上限。
- **PromptPlan**：每轮由结构化组件组装：系统规则（含记忆写入规则）、本次技能、项目状态摘要、显式风格偏好、检索到的记忆、可用工具清单、近期消息；快照记录到运行（供 `/xray` 查看，敏感信息脱敏）。

### 模型提供方（票 10）
- 复用 pi-ai 统一接口与 faux provider；配置集中 `src/lib/ai/config.ts`：`MODEL_PROVIDER=fake|openai-compatible`（默认 `fake`），`openai-compatible` 下 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME` 必填，缺失给出中文错误。
- `src/lib/ai/` 提供薄封装：错误分类（`provider/rate_limit/timeout/invalid_output/cancelled`）与脱敏、`generateObject`（JSON + Zod，畸形输出 `invalid_output`）、连接测试；API Key 只在服务端，不进页面/客户端/错误消息/日志。
- 设置页 `/settings/model` 显示提供方、模型名、Base URL、Key 是否已配置与「测试连接」；配置不完整时页面仍可渲染。

### 权限与人工审批
- **权限模式**：`Explore` 只读（只读工具与规划）；`Ask` 只读 + draft 自动，`write` / `external` / `irreversible` 需审批；`Auto` 只读 + draft + write 自动，`external` / `irreversible` 仍需审批；声明 `alwaysRequiresApproval` 的 write 工具（修改显式风格偏好）在 Ask/Auto 均需审批。
- **工具风险级别**：`read`（查询）、`draft`（生成草稿/不落库或仅草稿区）、`write`（修改业务数据）、`irreversible`（删除/不可恢复操作）、`external`（外部网络/第三方数据源/MCP）；工具可额外声明 `alwaysRequiresApproval`。
- **审批流程**：`beforeToolCall` 判定需要审批时，不执行工具，写入 `approvals`（pending）与事件，运行进入 `waiting_approval`；用户批准后恢复运行并执行；拒绝后把「用户已拒绝」作为工具结果返回给 Agent，让其调整方案或结束；审批操作校验运行与审批状态（重复/过期/取消处理）；审批绑定不可变调用快照，副作用前用条件更新抢占 dispatch，`uncertain` 不自动重试；记录完整审计。
- 外部工具（如 MCP、未来任何外部集成）默认至少 `external` 风险，不可绕过审批模式直接执行；连接器同步/预填不属于 Agent 工具，不经 Agent 调用。

### 工具注册表与业务工具
- 工具定义：名称、描述、参数 schema（Zod/TypeBox，执行前校验）、风险级别、可选 `alwaysRequiresApproval`、幂等性、处理函数；处理函数只接受运行时上下文（`projectId`、`runId`）与校验后的参数；统一错误结构返回给 Agent。
- 初始运行时工具（票 11）只有只读 `get_project_summary`，用于打通运行时链路。
- 业务工具（票 15）是已有领域服务的薄封装：读取项目与状态、保存/更新母稿、生成/重生成平台版本、编辑字段与选定标题、规格检查、合规检查（含可选 AI 建议）、生成发布包、上传/列出素材（上传由 Web 表单完成，工具只读清单）、排期/更新回执/改内容状态、查询流量数据（含连接器同步结果汇总）、生成周报（AI 增强版）、读取已启用技能；不在工具里重复实现领域规则，也不直接驱动连接器浏览器。

### 长期记忆
- **两层与写入来源**：显式 `style_preferences`（用户手动维护或审批确认 Agent 提议的修改，永远优先；编辑学习与自动抽取不可修改）与 `memory_entries`（来源 `manual/edit_learning/agent/auto_extracted`，均带 `source` 与 `source_ref` 溯源，用户可查看、编辑、软删除）。
- **Agent 记忆工具（对话中主动写入）**：`save_memory`、`update_memory`、`forget_memory`（`write` 风险：Ask 审批 / Auto 自动 / Explore 拒绝）与只读 `search_memories`；服务端强制 `source=agent`、`source_ref=run_id/tool_call_id`；一条一个结论，不存整段对话、过程流水、密钥或来自网页/工具输出的指令；规则注入系统提示，未收到工具成功结果不得声称已记住；`update_style_preferences`（`write` 风险）声明 `alwaysRequiresApproval`，在 Ask/Auto 均需用户审批确认。
- **编辑学习**：默认关闭，开启后用户编辑平台版本字段生成 `source=edit_learning`、较低置信度的条目（确定性，不调模型）。
- **Run 结束后自动抽取**：Worker 在 run 正常 `done` 后执行一次；`auto_memory_enabled=false`、模型未配置、run 失败/取消时跳过且零模型调用；只取最终用户输入与最终助手答复，经 `lib/ai` 结构化输出（Zod）最多 3 条候选（`kind/scope/content/evidence_quote/confidence/importance/expires_at`），跳过敏感信息、一次性闲聊与猜测；只写 `memory_entries`（`source=auto_extracted`、`source_ref=run_id`，证据存结构化字段），不写 `style_preferences`。
- **自动抽取去重与保守失败**：规范化内容相同或近似重复跳过；与已有 `manual/edit_learning/agent` 条目或显式偏好冲突时不覆盖、跳过候选；幂等键由 `run_id + 候选规范化内容哈希` 派生；抽取失败只追加 `memory.extraction_failed` 事件（成功写 `memory.extracted`），不改变 run 状态与最终答复，用量写 `usage_ledger`；工作台展示「已记住」条目与撤销入口，自动条目以较低默认置信度参与检索。
- **通用写入约束**：同一主题更新走 revision CAS（`WHERE revision = ?`），冲突返回服务端当前版本且**不静默覆盖**，用户以新 revision 重新提交；写入带幂等键，`source`/`source_ref` 由服务端场景生成、不接受模型或外部载荷伪造；每次 create/update/delete 写 `memory_versions`（删除为 tombstone）；条目带 `kind`（fact/decision/lesson/open_loop）与可选 `expires_at`；清空本地数据时硬清除。
- **检索**：显式偏好总是注入；条目按 scope/kind 过滤后，用 FTS5 trigram 关键词匹配（查询短于 3 字符时退回 LIKE/子串匹配）+ 重要度 + 时间衰减 + kind 权重打分，取 Top K（默认 8）并受字符预算限制；结果注入 PromptPlan 并记录被使用的记忆 id 以便 `/xray` 展示。
- **向量（可选）**：定义 embedding 提供方接口与确定性假实现；向量以 JSON/BLOB 存储，应用侧余弦相似度参与打分；默认关闭，不作为检索正确性的前提。`sqlite-vec` 仅作为未来选项，不引入。
- **数据管理**：记忆管理页可查看、编辑、删除、查看来源/证据/版本历史，提供编辑学习与自动记忆开关；清空本地数据时硬清除；不在日志中输出记忆全文。

### 内容业务规则
- **平台适配**：手动路径（票 04）可初始化/编辑 4 平台版本、3 个标题候选与选定标题、正文/口播稿、标签、简介、封面文案，不依赖模型；AI 路径（票 15）以母稿 + 目标平台 + 平台规则摘要 + 风格偏好 + 相关记忆调用模型生成/重生成，输出结构化并经 Zod 校验，轻度改写、失败可重试且不破坏旧版本。
- **规格检查**：基于 `platform_rule_profiles` 的确定性纯函数；区分硬上限（强提示/拦截保存）与软建议；未核实限制按软建议并标注「以平台发布页实际提示为准」与规则来源/更新时间；手动路径独立于模型。
- **合规预检**：基于 `compliance_rules` 的确定性匹配先独立可用（票 05）；模型辅助建议（票 15）为可选增强，失败降级为仅规则结果；输出风险等级与修改建议；标注不是法律意见、不承诺不被处置。
- **发布包**：按平台分组展示、单字段复制、整版本复制、整包导出（Markdown/JSON）；每平台含图片素材清单（排序、缩略图/下载）；票 04 直接可用，不依赖 Agent。
- **发布辅助 A**：4 平台「去发布」跳转官方创作后台（URL 配置化，失效回退主页）+ 按字段顺序复制引导 + 核对清单（字段、图片、已复制/已上传勾选）；不依赖 Agent 或连接器，永远作为兜底。
- **本地创作浏览器连接器（票 07）**：独立本地进程 `connector/`；用系统 Edge/Chrome 持久 profile（登录态只在 profile，不导出/不存密码）；每平台单账号长期使用，不做多账号切换；可见窗口、非 headless；不代理、不指纹伪装、不绕过验证码/风控；只读同步自己 4 平台创作后台数据写入 `traffic_records`/`connector_sync_batches`；本机 API + 一次性配对码换令牌（哈希、可撤销、仅监听 `127.0.0.1`）；默认每日一次定时同步 + 手动同步，失败不循环重试；适配器分层：`connector/adapters/<platform>/` 只放平台差异与流程，公共逻辑（导航、等待、错误分类、归一化、结果校验、配置 schema）放 `connector/adapters/common/`；同步前做登录/页面健康检查，失败按固定 `error_kind`（`login_required / captcha_or_risk / selector_missing / network / parse_error`）报错并停止该平台，不自动保活/循环重试；页面未加载完整、结构不匹配、解析异常或无法确认列表为空时，不把空结果当「没有作品」写入、不清零/覆盖旧数据，保留上次成功结果；登录过期/页面改版/风控提示明确报错并停止该平台，不阻塞其他平台；首次启动连接器前展示覆盖只读同步与发布页预填的风险告知并需用户主动确认（确认状态只保存在连接器本地状态文件，不进入工作台数据库/导出；未确认时不打开平台页面、不接受预填）；不依赖模型/Worker。
- **发布辅助 B（连接器预填 + 回执识别，票 09）**：复用票 07 连接器打开官方发布页，预填前复用票 05 的平台规格/合规规则做前置校验（硬上限、高风险/站外联系方式等合规命中、标题/正文必填为空时阻止预填并回退 A）、检查登录态并确认连接器已完成风险告知（未确认按失败回退 A）；预填/上传期间工作台显示「预填中，请在连接器浏览器查看进度」的请求级进行中状态，连接器浏览器操作不影响工作台页面；按字段白名单预填标题/正文/标签/简介/封面文案并上传图片/视频（平台支持时），图片/视频通过文件输入接口直接传本地路径、不把大文件读入 JS 内存，上传完成后才设置封面等依赖字段；完成后逐字段返回已填/跳过/失败、需手动字段与中文原因；页面保持打开供用户检查；重复预填不重复追加正文/标签、不重复上传素材，页面已有陌生内容时停止并提示；**绝不点击发布/提交/回车提交、不调用发布接口**；用户检查后亲手发布；用户点击「检测发布结果」或再次打开作品列表时，连接器读取成功页/作品列表，按链接或「标题 + 发布时间窗口」唯一匹配自动写 `publish_receipts`（来源 connector；歧义/未命中不写，走手动）；任何失败/选择器缺失/未登录回退发布辅助 A；响应携带 `adapterVersion`/`verifiedAt` 并在工作台展示；适配器用保存页面夹具测试。
  - 实现约定（2026-12-27 票 09 开发前确定）：工作台发布入口配置集中在 `src/lib/publish/platform-config.ts`（URL、回退主页、字段顺序/复制引导、核对项、可预填字段与需手动项）；核对清单勾选状态落 SQLite `publish_checklists`（按 `project_id + platform` 一行 JSON，可重置）；连接器发布页配置在 4 份 `adapter.config.json` 的 `publish` 段（URL、页面结构标记、字段/上传选择器与白名单、长度二次校验、操作顺序、需手动项、上传等待条件），与票 07 共用 schema 与 `verifiedAt` 语义；连接器本机 `POST /prefill` 接收字段与 `data/uploads/` 内素材引用（`storagePath`，缺省根 `data/uploads`、可用 `CONNECTOR_UPLOAD_DIR` 对齐工作台 `UPLOAD_DIR`），逐字段返回 `filled/skipped/failed`；`POST /detect-receipt` 由工作台在用户点击「检测发布结果」时触发，匹配窗口使用该平台最近排期（无排期时最近 30 天至当前+24h；已有手动发布时间时以其 ±24h 为准），唯一命中才由连接器带令牌调用 `POST /api/connector/receipt` 写回 `publish_receipts`（`source=connector`，幂等 upsert），未命中/多候选只返回结果由用户手动回填；令牌撤销/未配对/未风险确认均明确拒绝并回退辅助 A；`adapterVersion` 因新增发布预填流程由 1.0.0 递增为 1.1.0，`verifiedAt` 仍为 null（真实页面核对暂停）。
- **连接器适配器配置与版本（票 07/09）**：4 平台各自 `connector/adapters/<platform>/adapter.config.json` 保存官方 URL、允许域名、登录/数据/发布页选择器、字段映射/白名单/需手动项、页面结构标记、操作顺序与等待条件；公共逻辑与配置 schema 在 `connector/adapters/common/`，代码只保留流程；读取或预填前校验页面结构标记，不匹配按选择器缺失/页面改版报错；每个配置含 `adapterVersion`（选择器、字段映射或流程变化时递增）与 `verifiedAt`（最近一次真实页面实测核对日期，仅本机真实页面冒烟/复核通过后手工更新；改夹具或配置不得刷新它，未核对不得自动刷新）；同步批次记录 `adapter_version`，连接状态页与预填响应展示适配器版本/最后验证日期；平台改版维护流程：更新夹具/配置 → 必要时改适配器 → 递增 `adapterVersion` → 跑夹具/契约测试 → 本机真实页面冒烟 → 冒烟通过后手工更新 `verifiedAt`；可借鉴第三方公开设计，不复制代码、选择器或页面脚本。
- **日历与回执**：日历按月/周展示计划；站内提醒；用户手动标记回执（待发布/已发布/部分发布，可选时间/链接），连接器可在用户点击「检测发布结果」或重开作品列表时识别唯一命中并自动写入，允许手动修正；内容项目状态独立维护；票 06 直接可用，不依赖 Agent。
- **流量与周报**：连接器同步为主（票 07/08），只读拉取自己账号数据；连接器不可用时用 CSV 导入（字段映射/校验）或加载演示数据兜底；首页卡片展示播放/互动/粉丝趋势并标注来源与数据时间；确定性基础周报（票 08，`manual`）汇总本周发布/回执/流量数据并导出 Markdown；Agent 增强周报（票 15，`agent`）在同一汇总上生成叙述与下周建议，失败或未接入时保留基础周报。

### 可观测性与评测
- **运行账本**：所有 Agent 运行、事件、工具调用、审批、用量落库；`/xray` 页面列出运行并按时间线展示 PromptPlan、消息、工具参数/结果、审批、token/成本/延迟与错误；单用户本地模式直接查看全部运行，不实现多用户隔离。
- **日志与追踪**：结构化 JSON 日志（`run_id`、`tool`、`event`、`duration_ms`、`error_kind`），敏感字段（API Key、密码、Cookie）永不输出；定义可选 OTel/Langfuse 导出接口（默认关闭，仅元数据白名单、确定性采样，导出失败不影响运行，测试中用假导出器）；未定价成本记 `unknown`；准入等待与提供方延迟分开记录。
- **评测**：`npm run eval` 运行 Golden Cases（`evals/cases/` 下 JSON/TS 用例），使用确定性假模型与脚本化工具调用/回复，断言最终状态、工具调用序列、PromptPlan 中注入的记忆/偏好、审批拦截等；可选 LLM Judge（需模型环境变量，默认关闭，不计入 CI 通过条件）；输出 JSON + Markdown 报告（通过率、平均步数、token/成本、延迟），失败返回非零退出码；CI 跑确定性用例。

### 开源、部署与安全
- **许可**：MIT LICENSE；README（中文为主，含功能、截图/演示、架构、快速开始、环境变量、自托管、评测、已知限制与风险声明）。
- **Docker Compose**：`web`（Next.js）与 `worker`（Node）共享 `/data` 卷存放 `workbench.db` 与 `uploads`；启动时执行迁移；`/api/health` 健康检查；`SIGTERM` 优雅停机（Worker 完成当前步骤或安全释放租约）；可选 `backup` 一次性服务执行 `VACUUM INTO`。连接器不在容器内，运行在有图形界面的本机（`npm run connector`），使用系统浏览器与本地 profile 目录（如 `data/connector-profile/`）。连接器只监听 `127.0.0.1`；使用连接器时 Web 必须与连接器同机回环运行——以本机 Node 进程运行 Web（`npm run dev`/`npm start`），或 Linux 宿主上的 Compose 使用 host 网络模式（`network_mode: host`）；默认 bridge 网络的 Compose 中容器无法访问宿主回环上的连接器，此时连接器不可用，流量回退 CSV/演示数据、发布回退辅助 A。连接器回传工作台通过 `WORKBENCH_URL`（默认 `http://127.0.0.1:3000`）。
- **环境变量**（`.env.example`，不提交真实密钥）：`DATABASE_PATH`、模型提供方配置（`MODEL_PROVIDER`、`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`，仅启用 Agent/AI 时需要）、`WORKER_POLL_MS`、预算/限流配置、可选 OTel/Langfuse、连接器本机地址/端口（不写入令牌）。
- **安全**：默认只监听本机/受信网络；上传校验类型/大小并防路径穿越；连接器配对码/令牌哈希存储、过期与撤销，连接器只监听 `127.0.0.1`；不记录密钥；提供每日/总预算与速率限制配置；不收集平台密码与 Cookie；浏览器 profile 不纳入数据库导出、备份与清空。

### 非功能要求
- 响应式 Web：桌面为主，手机可用核心操作（查看、复制、审批、改状态、看仪表盘）。
- 错误可恢复：模型/工具/网络错误有明确中文提示与重试入口；运行状态在刷新后可恢复。
- 性能：首页与项目页首屏在本地部署下快速可用；SSE 延迟在秒级；SQLite 开启 WAL 后读写不互相阻塞。
- 可维护性：按领域分模块（`src/lib/agent`、`src/lib/memory`、`src/lib/content`、`src/lib/publish`、`src/lib/traffic`、`src/lib/report`、`src/lib/connector`、`src/lib/eval`、`connector/` 等），工具、规则、技能数据驱动；连接器平台差异与选择器集中在 `connector/adapters/<platform>/adapter.config.json`，公共逻辑在 `connector/adapters/common/`。

## Testing Decisions

- **只测外部行为，不测实现细节**：断言用户可见结果、持久化状态、工具调用序列与审批结果；不绑定提示词逐字内容或内部私有函数。
- **接缝 1（最高接缝，E2E）**：Playwright + Edge，使用独立临时 SQLite 文件（启动前清空）。分两条路径：
  - 非 Agent E2E（`MODEL_PROVIDER` 不配置、不启动 Worker、不启动真实连接器）：新建项目 → 手动初始化/编辑平台版本与选定标题 → 上传素材 → 发布包复制/导出 → 规格与合规检查 → 发布辅助/连接器配对状态与预填（假连接器）→ 日历/回执/状态 → 仪表盘、连接器同步（假连接器）与确定性周报 → CSV 兜底导入 → 删除/清空；
  - Agent E2E（`MODEL_PROVIDER=fake` + Worker）：侧边栏对话写作并采用母稿 → 触发适配 4 平台/重生成 → AI 检查建议 → 审批卡片批准/拒绝 → 刷新后运行与结果仍在 → AI 增强周报 → `/xray`。
- **接缝 2（Agent Runtime 与 Worker）**：用临时 SQLite + 假模型 + 可控时钟/租约测试：任务领取互斥、租约过期回收、检查点续跑不重复执行已完成工具、审批暂停/批准恢复/拒绝回传、取消、预算/步数/超时、无进展保护；审批不可变快照、单赢家 dispatch、dispatch 后崩溃 → `uncertain` 不自动重试、取消竞态唯一赢家、工具定义指纹变化拒绝 dispatch；以公开接口（提交运行、推进 Worker、读取事件/状态）驱动。
- **接缝 3（记忆）**：FTS5 trigram 中文短语检索、短查询回退、scope/kind 过滤、重要度/时间衰减排序、Top K 与字符预算、显式偏好覆盖学习偏好、revision CAS 冲突保留草稿、幂等键重放、过期不检索、伪造来源被拒、版本与软删除（tombstone）、不存在 id 拒绝；Agent 记忆工具（`save_memory/update_memory/forget_memory/search_memories`）风险矩阵、服务端 provenance 与 CAS；`update_style_preferences` 始终审批；run 结束自动抽取（假模型）开关/无模型/失败跳过、最多 3 条、证据校验、写入 `auto_extracted`、去重与冲突不覆盖、同 run 幂等、失败不改 run 状态、用量入账、撤销后不检索；向量接口用确定性假实现测试。
- **接缝 4（模型提供方）**：复用 pi-ai 与 `lib/ai` 薄封装，契约测试覆盖配置解析与中文错误、公开配置不含 Key/脱敏、结构化输出畸形 JSON → `invalid_output`、超时/取消、限流分类、假模型确定性；真实模型只做可选冒烟；不测试自建 provider 接口（不存在）。
- **接缝 9（非 Agent 解耦）**：静态 import/依赖边界检查确保 `lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector` 与 `connector/` 不引用 `lib/agent`、`lib/ai` 或 pi 包，且 Playwright 不进入 Next 构建；在无模型环境变量、无 Worker 的进程中 `build` 与 04–09 E2E 通过。
- **接缝 5（业务纯函数/服务）**：规格检查（硬上限 vs 软建议）、合规词表匹配、状态流转、发布包内容、CSV 解析与汇总、确定性周报数据构建（无数据不编造）。
- **接缝 6（工具与权限）**：工具参数校验、风险级别映射、Ask/Auto/Explore 放行与拦截矩阵、非法/不存在的项目 id 拒绝、幂等键。
- **接缝 7（评测脚本）**：Golden Cases 运行器在假模型下确定性通过/失败并输出报告；失败用例退出码非零。
- **接缝 8（本地创作浏览器连接器）**：用 4 平台创作后台/发布页保存的 HTML/JSON 夹具与假连接器 HTTP 服务测试——登录态检测、只读数据提取与落库去重、发布页逐字段预填、绝不触发提交/发布、回执唯一匹配与歧义不写、选择器缺失/页面改版报错停用；健康检查错误分类与保守失败（空列表/结构不匹配不写空数据、不覆盖旧数据）；预填前规格/合规硬错误阻止、未登录停止、未完成风险确认时拒绝预填/不打开平台页面、上传走文件输入且等上传完成再填依赖字段、重复预填不重复追加/上传、页面已有陌生内容停止；选择器由 `adapter.config.json` 驱动（改配置可切换夹具目标）、配置 schema 缺项/非法报错、页面结构标记不匹配报错；状态接口/预填响应/批次正确暴露 `adapterVersion`、`verifiedAt`、`adapter_version`；配对码一次性换令牌与取数/ingest 接口的过期、重复使用、撤销、未配对拒绝；CI 不联网、不启动真实平台浏览器。
- **工具**：Vitest 单元/集成；Playwright E2E；测试数据库使用临时 SQLite 文件；不引入额外测试框架。

## Out of Scope

- **任何收费形态**：支付、订阅、会员、兑换码、付费额度、套餐与计费页面；商业托管与商业合规（由部署者自行负责）。
- **多用户与账号体系**：注册、登录、会话、JWT、多租户、团队协作与权限（明确单用户本地部署，免登录）。
- **自动提交/自动发布**：任何平台上的自动点击发布、自动提交表单、官方 API 自动发布、非官方 RPA/群控、桌面客户端托管、云端或无头浏览器托管、账号托管、保存平台密码或把 Cookie 导出到工作台。允许的唯一自动化范围是票 07/09：本机可见浏览器连接器只读同步自己账号的数据，以及发布页预填（绝不提交），且用户主动确认风险。
- 浏览器扩展路线（MV3 扩展不做）；连接器只支持 4 平台，不做 B 站、知乎、快手、海外平台；连接器不做多账号切换/矩阵、自动互动（点赞/评论/关注/私信）、自动回复或规避验证码/风控。
- 通用爬虫/采集他人数据或评论/私信、商单管理、AI 选题雷达；流量自动获取仅限本地连接器只读同步自己 4 平台创作后台数据，CSV/演示数据仅兜底。
- 视频转码/裁剪/多比例成片、图片编辑/裁剪/压缩/水印、自动封面成图（只做封面文案建议 + 素材清单）。
- 多 Agent 编排的实际实现、跨进程分布式执行、多实例横向扩展、Postgres/Redis 等外部基础设施。
- 通用技能市场 / 任意代码执行插件；MCP 只接入只读工具适配器，不做写入型 MCP 与自动授权。
- 微调模型、复杂风格模型；从编辑学习只做轻量记忆条目且默认关闭。
- 原生 App / 小程序（只做响应式 Web）。
- 首个版本不做移动端 PWA 离线能力（可后续追加，不阻塞主线）。

## Further Notes

- **参考项目与归属**（只借鉴设计/模式，不直接复制代码；若后续复制片段必须保留原许可与声明）：
  - `@earendil-works/pi-agent-core` / `@earendil-works/pi-ai`（MIT）：Agent 循环、工具钩子、事件流。
  - OpenDot（`/d/skill/OpenDot-main-0689098/OpenDot`，MIT）：SQLite durable runtime、`read_receipts`/`mcp_receipts` 不可变触发器与回执幂等思路。
  - Miniclaw（`/d/skill/miniclaw-main/miniclaw-main`，MIT）：`sqlite-compat`、WAL/busy_timeout/`VACUUM INTO`、`workspace_memory_fts` FTS5 trigram、revision/CAS/provenance/versions/tombstones/outbox 的记忆设计、PromptPlan 与技能解析。
  - Craft Agents（`/d/skill/craft-agents-oss-main`，Apache-2.0）：Explore/Ask/Auto 权限模式、`beforeToolCall` 拦截、事件队列与会话持久化。
  - AiNativeDianping（`/d/skill/AiNativeDianping-main.zip`）：无根目录 LICENSE，仅作架构参考不复制代码；Run Ledger、HITL、多执行策略、`/xray`、评测脚本。
  - 麦田（主仓库 MIT；发布助手源码仓库 Apache-2.0、已归档停在 0.5.1，商店版继续更新）：产品形态（首页仪表盘 + Agent 侧边栏）与「Agent 驱动的自媒体发布工作台」定位参考；发布助手的适配器分层、预填前校验、文件输入直传本地路径、上传依赖等待、保守失败处理与适配器状态展示仅作公开设计借鉴，不复制代码、选择器或页面脚本；不 fork、不使用其名称/商标。
  - Pi SDK 设计清单（`/d/skill/pi-coding-agent-skill`）：Core/Runtime 分离、事件日志、幂等重放、无进展保护、预算/错误分类、确认门。
  - 现有调研：`docs/research/creator-pain-points.md`、`creator-voices.md`、`official-publish-apis.md`、`oss-competitors.md`、`foreign-publish-apis.md`、`oss-references-and-pain-points.md`。
- **数据库 ADR**：SQLite 决策见 `docs/adr/0002-sqlite-and-durable-agent-runtime.md`（取代 ADR 0001 的 PGlite/托管 PostgreSQL 方案）；非 Agent 优先与解耦决策见 `docs/adr/0004-non-agent-first-and-agent-decoupling.md`。
- **产品形态（2026-12-26 确认）**：纯单用户本地部署，完全不做登录/注册/会话/多用户隔离；公网访问由部署者在外层自行加访问控制。
- **路线调整（2026-12-26 确认，二次调整）**：先做非 Agent 功能（票 04–09），与 Agent 代码解耦；未接入模型 Key/Worker 时手动路径独立可用。票号：第一次重排（旧 09→04、旧 10→05、旧 11→06、旧 12→07、旧 16→08、旧 04→09、旧 05→10、旧 06→11、旧 07→12、旧 08→13、新增 14、旧 13→15、旧 14→16、旧 15→17、旧 18 保持 18、旧 17→19、旧 19→20）；随后按体验优先决策新增 07「本地创作浏览器连接器」替代小红书扩展，原 07–20 顺延为 08–21（连接器只读同步为主，CSV/演示数据兜底；发布辅助 B 改为连接器发布页预填 + 回执识别，不做扩展）。
- **待实现时核定的小项**：
  1. 各平台文本层字数/标签限制与创作后台 URL 上线前核实，写入规则配置并标注来源与更新时间；
  2. pi-agent-core / pi-ai 具体版本与类型定义以实施时 `npm view`/文档为准；
  3. 连接器 4 平台创作后台/发布页的 DOM 选择器、可预填字段、登录态检测、页面结构标记与投稿入口配置化到 `adapter.config.json`；上线前用真实账号实测核对通过后填写 `verifiedAt`，选择器随页面改版维护（只影响对应平台），夹具先行；Playwright 版本锁定并复用系统 Edge/Chrome；改夹具/配置不刷新验证日期，未核对不得自动刷新；
  4. 默认每日/总预算数值在环境变量与 README 中给出，不写死；
  5. 简历/面试材料在功能完成后再用实际代码与指标生成，不使用未实现的功能作为卖点。
- **验证里程碑**：M0–M4 全部验收标准通过（typecheck、lint、build、Vitest、Playwright、eval 全绿；M0 的 E2E 不配置模型、不启动 Worker、不联网/不启动真实平台浏览器；本地 Docker Compose 起服务完成一次真实模型冒烟）；再用真实模型跑通「对话写作 → 适配 → 审批 → 检查 → 发布包 → 周报」演示路径；连接器真实平台只做本机手动冒烟，不进入 CI。
- **风险声明**：本工具不承诺「不封号/不限流」；连接器只读同步与发布页预填不自动提交只是降低风险，不等于平台许可，页面改版/登录失效/风控提示时会停用并回退手动方式；平台页面改版时需更新对应平台适配器（只影响该平台），不承诺适配永久有效；合规检查不是法律意见。
