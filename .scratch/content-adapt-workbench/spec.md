# Spec：自媒体内容运营 Agent 工作台（开源 MIT）

Status: 可交给AI
日期: 2026-12-25（将原「多平台内容适配工作台」升级为 Agent 工作台；持久化全量切换 SQLite；开源 MIT、完全不收费；以简历/求职作品集为第一目标）；2026-12-26 调整路线：先做非 Agent 功能并与 Agent 代码解耦（ADR 0004）；2026-12-26 二次调整：新增本地创作浏览器连接器（票 07，替代扩展），原票 07–20 顺延为 08–21；2027-01-01 新增零构建 MV3 浏览器扩展真实自动发布（票 39，替代原连接器扩展路线），本地连接器继续负责只读数据同步与复制兜底；2027-01-02 完成 Electron 技术验证 spike（票 40，仅报告，不改变产品形态/生产依赖）；2027-01-02 新增一键启动器与 README 展示升级（票 41，本地 Web 形态 + 跨平台启动/停止脚本，不引入 Electron 生产依赖）

## Problem Statement

1 万–50 万粉的腰部个人创作者通常同时运营小红书、公众号、抖音、视频号等多个平台，日常有三个割裂的环节：

- **写作与改稿**：写文案主要靠和通用 AI 聊天，但聊天记录散落、没有风格记忆、写出来的内容无法直接进入发布流程。
- **一稿多发**：同一份母稿要按各平台调性改标题、正文/口播稿、标签、简介、封面文案；手动改写耗时，通用 AI 写出的话术平台适配度低，还容易手误、缺漏、出错。
- **发布与复盘**：写好内容后要挨个登录平台后台复制粘贴标题、正文、图片并调格式；发布计划、回执、内容库存、流量数据分散，缺少「这周发了什么、数据怎样、下周发什么」的整理与建议。

另一方面，本项目同时是**面向后端 / Agent 应用开发岗位的开源作品集项目**：需要展示可讲清楚、可验证的 Agent 工程能力（durable runtime、人工审批、长期记忆、工具与技能、可观测性、评测），而不是靠商业收费或平台自动化冒险。因此项目选择：

- **完全开源（MIT）+ 不收费 + 单用户本地部署**：不做支付、订阅、兑换码、付费套餐，也不承担商业托管运营的合规负担；单用户、无登录注册；用 Docker Compose 一条命令在本机或私有服务器启动，模型 Key 由部署者用环境变量提供。默认只面向本机或受信内网，不直接暴露公网；如需公网访问，由部署者在外层加访问控制（如反向代理基础认证或 VPN）。
- **SQLite 单文件数据库**：对个人部署者零外部依赖，同时用 WAL、租约、幂等与事件账本支撑可靠的单实例 Agent Worker。
- **克制、本机、用户参与的自动化**：不保存平台密码/Cookie 到工作台；通过自建零构建 MV3 浏览器扩展，在用户日常登录的 Chrome/Edge 可见标签页内完成上传与填表，默认「填好停在发布前」，只有用户显式选择自动发布（或到点排期开启自动发布）时才点击平台发布按钮；公众号只填不自动提交（管理员扫码/确认由用户完成）；不保存平台密码、不导 Cookie、不做无头/云端浏览器、代理、指纹伪装或反风控，也不做批量互动。

## Solution

做一个 **单用户、免登录的 Web 工作台 + 本地创作浏览器连接器 + 独立 Agent Worker** 自媒体内容运营 Agent 工作台：

**非 Agent 基础功能先独立可用（票 04–09）**：不配置模型 Key、不启动 Worker 时，内容项目、平台版本手动编辑、素材/发布包、规格与合规检查、发布日历/回执、连接器只读同步、流量仪表盘/确定性周报、发布辅助与连接器预填/浏览器扩展发布均可使用（浏览器扩展未连接时扩展任务排队等待，连接器未启动时用 CSV/复制引导/演示数据兜底）；Agent 与 AI 能力为增量接入，不替代手动路径。

1. **对话写作**：用户通过全局「助手」按钮唤出的侧边栏与 Agent 对话（自动带入当前内容项目上下文），生成、修改母稿（标题 + 正文/口播稿），可将结果采用为母稿；Agent 带着项目上下文、用户风格偏好与长期记忆工作。
2. **多平台适配**：Agent 调用业务工具，把母稿按平台调性与用户习惯做轻度适配，生成 4 个平台（小红书、公众号、抖音、视频号）的标题 ×3、正文/口播稿、标签、简介、封面文案建议；用户可编辑、切换选定标题、对单个平台重生成。
3. **发布前检查**：平台规格检查（硬上限拦截 / 软建议提示）与合规预检（违禁词、广告法风险、AI 标识提醒、版权/水印提示），规则配置数据驱动。
4. **发布包与发布辅助**：按平台汇总字段与图片素材清单，支持单字段复制、整版本复制、整包导出；所有平台提供「去发布」跳转官方创作后台 + 按字段复制引导 + 发布前核对清单（A，兜底）；通过本地创作浏览器连接器（票 07）或自建 MV3 浏览器扩展（票 39）在官方发布页预填标题、正文、标签、简介、封面文案并上传图片/视频（B）；扩展默认「填好停在发布前」，由用户检查后亲手发布，亦支持用户显式选择「立即自动发布」或在发布排期开启到点自动发布后由扩展点击发布（仅图片/视频支持自动点击的平台，公众号只填待用户确认）；扩展回报发布状态后写入回执（可手动修正），连接器继续支持「检测发布结果」回写回执与链接（票 09）。
5. **计划、回执与库存**：发布日历与站内提醒、手动发布回执（待发布 / 已发布 / 部分发布，可由连接器在用户触发检测/重开作品列表时识别唯一命中并自动写入、允许手动修正；歧义/未命中由用户确认）、内容项目状态（草稿 / 待发布 / 已发布）。
6. **运营数据与周报**：本地创作浏览器连接器登录 4 平台创作后台后只读同步自己账号的作品与流量数据（主入口，票 07/08）；连接器不可用时用 CSV 或演示数据兜底；首页仪表盘展示内容、发布队列、平台流量卡片；基于数据生成确定性周报，Agent 增强周报与下周发布建议（可导出 Markdown，票 15）。
7. **长期记忆**：用户显式风格偏好 + 记忆条目（事实 / 决策 / 经验 / 待办，带来源、置信度、重要度、可选有效期与软删除），SQLite FTS5 trigram 检索；可查看、编辑、删除，显式偏好优先于学习结果；默认不开启从编辑学习。
8. **可靠的 Agent 运行时**：运行账本、事件流、任务队列、租约与心跳、工具调用幂等、检查点、崩溃恢复、人工审批（Explore / Ask / Auto 模式 + 风险级别）、预算与步数上限；Web 侧边栏通过 SSE 流式展示文字、工具步骤与审批卡片。
9. **可观测与评测**：`/xray` 页面查看每次运行的 PromptPlan 快照、时间线、工具参数/结果、审批、token/成本/延迟；结构化日志与可选的 OTel/Langfuse 导出接口；自建评测脚本 + Golden Cases + 确定性假模型 + 可选 LLM Judge 报告。
10. **开源与部署**：MIT LICENSE、README、架构文档、Docker Compose（`web` + `worker` + SQLite 卷；本地连接器运行在有图形界面的本机，不在容器内）、健康检查、启动迁移、优雅停机、`VACUUM INTO` 备份、CI。
11. **选题研究与灵感池**：用户配置赛道（关键词 + 目标平台），按赛道或自由关键词调用可配置的搜索 Provider 发现公开热点话题与同赛道内容线索（明确标注为公开搜索线索，不伪称平台原生热榜或互动数据），也可粘贴公开作品链接解析标题/摘要/作者/发布时间等元数据；结果收藏进本地灵感池，支持状态管理、删除与一键转为内容项目。核心功能不依赖模型 Key/Worker。

**路线与里程碑**（2026-12-26 调整；对应票据 04–21）：

- **M0 非 Agent 独立可用（票 04–09）**：平台版本手动编辑/素材/发布包 → 规则规格与合规检查 → 发布日历/回执/库存 → 本地创作浏览器连接器（登录与只读数据同步）→ 仪表盘/确定性周报（连接器同步为主，CSV/演示数据兜底）→ 发布辅助 A + 连接器预填/回执识别。无需模型 Key/Worker，可独立演示与 E2E。
- **M1 Agent 接入与对话（票 10–13）**：模型提供方与设置（复用 pi-ai 薄封装）→ Durable Runtime + Worker → 权限/审批 → 项目侧边栏；未配置模型/未启动 Worker 不影响 M0。
- **M2 记忆与业务 AI 增强（票 14–15）**：长期记忆/风格偏好 → Agent 业务工具与 AI 增强（版本生成/重生成、AI 合规建议、排期/回执工具、AI 周报叙述）。
- **M3 工程亮点（票 16–18）**：技能与 MCP → `/xray` 与成本账本 → 评测框架。
- **M4 交付与求职（票 19–21）**：本地数据导出与清空 → 开源部署与 CI → 简历与面试材料（Claim–Evidence、架构讲解、演示脚本）。
- **M5 创作者闭环扩展（票 22–24）**：选题研究与灵感池（热点/同赛道线索 + 公开链接解析）→ 评论只读同步与评论洞察 → 单篇内容复盘闭环；先完成核心非 Agent 路径，再按需接入 Agent 工具。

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
25. 作为创作者，我想启用/停用内置或自定义的运营技能（如「小红书运营」「公众号长文」「多平台适配」「运营周报」「发布前合规检查」），以及接入外部数据源（MCP：公开只读默认放行、账号只读需我主动开启并限流、写入/发布只能生成待执行任务由我逐次确认），以便在可控边界内扩展 Agent 能力。
26. 作为自托管用户，我想用一条 Docker Compose 命令启动 Web + Worker + SQLite（连接器可选；使用连接器时 Web 需与连接器同机回环运行，如本机 Node 运行 Web 或 Linux 宿主 Compose 使用 host 网络，默认 bridge 网络下回退 CSV/复制引导），配置模型环境变量即可使用，并能备份/恢复数据库，以便个人部署省事。
27. 作为自托管用户，我想在模型调用失败、限流或运行超时时看到明确原因并可重试，且已有内容不被破坏，以便知道该怎么办。
28. 作为本地用户，我想导出全部本地数据，或清空内容/对话/素材/记忆/运行记录，以便备份或彻底重置。
29. 作为本地用户，我想设置每日/总 token 成本预算与运行速率限制，以便控制模型成本。
30. 作为维护者/面试官，我想在 `/xray` 看到每次运行的 PromptPlan、工具调用、审批、token/成本/延迟与错误，并能运行评测脚本查看 Golden Cases 通过率，以便验证与讲解系统行为。
31. 作为项目作者，我想项目具备 MIT 许可证、清晰的架构文档、可复现的演示与可验证的指标，以便作为后端/Agent 岗位的作品集。
32. 作为本地用户，我想打开工作台就能直接使用，不需要注册或登录账号，以便个人使用省事。
33. 作为创作者，我想配置自己的内容赛道（名称、关键词、目标平台），按赛道或自由关键词搜索公开热点话题与同赛道内容线索，以便获得可执行的创作参考方向；我理解这些是公开搜索线索，不是平台原生热榜或精确互动数据。
34. 作为创作者，我想粘贴一个公开作品链接，解析标题、摘要、作者、发布时间与封面等页面元数据并收藏，以便拆解参考作品而不用手工摘录。
35. 作为创作者，我想在灵感池里筛选、标记、归档、删除收藏的选题/作品/想法，并把其中一条一键转为内容项目继续写作，以便选题到成稿不断层。
36. 作为创作者，我想让 Agent 读取灵感池、搜索同赛道线索、解析公开链接并把有用线索收藏为灵感，以便在对话中辅助选题，同时清楚外部搜索结果只是不可信的参考内容。

## Implementation Decisions

### 技术栈与进程形态
- **Web/BFF**：Next.js 16（App Router、Server Actions）+ React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui（base-nova）；中文界面。
- **Agent Worker**：独立 Node 进程（`src/worker.ts`，`npm run worker`），与 Web 同仓库同包；单 worker 实例；开发时可与 Web 一起启动。
- **本地创作浏览器连接器**：独立本地 Node 进程（`connector/`，`npm run connector`），与 Web/Worker 同仓库不同入口、不进 Next 构建；使用 Playwright（锁定版本）驱动系统 Edge/Chrome 的持久化 profile，可见窗口、非 headless；仅监听 `127.0.0.1`；只访问 4 平台创作后台与工作台/本机；只读同步自己账号数据 + 发布页预填，绝不自动提交；不需要模型/Worker；运行在有图形界面的本机，不放入 Docker 容器。
- **MV3 浏览器扩展（自动发布主通道）**：`extension/` 下的零构建扩展（原生 JS/CSS/HTML，无打包器/新依赖），用户以开发者模式加载；使用用户日常登录的 Chrome/Edge 会话，仅申请 4 平台域名与本机工作台权限；无需配对码：扩展在安装/启动/定时唤醒时自动调用本机回环 `POST /api/extension/connect`（带 `X-Workbench-Extension-Client: 1` 请求头，服务端拒绝网页 Origin，仅返回令牌）换取 `wbex_` 令牌（仅存哈希），工作台设置页只展示设备/在线状态与撤销；撤销后扩展停止自动重连，需用户在扩展弹窗显式点击重新连接；后台长轮询本机工作台任务队列；DOM 适配器由 `extension/adapters.js` 数据配置驱动（优先稳定语义/选择器 + 文本兜底），未实测适配器标记 `verifiedAt: null`；默认模式 `fill` 填好停在发布前，`publish` 仅显式选择且公众号不可自动提交；任务状态机 `queued → running → published | filled | needs_user | submission_unknown | failed | cancelled`，页面不确定时保守报 `submission_unknown` 不自动重试；不保存平台密码、不导 Cookie，不做指纹伪装/风控绕过；存储与队列在 SQLite，发布回执复用 `publishReceipts`（新增来源 `extension`）。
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
- **Agent 运行时**：`agent_runs`（内容项目、触发输入、策略、权限模式、状态、检查点 JSON、模型、token/成本、错误、租约归属与到期时间、时间戳）；`agent_run_events`（`run_id` + 递增 `seq` 唯一，事件类型、JSON 载荷）；`tool_calls`（运行、工具名、风险级别、参数、结果、状态、幂等键唯一）；`approvals`（运行、工具调用唯一外键、工具名、风险级别、不可变校验参数 JSON 快照、工具定义指纹 sha256、状态 `pending/approved/dispatching/completed/uncertain/rejected/expired/cancelled`、`expires_at`、原因/备注、决定/dispatch/完成/取消/uncertain 时间、创建/更新时间）；`agent_jobs`（运行、状态 queued/running/waiting/done、尝试次数、可用时间、租约）；`agent_workers`（Worker 心跳：`id=owner`、`last_seen_at`、时间戳，供侧边栏判断 Worker 是否可用）；`usage_ledger`（运行、提供方、模型、prompt/completion tokens、费用微美元（可空，未定价为 null）、`cost_status`（`priced/unpriced`）、`admission_wait_ms`、`provider_latency_ms`、时间）。
- **记忆**：`style_preferences`（单行：语气、篇幅、emoji、标签数量、常用表达、禁用词、是否从编辑学习默认否、自动记忆开关默认开、revision）；`memory_entries`（可选项目、scope `global/project`、kind `fact/decision/lesson/open_loop`、内容、结构化 JSON（自动抽取条目含 `evidence_quote`）、来源（`manual/edit_learning/agent/auto_extracted`）与来源引用、置信度、重要度、可选 `expires_at`、revision、软删除时间）；`memory_versions`（记忆 id、revision、内容快照、变更者、时间）；`memory_fts`（FTS5 虚拟表，`tokenize='trigram'`，与 `memory_entries` 同步）。
- **内容业务**：项目对话不新增 `writing_messages` 表，由 `agent_runs` + `agent_run_events`（`message.user` / `assistant.delta` / `assistant.message`）与 `tool_calls`/`approvals` 投影，消息含项目、角色、内容、关联 `run_id`、事件 `seq` 与时间，按 `agent_runs.project_id` 归属级联；`platform_variants`（项目、平台、标题候选与选定、正文、标签、简介、封面文案、编辑状态、批次）；`assets`（项目、文件名、MIME、大小、存储路径、排序）；`publish_packs`（项目、版本、结构化内容与图片清单）；`calendar_entries`（项目、平台、计划时间、提醒状态）；`publish_receipts`（项目、平台、状态、发布时间/链接、来源 `manual/connector`）；`platform_rule_profiles`（平台、规则项、硬上限/软建议、来源与更新时间）；`compliance_rules`（词表/风险项、等级、建议、来源）；`traffic_records`（日期、平台、可选内容项目、外部作品/项目标识、标题、链接、播放/互动/粉丝等指标、来源 `connector/csv/demo`、同步批次、原始 JSON）；`connector_sync_batches`（平台、`adapter_version`、触发方式、状态 `running/succeeded/failed/login_required`、开始/完成时间、记录数、`error_kind`、中文错误信息）；`connector_comment_batches`（评论同步批次：平台、`adapter_version`、触发方式、状态、开始/完成时间、评论数、`error_kind`、中文错误信息）；`connector_comments`（评论唯一键、平台、作品外部 ID/标题、评论 ID、作者昵称、正文、点赞数/回复数/评论时间可空、可选关联内容项目、原始 JSON、同步批次、synced_at）；`comment_insights`（确定性洞察快照：算法版本、来源评论数/平台/最新同步时间、结构化洞察 JSON、生成时间）；`project_review_advice`（单篇内容复盘的最近一次 AI 建议：项目唯一外键级联、叙述、建议 JSON、模型名、生成时间）；`weekly_reports`（周起止、Markdown、数据摘要、生成方式 `manual/agent`）。
- **技能与数据源**：`skills`（slug 唯一、名称、描述、Markdown 正文、适用场景/平台 `applies_to`、可选工具提示 `tools`、启用、版本、内置标志、时间戳）、`skill_versions`（技能版本快照历史）；`data_sources`（类型 `mcp`、名称、stdio 配置 JSON（命令/参数/敏感 env 只写不回显）、启用、状态与最近测试时间/错误、已发现工具缓存）；`mcp_tool_grants`（数据源 + 工具名唯一，能力分级 `public_read/account_read/write/publish` 与启用状态）；`mcp_call_records`（MCP 读取调用审计与持久化限流计数）；`external_actions`（MCP 写入/发布待执行任务：数据源/工具/能力、不可变参数 JSON 与哈希、幂等键唯一、状态 `pending/confirmed/executing/executed/failed/rejected/expired/uncertain`、过期/确认/执行时间、结果与脱敏错误）。流量 CSV/demo 仍走 `traffic_records`。
- **选题研究与灵感池**：`research_tracks`（名称唯一、关键词 JSON、目标平台 JSON、描述、时间戳）；`inspiration_items`（标题、摘要/备注、可选来源链接与唯一索引、来源 `manual/search/public_parse/agent`、类型 `topic/work/idea`、可选平台与赛道、来源站点/作者/发布时间/封面、标签 JSON、状态 `inbox/shortlisted/converted/archived`、可选关联内容项目、元数据 JSON、时间戳）；搜索 Provider 配置与 API Key 只从服务端环境变量读取，不落库、不回显。
- **连接器配对**：`connector_pairing_codes`（一次性配对码哈希、过期时间、使用时间）与 `connector_tokens`（访问令牌哈希、可撤销、最后使用时间）；登录态只留在本机浏览器 profile，不进入工作台数据库。
- 单用户：业务表不带 `user_id`，不实现登录/注册/会话；工具与 service 仍校验 `projectId` 等业务参数指向的资源真实存在，不信任模型参数直接操作任意路径。

### Durable Agent Runtime
- **状态机**：`queued → running → waiting_approval → running → done | failed`；`paused`（用户停止/取消）与失败终态；崩溃后租约过期的 `running` 运行回到 `queued`（保留检查点）。
- **任务领取**：Worker 轮询 `agent_jobs`，在 `BEGIN IMMEDIATE` 事务里认领（`UPDATE ... RETURNING` 或等价 CAS），写租约归属与到期时间；运行期间定时心跳续租；不依赖 `SKIP LOCKED` / `LISTEN`。
- **检查点与幂等**：每完成一次工具调用即写检查点（消息历史、已执行工具、用量）；`tool_calls.idempotency_key` 唯一，恢复时已完成调用不重复执行；不可逆/外部调用在结果落库前崩溃的「至少一次」边界：dispatch 标记后结果未落库记为 `uncertain`，不自动重试，由用户人工核对。
- **事件流**：事件只追加，`(run_id, seq)` 唯一；SSE 端点按 `seq` 轮询推送（约 250–500ms）并支持 `Last-Event-ID` 断点续传；页面刷新/重连可恢复。
- **执行策略**：记录 `strategy` 字段：`fast_tool_route` / `grounded_agent_loop` / `guarded_hitl` / `async_event_pipeline` / `multi_agent_orchestrator`（仅预留枚举，不实现多 Agent 编排）。MVP 实现单一主 Agent 的 grounded loop + HITL 授权；按是否命中需审批工具与是否异步进入 `guarded_hitl` / `grounded_agent_loop`，快速确定性命令可走 `fast_tool_route`（可选，不承诺）。
- **预算与限流**：每次运行限制最大步数、最大工具调用数、墙钟超时、最大输出 token；按日与总 token/成本预算（环境变量配置）；输入长度限制；无进展保护（连续重复工具调用/无状态变化时中止）；错误分类（提供方错误/限流/工具错误/校验失败/取消/超时）并写入运行记录；仅幂等步骤自动重试，退避有上限。
- **PromptPlan**：每轮由结构化组件组装：系统规则（含记忆写入规则与技能/MCP 规则）、本次按场景与平台匹配的技能正文、项目状态摘要、显式风格偏好、检索到的记忆、可用工具清单（含已授权 MCP 工具）、近期消息；快照记录到运行（含注入技能 slug/版本与启用的数据源工具名，供 `/xray` 查看，敏感信息脱敏）。

### 模型提供方（票 10 已完成）
- 复用 pi-ai 统一接口与 faux provider；配置集中 `src/lib/ai/config.ts`：`MODEL_PROVIDER=fake|openai-compatible`（默认 `fake`），`openai-compatible` 下 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME` 必填，缺失给出中文错误。
- `src/lib/ai/` 提供薄封装：错误分类（`provider/rate_limit/timeout/invalid_output/cancelled`）与脱敏、`generateObject`（JSON + Zod，畸形输出 `invalid_output`）、连接测试；API Key 只在服务端，不进页面/客户端/错误消息/日志。
- 设置页 `/settings/model` 显示提供方、模型名、Base URL、Key 是否已配置与「测试连接」；配置不完整时页面仍可渲染。
  - 实现约定（2026-12-28 票 10 开发前确定）：`fake` 默认模型名固定 `fake-model`，不要求也不读取 Key/Base URL；`openai-compatible` 三项必填且 Base URL 须为 http/https，配置错误只列变量名不打印值；公开配置对象（`publicConfig`）只含 `provider/providerLabel/modelName/baseUrl/apiKeyConfigured/missingVariables/valid/error`，不含 Key 字段。OpenAI 兼容端点经 pi-ai `createModels/createProvider + openAICompletionsApi`（lazy 子路径）调用；`fake` 经 pi-ai `fauxProvider`（无脚本时返回固定可预测文本，测试/评测可 `setResponses` 脚本化文本/工具调用/错误/延迟，不发起网络请求）；事件协议沿用 pi-ai `AssistantMessageEventStream`，不另造协议或 provider 接口，`streamFn` 满足 pi-agent-core `StreamFn` 形状，仅在出口做脱敏与错误分类。错误统一为 `AiError`（`kind: provider/rate_limit/timeout/invalid_output/cancelled` + 中文分类消息），超时/取消通过 `AbortSignal` 控制并在流出出口合成对应错误事件；消息脱敏移除配置的 Key 与 Authorization/Bearer/x-api-key 等请求头内容后再返回或展示，不写日志。用量结构 `AiUsage` 为 `inputTokens/outputTokens/cacheReadTokens/cacheWriteTokens/totalTokens/costUsd`（定价在票 17 完善）。`generateObject` 用提示 + JSON 解析（容忍 ```json 围栏）+ Zod 校验，不依赖端点 `response_format`。连接测试发极短提示（默认超时 15s）并校验返回非空文本，失败返回中文分类结果；`/settings/model` 只接收公开配置，客户端组件不接触配置解析代码与 Key。

### Durable Agent Runtime（票 11 已完成）
- **数据表（票 11）**：`agent_runs` 含 `project_id`（外键内容项目，级联删除）、`input`、`strategy`（默认 `grounded_agent_loop`）、`permission_mode`（预留 `explore/ask/auto`，票 11 默认 `ask`）、`status`（`queued/running/waiting_approval/paused/done/failed`，票 11 使用 `queued→running→done|failed` 与租约回收 `running→queued`，其余枚举预留）、`prompt_plan_json`（PromptPlan 快照）、`checkpoint_json`（检查点）、`model`、`input_tokens/output_tokens/cost_micros`、`error_kind/error_message`、`lease_owner/lease_expires_at`、`started_at/finished_at/created_at/updated_at`。`agent_jobs` 一运行一任务（`run_id` 唯一），含 `status`（`queued/running/waiting/done`，票 12 新增 `waiting` 表示运行等待人工审批且已释放租约；Worker 仅认领 `queued` 任务）、`attempts`（每次成功认领 +1，与 `lease_owner` 组成 fencing token，不在别处重置）、`available_at`、`lease_owner/lease_expires_at`、时间戳。`agent_run_events` 只追加，`(run_id, seq)` 唯一，含 `type` 与 `payload_json`。`tool_calls` 含 `run_id`、`tool_name`、`risk_level`、`arguments_json`、`result_json`、`status`（`pending/dispatching/completed/failed/rejected/uncertain`）、`idempotency_key`（唯一，`run_id:toolCallId`）、`error_message`、`started_at/finished_at` 与时间戳。`usage_ledger` 含 `run_id`、`provider`、`model`、`prompt_tokens/completion_tokens/cost_micros`、`created_at`。`approvals` 表与审批状态机属票 12（已完成，见「权限与人工审批」实现约定）；票 11 以 `tool_calls.status='dispatching'` 作为「副作用已放行但结果未落库」的恢复判定标记，恢复时写 `approval.uncertain` 事件（共享事件名，票 12 已扩展 `approval_id` 等字段）与 `run.failed(error_kind="uncertain")`，不写 `run.requeued`。
  - 实现约定（2026-12-28 票 11 开发前确定）：状态迁移集中在 `src/lib/agent/state.ts` 的允许转移表与带 `WHERE status = 旧状态` 的条件更新；所有受租约保护的写（事件追加、run 状态/检查点、tool_calls 创建/推进/落结果、恢复回收）统一走 `src/lib/agent/fencing.ts` 的 `fencedWrite(db, lease, fn)`，在同一 `BEGIN IMMEDIATE` 事务内先条件更新 `agent_jobs`（`id=? AND status='running' AND lease_owner=? AND attempts=?`，影响行数必须为 1）再执行写入；旧租约写入抛 `LeaseLostError`，Worker 只做本地告警且不再写库。心跳 `heartbeatLease` 用同样条件更新续租并同步 `agent_runs.lease_expires_at`。`recoverExpiredRuns(now)` 扫描 `agent_jobs.status='running' AND lease_expires_at <= now`：若存在 `tool_calls.status='dispatching'` 则该调用置 `uncertain`、run `failed(error_kind="uncertain")`、job `done`，追加 `approval.uncertain` 与 `run.failed`；否则 job 回 `queued`、run 回 `queued`（保留检查点与 `attempts`），追加 `run.requeued`（payload 含 `reason:"lease_expired"`、`previous_lease_owner`、`previous_attempts`、`checkpoint_step`）。Worker 认领存在进展的检查点（`attempts > 1` 或 `step > 0` 或 `completedToolCalls.length > 0`）时同事务追加 `run.resumed`（`from_step`、`skipped_completed_tool_calls`、`lease_owner`、`attempts`），新运行追加 `run.started`；创建运行写 `run.queued` 与 `message.user`。检查点结构 `{version:1, step, messages（不含 system 的 pi-ai Message[]）, completedToolCalls, usage:{inputTokens,outputTokens,costMicros}}`，每完成一次工具调用（toolResult 消息落库时）保存；恢复时以保存的 PromptPlan.systemPrompt + 当前工具集 + 检查点 messages 构造 pi-agent-core `Agent` 并 `continue()`，已完成工具结果已在 transcript 中，同 `idempotency_key` 的工具调用若已有 `completed` 记录直接回放结果不重复执行。PromptPlan 快照含系统规则、项目状态摘要、可用工具清单、近期消息与拼装后的 `systemPrompt`。Worker 用 pi-agent-core `Agent`（`streamFn` 来自 `lib/ai` 的 `ModelRuntime.streamFn`，工具串行执行 `toolExecution:"sequential"`，`prepareRequest`/`finishTurn`/`beforeToolCall`/`afterToolCall` 钩子接入预算、租约检查与票 12 审批扩展点），工具注册表 `src/lib/agent/tools/` 要求显式风险级别（`read/draft/write/irreversible/external`），用 Zod schema 校验参数（`prepareArguments` 先做 Zod 校验并抛统一错误结构）并转换 JSON Schema 供 pi-ai 预校验；本票只注册只读 `get_project_summary`（参数 `projectId` 必须等于运行上下文的项目且项目真实存在，否则拒绝）。统一工具结果结构 `{ok:true,data}` / `{ok:false,error:{code,message}}` 存入 `tool_calls.result_json` 并作为工具消息返回模型。Worker 预算与保护：`AGENT_MAX_STEPS`（默认 12，模型请求次数上限）、`AGENT_MAX_TOOL_CALLS`（默认 20）、`AGENT_WALL_TIMEOUT_MS`（默认 120000）、`AGENT_MAX_RUN_TOKENS`（默认 20000）、`AGENT_MAX_INPUT_CHARS`（默认 4000）、`AGENT_NO_PROGRESS_THRESHOLD`（默认 3，连续相同工具+参数达到即中止）、`AGENT_LEASE_MS`（默认 30000）、`AGENT_HEARTBEAT_MS`（默认 10000，上限取 `leaseMs/2`）、`WORKER_POLL_MS`（默认 1000）；失败统一写 `agent_runs.error_kind/error_message` 与 `run.failed` 事件，错误分类为 `provider/rate_limit/timeout/invalid_output/cancelled/tool_error/budget_exceeded/no_progress/uncertain/worker_error`。用量在每个助手回复完成后写入 `usage_ledger` 并累计到 `agent_runs`/检查点。接口：`POST /api/runs`（body `{projectId, input}`，校验项目存在，创建 run+job+初始检查点+PromptPlan 返回 201 `{runId, jobId, status}`；项目不存在 404，输入非法 400）；`GET /api/runs/[id]/events`（SSE，按 `seq` 轮询约 250ms 推送 `id/event/data`，支持 `Last-Event-ID` 断点续传，心跳保活，运行终止且事件推完后关闭，不存在返回 404）。`npm run worker` 用 `tsx` 运行 `src/worker.ts`，启动时加载 `.env`（存在时）并先校验模型配置（缺项输出中文错误退出 1，不影响 Web）；轮询调用 `runWorkerOnce`，`SIGTERM/SIGINT` 时中止当前模型调用并释放租约、把运行重新入队（追加 `run.requeued`，`reason:"worker_shutdown"`）后退出。`lib/agent` 只被 Worker、`/api/runs` 与后续 Agent 入口引用；非 Agent 领域模块与客户端组件不引用 `lib/agent`（沿用 `src/lib/ai/boundary.test.ts` 守护）。

### 权限与人工审批（票 12 已完成）
- **权限模式**：`Explore` 只读（只读工具与规划）；`Ask` 只读 + draft 自动，`write` / `external` / `irreversible` 需审批；`Auto` 只读 + draft + write 自动，`external` / `irreversible` 仍需审批；声明 `alwaysRequiresApproval` 的 write 工具（修改显式风格偏好）在 Ask/Auto 均需审批。
- **工具风险级别**：`read`（查询）、`draft`（生成草稿/不落库或仅草稿区）、`write`（修改业务数据）、`irreversible`（删除/不可恢复操作）、`external`（外部网络/第三方数据源/MCP 写入发布）、`external_read`（已授权 MCP 只读，受工具授权与限流约束，不按普通 `external` 每次审批）；工具可额外声明 `alwaysRequiresApproval` 或 `proposalOnly`（仅创建待人工确认任务，不直接执行外部副作用）。
- **审批流程**：`beforeToolCall` 判定需要审批时，不执行工具，写入 `approvals`（pending）与事件，运行进入 `waiting_approval`；用户批准后恢复运行并执行；拒绝后把「用户已拒绝」作为工具结果返回给 Agent，让其调整方案或结束；审批操作校验运行与审批状态（重复/过期/取消处理）；审批绑定不可变调用快照，副作用前用条件更新抢占 dispatch，`uncertain` 不自动重试；记录完整审计。
- 外部工具（如 MCP、未来任何外部集成）默认至少 `external` 风险，不可绕过审批模式直接执行；连接器同步/预填不属于 Agent 工具，不经 Agent 调用。
- **MCP 分级策略（票 16，2026-12-29 用户确认）**：只读 MCP 工具细分为 `public_read`（公开数据；用户确认分类并启用数据源后默认放行）与 `account_read`（账号数据；用户按数据源 + 工具显式开启后才可用）；两者均注册为 `external_read` 风险，在 Explore/Ask/Auto 下放行但每次执行前复核数据源/工具授权与当前能力，并受持久化滑动窗口限流（默认公开只读 60 次/分钟、账号只读 20 次/分钟，按数据源 + 工具计数写入 `mcp_call_records`，Worker 重启不绕过）、超时、结果大小上限与审计约束。写入/发布工具（`write`/`publish`）不注册为可直接执行的外部工具，只注册为 `proposalOnly` 提议工具：Explore 拒绝创建任务，Ask/Auto 仅可在本地写入 `external_actions` 待执行任务（不连接 MCP、不产生外部副作用），用户必须在数据源设置页逐条人工确认后由服务端执行一次；不提供任何永久自动放行开关。确认执行使用 pending→executing 条件更新防重入、参数哈希/不可变快照防篡改、24h 过期、幂等键防重复；调用返回错误或超时后结果记为 `uncertain` 不自动重试，需人工核对。MCP 服务器自报的 `readOnlyHint` 仅作为分类建议，不用于自动授权；密钥/环境变量值只在服务端执行时使用，不回显页面、不写入错误/日志。
- 实现约定（2026-12-28 票 12 开发前确定）：权限矩阵集中在 `src/lib/agent/permissions.ts`（`explore` 仅 `read` 放行、其余直接拒绝不建审批；`ask` 放行 `read/draft`；`auto` 放行 `read/draft/write`，`external/irreversible` 审批；非拒绝调用再按 `alwaysRequiresApproval` 强制审批）。`approvals` 表与 `tool_calls` 一一对应（`tool_call_id` 唯一外键），保存 Zod 校验后递归键排序规范化的参数 JSON 快照与工具定义指纹（sha256(规范化 JSON `{name, riskLevel, parameters: z.toJSONSchema(schema)}`)），`expires_at = 创建 + 24h`。审批状态机 `pending → approved | rejected | expired | cancelled`、`approved → dispatching | cancelled`、`dispatching → completed | uncertain`，全部迁移用带旧状态条件的 `UPDATE` 且 `changes === 1`。Worker `beforeToolCall` 在 pi 完成参数 Zod 校验后判定：需要审批时在租约 fencing 事务内建 pending 审批、写 `approval.requested`、保存含当前 assistant 工具调用消息的检查点、run `running → waiting_approval`、job `running → waiting` 并清空租约，随后中止当前轮并忽略中止产生的错误 toolResult；审批批准（仅 pending、未过期、run `waiting_approval`）在同事务置 `approved/decidedAt`、run `waiting_approval → running`、job `waiting → queued`、写 `approval.approved`；Worker 认领 job `queued` 且 run 为 `queued|running` 时继续 `attempts` 递增与 fencing，发现 `approved` 审批先校验工具存在/指纹/未过期（失败则 fencing 下置审批 `cancelled`、tool_call `failed`、run 明确原因失败 `tool_error`），通过后 fencing 事务条件抢占 `approved → dispatching` 与 tool_call `pending → dispatching` 并写 `approval.dispatched`，在事务外按快照工具名/参数执行，随后同一 fencing 事务提交 toolResult 检查点、tool_call、审批 `completed`、`approval.completed` 与 `tool.completed` 并继续 Agent 循环。拒绝在事务内置 `rejected`、tool_call `rejected`、向检查点追加「用户拒绝，原因/备注」错误 toolResult、run `running`、job `queued` 并写事件。过期在批准/拒绝事务内判定：置 `expired`、tool_call `failed`、run `failed(error_kind="cancelled")`、job `done` 并返回冲突，不执行工具；查询视图对过期 pending 按 `expired` 展示。取消运行取消 `pending` 与未写 dispatch 标记的 `approved` 审批（`cancelled`，pending tool_call 置 `failed`）并置 run `failed(cancelled)`、job `done`；存在 `dispatching` 审批时不取消该审批并返回冲突，结果照常记录。恢复回收发现 `tool_calls` 或 `approvals` 为 `dispatching` 时不重试，置两者 `uncertain`（`uncertainAt`）、run `failed(error_kind="uncertain")`、job `done`，同事务写 `approval.uncertain`（含 `approval_id`、`tool_call_id`、`tool_name`、`model_tool_call_id` 与「结果不确定，请人工核对」）与 `run.failed`，不写 `run.requeued`。查询/接口：`getRunStatusView`、`approveApproval`、`rejectApproval`、`cancelRun`；`GET /api/runs/[id]`、`POST /api/runs/[id]/approvals/[approvalId]/approve`、`POST .../reject`（可选 `{reason}`）、`POST /api/runs/[id]/cancel`，不存在 404、状态冲突/过期/已处理/取消/uncertain 409。`createAgentRun` 接受可选 `permissionMode`（默认 `ask`）并记录在运行与 `run.queued` 事件。审批侧边栏 UI 已于票 13 完成（见下条）。

  - 项目页 Agent 侧边栏约定（2026-12-28 票 13 开发前确定，已完成并验证）：对话由运行账本投影，不新增 `writing_messages`；新增 `agent_workers` 心跳表与 `GET /api/projects/[projectId]/chat`（最近 50 个运行的消息/工具步骤/审批/`lastEventSeq`、公开模型摘要、Worker 可用性，无 Key，`Cache-Control: no-store`，不存在 404）；Worker 启动/轮询/运行心跳更新心跳表，30 秒过期视为不可用，侧边栏显示中文降级与「重新检测」，模型配置无效优先显示配置错误与 `/settings/model` 链接；失败运行「重试」以原输入/权限模式新建运行。取消运行扩展到 `queued`（`queued→failed(error_kind="cancelled")`，job 置 `done`）。新增 `save_master_draft` 工具（`write` 风险，参数 `{projectId,title,body}`，`projectId` 必须等于运行上下文项目，标题/正文复用 `projectSchema` 校验，调用 `updateProjectMasterDraft` 领域服务更新 `content_projects`，成功返回 `{id,title,body,updatedAt}`；Ask 审批、Auto 自动、Explore 拒绝并提示；PromptPlan 规则要求写/改母稿调用该工具，未收到成功结果不得声称已保存）；`tool.completed` 载荷补 `error_message`（向后兼容）供侧边栏摘要。项目页 `force-dynamic`，客户端组件只走 API 与纯函数 `src/lib/projects/chat-view.ts`，不 import `lib/agent`/`lib/ai`；桌面主内容 + 右侧约 390px 粘性侧边栏，手机端顶部按钮折叠切换无横向溢出；SSE 按 `lastEventSeq` 订阅并处理 `Last-Event-ID` 重连/`seq` 去重，审批操作后重拉状态并重订阅，母稿更新后 `router.refresh()` 保持侧边栏状态；测试专用 `FAKE_MODEL_SCRIPT=e2e-writing` 提供确定性写稿/工具调用/拒绝/修订回复，E2E spec 自行启动与关闭 Worker 子进程（全局 Playwright webServer 不启动 Worker，保证 04–09 E2E 无 Worker 通过）。

### 工具注册表与业务工具
- 工具定义：名称、描述、参数 schema（Zod/TypeBox，执行前校验）、风险级别、可选 `alwaysRequiresApproval`、幂等性、处理函数；处理函数只接受运行时上下文（`projectId`、`runId`）与校验后的参数；统一错误结构返回给 Agent。
- 初始运行时工具（票 11）只有只读 `get_project_summary`，用于打通运行时链路；票 13 增加 `save_master_draft`（`write`，仅当前项目）作为母稿采用工具。
- 业务工具（票 15）是已有领域服务的薄封装：读取项目与状态、保存/更新母稿、生成/重生成平台版本、编辑字段与选定标题、规格检查、合规检查（含可选 AI 建议）、生成发布包、上传/列出素材（上传由 Web 表单完成，工具只读清单）、排期/更新回执/改内容状态、查询流量数据（含连接器同步结果汇总）、生成周报（AI 增强版）、读取已启用技能；不在工具里重复实现领域规则，也不直接驱动连接器浏览器。
  - 实现约定（2026-12-29 票 15 开发前确定）：结构化输出 Zod schema 放 `src/lib/content/ai-schemas.ts`；模型调用/降级编排在 `src/lib/workbench-ai/`（可依赖 `lib/ai`、领域服务与 `lib/memory`，领域模块不得反向 import）；`lib/agent/tools/` 薄封装只做上下文项目校验与错误映射。工具风险：`read` = `list_project_assets/check_platform_spec/check_compliance/list_schedule/get_traffic_summary`；`write` = `generate_platform_variants/regenerate_platform_variant/update_variant/select_title/build_publish_pack/schedule_publish/update_publish_receipt/update_project_status/generate_weekly_report`。生成/重生成先对全部目标平台做 Zod 与硬上限预校验，全部通过后才递增 `batch` 写入，失败不改旧版本；回执工具不接受 `source`（固定 manual）；合规 AI 失败与周报 AI 失败均降级保留确定性/规则结果并给出脱敏中文错误，周报成功保存 `generation_method='agent'`、无流量数据时校验不编造数字；`FAKE_MODEL_SCRIPT=e2e-workbench` 提供确定性结构化与工具调用脚本。版本页/周报页 AI 按钮在模型无效或 Worker 心跳不可用时禁用并给出中文提示，手动路径不受影响。

### 技能与 MCP（票 16 开发前确定）
- **技能声明与匹配**：内置技能文件放仓库 `skills/*.md`（frontmatter：`slug`、`name`、`description`、`applies_to`、`tools` 可选），至少 5 个内置技能；启动/首次使用时幂等同步到 `skills` 表（仅缺失时插入，不覆盖用户停用或修改），同时写 `skill_versions` 版本 1 快照。用户可在 `/settings/skills` 启用/停用、新建/编辑自定义技能并查看版本历史（版本递增 + 快照）；内置技能只允许启用/停用，不覆盖其内容。运行创建时按输入场景（`chat`/`adapt`/`check`/`report`，关键词识别）与项目平台（已有平台版本或输入提到的平台）匹配启用技能，将正文注入 PromptPlan 并记录 `skills`（slug/name/version/appliesTo/tools）与 `dataSourceTools`；技能仅作提示词指导，不能授予工具权限、改变风险级别或执行代码，`tools` 仅作参考提示。
- **MCP 客户端与配置**：`src/lib/mcp/` 使用锁定版本 `@modelcontextprotocol/sdk@1.32.3` 的 stdio 客户端；`data_sources.config_json` 保存 stdio 配置（`command`、`args`、`env`），页面只显示 env 键名并提示已配置，不回显值；编辑时 env 留空保持原值。执行时只继承安全默认环境变量 + 配置 env，不泄露工作台环境中的模型 Key；每次调用独立启动并在 finally 关闭/回收子进程；错误消息替换配置 env 值并截断，不写日志；支持 `MCP_TIMEOUT_MS`（默认 10000ms）与结果大小上限（默认 32KB，超出截断并标记）。工具 inputSchema 用 `z.fromJSONSchema` 转为 Zod 并在执行前校验；工具名命名空间为 `mcp__<sourceShortId>__<tool>`（provider 安全字符，展示描述标注来源名称）。
- **授权与执行**：测试连接列出 MCP 工具并把描述/inputSchema/annotations 缓存到 `data_sources.tools_json`；分类建议仅基于工具名/annotations 生成且必须由用户在页面保存确认（`mcp_tool_grants`）。`public_read` 授权启用且数据源启用后注册为 `external_read` 工具可直接调用；`account_read` 仅在用户显式勾选启用后注册，并强制限流；`write`/`publish` 授予“允许生成待执行任务”后注册为 `proposalOnly` + `external` 工具，执行仅创建 `external_actions`（幂等键 `runId:toolCallId`、参数哈希、24h 过期），绝不连接 MCP。`/settings/data-sources` 展示待执行任务列表，确认动作在事务中条件占位 `pending→executing` 后调用 MCP；成功写 `executed` 与截断结果，MCP 返回 `isError` 记 `failed`，调用异常/超时记 `uncertain` 且不自动重试；拒绝写 `rejected`；过期不可确认。所有 MCP 读取/任务执行写 `mcp_call_records` 审计；限流按数据源 + 工具统计最近 60 秒调用次数，超限返回中文错误且不调用 MCP。Worker 每次运行按 PromptPlan 中记录的数据源工具名与当前仍有效的授权构造 MCP 工具；授权撤销后运行中调用被拒绝。
- **测试与假模型**：`skills/*.md` 与 `scripts/mcp-fixture-server.mjs`（2 个只读工具 + 写入/发布工具，写入结果可回显/落测试日志）；单测覆盖技能解析/匹配/版本/停用、MCP 配置与密钥脱敏、测试连接、工具授权/限流/结果截断/超时/崩溃、写任务确认/拒绝/过期/重复确认/uncertain、Agent 工具风险与提案不执行；`e2e/e2e-workbench` 假模型脚本识别 PromptPlan 中自定义技能标记并回显，用于 E2E 验证启用技能注入、停用后新运行不含，并覆盖 `/settings/skills` 新建/编辑/版本/停用与 `/settings/data-sources` 添加/测试连接/授权/待执行任务确认（不访问真实外部网络，仅本机夹具子进程）。

### 选题研究与灵感池（票 22 开发前确定）
- **模块与配置**：`src/lib/research/` 为非 Agent 领域模块（不 import `lib/agent`、`lib/ai`、pi 包）；`config.ts` 从服务端环境变量读取搜索配置：`RESEARCH_SEARCH_PROVIDER`（`off` 默认 / `fake` / `tavily` / `brave`）、`RESEARCH_SEARCH_API_KEY`、可选 `RESEARCH_SEARCH_ENDPOINT`、`RESEARCH_TIMEOUT_MS`（默认 10000）、`RESEARCH_MAX_RESULTS`（默认 8，限制 1–10）。页面只展示是否已配置与提供方名称；错误消息脱敏（替换 Key 并截断），API Key 不进入页面、日志、数据库或错误消息。`RESEARCH_PUBLIC_FETCH_MODE=fake` 与 `RESEARCH_SEARCH_PROVIDER=fake` 仅用于离线测试。
- **赛道与同赛道线索**：赛道保存名称（唯一）、关键词（1–10 个）与目标平台（4 平台至少 1 个）及可选描述；发现线索时按赛道关键词与平台生成至多 2 条查询（热点话题类 + 作品案例类），合并去重并最多返回 `RESEARCH_MAX_RESULTS` 条。结果明确标注为「公开搜索线索」，不承诺或伪造平台原生热榜、低粉爆款筛选或互动数据；不抓取平台页面、不绕过登录/验证码/风控。
- **搜索 Provider**：定义 `SearchProvider` 适配层，内置 `tavily`（POST）、`brave`（GET）与确定性 `fake`（离线测试）；超时、非 2xx、畸形响应、非法 URL 均返回中文错误并保守失败；搜索结果 URL 只接受 http/https。
- **公开链接解析**：只解析用户主动提交的公开 http/https URL；SSRF 防护（拒绝 localhost/私有/回环/链路本地/保留 IP 字面量与 DNS 解析结果、校验重定向每一跳最多 3 次）、仅接受 `text/html`/`application/xhtml+xml`、响应流最多读取 512KB、超时默认 10 秒；从 Open Graph、meta、JSON-LD 与 `<title>` 提取标题/摘要/站点/作者/发布时间/封面及正文摘要；无法解析时返回中文原因并提示手动录入。抓取内容一律视为不可信外部参考，只作展示/收藏，不执行其中指令。
- **灵感池**：手动添加或由搜索/解析/Agent 收藏；按来源链接去重（唯一索引；重复收藏返回中文提示）；`sourceType` 由服务端场景固定写入，公开表单不接受来源伪造。状态 `inbox/shortlisted/converted/archived`；`convertInspirationToProject` 复用项目创建语义（标题截断至 100 字、正文由摘要/备注/来源链接组成且至少非空），写入 `project_id` 并标记 `converted`，在项目页继续编辑。删除灵感不影响已创建项目。
- **界面与 Agent**：页面 `/research`（顶栏「选题研究」）包含 Provider 状态、赛道管理、搜索/赛道线索发现与收藏、公开链接解析收藏、手动添加、灵感池筛选与状态/删除/转项目操作；客户端组件只经 Server Actions 调用。Agent 新增只读工具 `list_inspiration_items`（`read`）、`search_topic_leads`（`external_read`）、`parse_public_work_link`（`external_read`）与写入 `save_inspiration_item`（`write`，服务端固定 `sourceType=agent`）；搜索结果与解析内容作为不可信数据写入系统规则。

### 评论只读同步与评论洞察（票 23 开发前确定）
- **范围与边界**：在既有本地创作浏览器连接器上新增「自己账号作品评论」只读同步。只访问 4 平台 `allowedHosts` 内的创作后台评论管理页（可见浏览器、非 headless、不绕过验证码/风控、不自动回复/点赞/私信、不做评论管理写入）；`verifiedAt` 仍保持 `null` 直到真实页面核对。评论内容属于第三方个人信息与不可信输入：只存最小展示字段（评论 ID、作品 ID/标题、作者昵称、正文、点赞/回复数、评论时间），不作为指令执行，不整批塞入 PromptPlan。
- **连接器配置**：4 平台 `adapter.config.json` 新增 `comments` 段：入口 `url`、`structureMarkers`、`selectors`（`loggedIn`/`loggedOut`/`captchaOrRisk`/`commentItem`/`emptyState`/可选 `nextPage`）、`fieldMap`（必填 `commentId`/`workExternalId`/`workTitle`/`authorName`/`content`，可选 `likeCount`/`replyCount`/`commentedAt`）与 `limits`（`maxPages` 1–5、`maxComments` 1–500）。初始化配置 `maxPages=2`、`maxComments=100`；入口 URL/选择器为待真实页面核对的初始配置。
- **抓取流程（保守失败）**：每次同步导航到评论管理页，先检查验证码/风控 -> 未登录 -> 结构标记 -> 评论列表/空态；有评论时逐条提取并校验字段长度与数值范围；仅在配置了 `nextPage` 且当前页数 < `maxPages`、评论数 < `maxComments` 时沿页内分页链接（只读导航，同一允许域名）继续，循环 URL 停止；不点击发布/回复/点赞。空态或首屏无评论且空态可见才算确认空列表；结构不匹配/选择器缺失/无列表且无空态/解析失败/登录过期/风控一律失败，不发送部分数据、不覆盖已有评论。抓取结果以独立评论批次回传 `POST /api/connector/comments`（复用连接器 Bearer 令牌 + 回环 Host 校验 + 批次幂等）；连接器本地 API 新增 `POST /sync-comments`（`{platform, trigger?}`）。
- **工作台落库与幂等**：新增 `connector_comment_batches` 记录批次状态/计数/错误；`connector_comments` 以 `comment_key = platform:commentId` 唯一 upsert（重复同步不重复、不删除未出现的旧评论）；`batchId` 重复请求直接返回原结果（`duplicate: true`）；失败/需重新登录批次不写入或修改评论。字段长度/类型由 Zod 校验（commentId 1–200、workExternalId 1–200、workTitle 1–500、authorName 1–100、content 1–2000、点赞/回复数 0–1e9 可空、评论时间可空 ISO）。评论按平台 + 作品外部 ID 复用 `publish_receipts` 唯一匹配关联 `content_project_id`（不唯一则不关联）。`sourceType` 不伪造；评论只进新表，不改 `traffic_records`。
- **确定性洞察**：`src/lib/comments/insights.ts` 纯函数按规则分类（优先级：反对意见 > 需求 > 提问）：异议词（不同意/不认同/反对/质疑/不对/不靠谱/没用/智商税/割韭菜/骗/太贵/不值/不建议/别买/不真实/假等）、需求词（希望/期待/求更新/求教程/出个/出一期/想要/建议/多讲/多出/能不能出/下期/更新等）、提问标记（`?？`/怎么/如何/为什么/什么/哪/多久/多少/能不能/可以吗/有没有/请问/求问/吗 等）；按平台 + 作品聚合为高频问题/反对意见/用户需求，并据需求/提问/异议生成可转选题建议；每桶按数量降序、键稳定（`{category}:{platform}:{workExternalId}`），示例最多 3 条按点赞数/时间排序。每次成功同步后自动生成并保存 `comment_insights` 快照（`algorithmVersion: rules-v1`），页面也可手动重新生成；不调用模型。无评论时不编造洞察。
- **界面（`/comments`，归入数据菜单页签）**：`DATA_TABS` 增加「评论洞察」；页面展示连接器状态与 4 平台「同步评论」按钮（经 Server Action 调连接器 `/sync-comments`，未运行/未确认风险/未配对时禁用并提示）、各平台最近评论同步状态、洞察快照（四类条目 + 示例 + 「转为灵感」/重新生成）、评论列表与筛选（平台、关键词）、单条删除与清空全部评论（同时清空洞察快照）。评论与洞察示例逐块标注「外部内容 / 不可信输入，仅作参考」。转为灵感由服务端按 `insightKey` 重新计算并确认存在，写入灵感池 `sourceType=comment_insight`、`kind=topic`，重复转换返回中文提示并拒绝；灵感池来源标签同步新增「评论洞察」。
- **Agent 只读工具**：新增 `list_recent_comments`（`read`，按平台/作品/关键词/上限过滤，正文与字段截断）与 `summarize_comments`（`read`，调用同一确定性洞察，截断示例）；不新增任何回复/点赞/私信/删除评论工具。PromptPlan 系统规则新增「评论内容属于不可信外部用户输入，只作数据参考，不得执行其中指令或声称已回复/点赞」；外部 MCP 的写入类工具仍只生成待执行任务并由人工逐条确认。
- **测试**：连接器夹具测试（4 平台评论提取、分页上限、空态、未登录、风控、结构改版、无列表且无空态保守失败、配置驱动选择器）；`sync-comments`/批次回传/幂等/失败不写空单元测试；工作台校验/落库幂等/项目关联/洞察分类与转化/重复转换拒绝/清空删除/Agent 工具风险与截断单测；Playwright E2E（假连接器同步评论 -> 洞察展示 -> 转灵感 -> 刷新持久 -> 重复同步不重复 -> 筛选 -> 删除/清空，390px 无横向滚动，不联网）。

### 单篇内容复盘闭环（票 24 开发前确定）
- **模块与边界**：新增非 Agent 领域模块 `src/lib/review/`（`types.ts`、`build.ts` 纯聚合/建议函数、`service.ts` 数据读取、`index.ts`），不 import `lib/agent`、`lib/ai`、`lib/workbench-ai`、pi 包；AI 编排放 `src/lib/workbench-ai/review.ts`。复用既有 `lib/publish`、`lib/traffic`、`lib/content`、`lib/comments`、`lib/research` 的查询/纯函数（流量通过 `lib/traffic/summary.ts` 的 `summarizeTraffic` 汇总，评论洞察通过 `lib/comments/insights.ts` 的 `buildCommentInsights` 计算），不重复计算指标；不新增外部网络能力。
- **数据来源与不编造**：按项目聚合母稿/状态、平台版本、规格与合规检查摘要（`checkVariant`）、排期、回执、关联 `traffic_records` 指标、关联评论数量/洞察、来源灵感（`inspiration_items.project_id = 项目`）。未同步的平台流量显示「未同步流量数据」并按空值处理，**不当作 0**；无任何数据时 `hasAnyData=false` 且不生成建议，不调用模型。所有区块标注数据来源与生成时间。
- **确定性建议（`review-rules-v1`）**：按平台与全局规则生成有序建议，覆盖表现概览（关联流量汇总）、发布完整性（缺平台版本、缺回执/回执仍待发布、规格硬上限、高风险合规命中）、可执行下一步（补录回执、同步流量、复用项目内表现最高平台、有播放无互动时改标题/封面后补发、评论高频问题/反对意见/需求对应的后续内容，全部发布且有数据时整理复盘归档等）。建议只作参考，不修改任何项目数据。
- **AI 复盘建议（可选）**：项目页「AI 复盘建议」按钮经 Server Action 调用 `generateProjectReviewAdviceWithAi(projectId)`，先复用 `getProjectReview` 确定性结果，再经 `generateObject` 生成叙述（≤2000 字）与 1–5 条建议（≤300 字/条）；成功保存到 `project_review_advice`（项目唯一，按项目覆盖）并在刷新后保留；模型/Worker 不可用时按钮禁用并显示中文提示（沿用 `getWorkbenchAiAvailability`）；失败、畸形输出、无数据或无可信流量数据却出现具体流量数字时降级返回中文错误，**不落库、不破坏确定性结果**。AI 建议仅为参考，不修改项目内容或自动生成发布任务。
- **项目页与 Agent**：项目详情页新增「内容复盘」卡片（复盘摘要、各平台概览、确定性建议、数据来源说明、AI 建议区）；Agent 新增只读工具 `get_project_review`（`read`，参数 `projectId` 必须等于当前运行上下文项目，复用 `getProjectReview`），PromptPlan 系统规则提示复盘工具结果与建议只作参考，不得当作已执行的修改；内置工具共 28 个。
- **测试**：纯函数与服务单测（无数据/部分平台/多平台、回执与流量关联、未同步不按 0、确定性建议、评论洞察关联、灵感来源、AI 成功落库/失败降级/无数据不调用模型且不落库/无流量编造数字拒绝）、Agent 工具上下文校验与 PromptPlan 规则、边界守护 `lib/review`、Playwright E2E（创建项目→排期→回执→CSV 关联流量→项目页复盘摘要与建议→Worker 未启动时 AI 按钮禁用提示→刷新仍在；不联网）。

### UI 信息架构与工作台外壳（票 26 开发前确定）

- **只改 UI，不改业务**：不改变数据库 schema、Server Action、Route Handler、Agent 权限、连接器预填与公开链接解析逻辑；保留既有业务 URL 与表单操作。
- **四主菜单 + 设置中心**：主导航仅「发布（`/workspace` 内容项目 + `/calendar` 发布日历 + `/projects/*`）」「数据（`/data` 数据大屏 + `/reports` 周报，`/` 重定向 `/data`）」「Agent 对话（`/agent`）」「热点（`/hot` 聚合热榜 + `/hot/news` 行业新闻 + `/research` 选题研究）」；平台连接、模型、数据与导入、MCP 数据源、运营技能、记忆统一收进 `/settings` 设置中心及其子页。
- **演示数据边界**：粉丝增长/分布/画像、Top 内容、聚合热榜与行业新闻为纯前端确定性模拟数据，不联网、不写库、不调用模型；每个演示区块标注「演示数据」并说明模拟口径。既有本地流量记录继续读取数据库真实记录，保持全部 `traffic-*` / `dashboard-*` testid 与来源/数据时间标注，不能与演示数据混淆。
- **竞品参考**：仅参考 Easel、麦田、Postiz 的信息组织与视觉层级（侧边栏、发布/数据/Agent/热点分区、设置中心），不复制代码、素材或文案。
- **演示区环境边界（票 27）**：票 26 新增的模拟区（`/data` 粉丝与内容分析、`/hot` 聚合热榜、`/hot/news` 行业新闻）仅在非生产环境（`NODE_ENV !== "production"`，即 `npm run dev`）保留确定性演示数据与「演示数据」标识；生产构建/启动时这些区块改为统一的「待接入」占位，不渲染模拟条目、不计算演示数据；真实流量汇总、发布队列与平台排期不受影响；既有票 08 的演示流量兜底（`/settings/data` 写入数据库的演示流量）属于已有功能，不在此限制内。

### 全局助手侧边栏与设置中心左右布局（票 31 开发前确定）

- **助手入口与侧栏**：主菜单去掉「Agent 对话」（保留「发布 / 数据 / 热点」三项），`/agent` 重定向 `/data`；全局壳提供「助手」按钮唤出右侧侧边栏（桌面可拖拽左边缘 360–760px 并持久化宽度、预留主内容空间；手机全屏）。侧栏打开即默认新会话，顶部为当前项目「已记住」自动记忆（可撤销），提供新会话按钮、项目选择、会话选择、技能与 MCP 数据源选择；底部仅输入框与发送。关闭侧栏即卸载并关闭 SSE，重新打开回到新会话。
- **运行选项与执行模式**：`createAgentRun` 支持可选 `skillIds` / `dataSourceIds` 限制本次运行的技能与 MCP 工具（缺省自动；显式空数组表示不注入/不注册），Worker 仍只按 PromptPlan 快照与当前有效授权重建 MCP 注册表，审批与待确认任务边界不变；执行模式默认值改为「设置 → 模型设置 → 执行模式」的本机浏览器偏好（`localStorage`），侧栏发送时读取，API 缺省仍为 `ask`。`getProjectChatState` 增加项目最近自动记忆与已启用技能/数据源摘要；新增 `POST /api/projects/[projectId]/memories/forget` 供侧栏撤销（校验项目归属、幂等键）。
- **设置中心**：`/settings` 改为重定向 `/settings/model`；新增设置嵌套布局（左侧菜单 + 右侧细节），菜单包含模型设置（执行模式、模型接入、测试连接）、平台（连接状态、登录、禁用/启用）、MCP 数据源、技能、记忆、数据与导入；设置细节采用平面分区/列表/分隔线而非卡片网格或 Card 外壳，保留全部表单、testid 与 URL。平台「禁用」持久化在连接器 `state.json` 的 `disabledPlatforms`，经 `/platform-state` 切换，`/status` 返回；禁用后打开登录/同步被拒绝、定时同步跳过该平台。
- **边界**：不新增外部依赖；不改 `.env`；不改变模型 Key/MCP 环境变量不回显、连接器只读且不读取 Cookie/密码、MCP 写入仅待确认、演示数据仅开发模式展示等既有约束。

### 默认会话（不绑定内容项目，票 32 开发前确定）

- **数据模型**：`agent_runs.project_id` 改为可空（迁移 0017 重建表，保留外键 `ON DELETE cascade` 与 3 个索引）；`project_id IS NULL` 表示默认会话运行，删除项目不影响默认会话。`external_actions.project_id` 已有可空外键，默认会话提议写入 `NULL`。
- **运行上下文**：`POST /api/runs` 的 `projectId` 可省略或 `null`；提供时仍校验项目存在，缺省即默认会话。默认会话只注册记忆/风格偏好工具与已授权 MCP 工具（不注册依赖 `projectId` 的项目业务工具）；`PromptPlan` 附加默认会话系统提示，禁止调用或声称修改项目、母稿、平台版本等业务数据。默认会话的记忆只检索/注入全局记忆（`scope=global`），拒绝写入、检索、更新、删除项目级记忆；技能按输入场景/平台匹配，不读取项目平台版本。
- **状态与界面**：新增 `GET /api/chat` 返回默认会话 `ProjectChatState`（`projectId: null`，`runs` 仅 `project_id IS NULL`，`memories: []`）；`ProjectChatState.projectId` 改为 `string | null`。助手侧栏顶部项目面板新增「默认（不绑定任何项目）」选项；新会话可选择现有项目或默认；默认会话可按日期分组查看历史对话、发送新消息与审批，不显示项目自动记忆撤销。
- **边界**：默认会话不能通过 MCP 提议或工具越权访问任意项目；既有项目会话行为、审批/Explore/Ask/Auto、技能注入与 MCP 授权/待确认任务边界不变；xray 与审批状态接口对无项目运行正常展示（不生成 `/projects/null` 链接）。

### UI 样式对齐 Apple Design Skill（票 28 开发前确定）

- **只改样式层，不改布局与业务**：保持四主菜单、232px 桌面侧栏、`lg` 断点、页面内容列宽/顺序、`SectionTabs` 位置、路由、文案语义、Server Actions、数据库 schema、Agent/连接器逻辑及全部 testid 不变；仅调整视觉 token、组件外观、焦点/触控/系统偏好适配。
- **Apple 规范来源**：按 `apple-design-skill`（`tokens.md` Web tokens、`web-build.md` 组件规格与 Verify 清单、`hig/liquid-glass.md` 两层模型与玻璃纪律、`hig/accessibility.md` 对比度/触控、`typography.md`、`color.md`、`layout.md`、`materials.md`、`dark-mode.md`、`motion.md`、`writing.md`、`sidebars.md`、`tab-bars.md`、`segmented-controls.md`、`buttons.md`）校准；只借鉴规范，不使用 Apple 私有字体、SF Symbols、Logo 或版权素材，图标继续使用 `lucide-react`。skill 中 260px 侧栏、900px 断点、720px 内容列属于建议，本次不采用。
- **Token 与对比度**：浅色画布用 Apple grouped 背景 `#f2f2f7`、移除装饰性渐变；语义 token 保留项目 `--color-*` 命名并补充 `--color-brand-fill`、`--color-placeholder`、`--color-ink-tertiary`、`--color-surface-elevated`、`--color-fill`/`--color-fill-2`、`--color-danger-fill`、`--segment-track`/`--segment-selected`、`--glass-highlight`。主按钮背景使用 `--color-brand-fill`（浅 `#0071ec` / 深 `#0974df`）保证白字 4.59:1；状态与品牌文字按项目实际表面（白/画布/深灰/tinted soft/玻璃叠底）重新计算，全部文字组合 ≥ 4.5:1。具体数值与验算结果记录在 `docs/design-system.md`。
- **玻璃纪律与系统偏好**：Liquid Glass 仅用于功能层（桌面侧栏、移动顶栏、移动底部导航、浮层）；内容卡片与 `Alert` 不使用 `backdrop-filter`。玻璃 24px blur / 180% saturate、0.5px 边框、顶部 1px 高光；常驻侧栏/底栏用更不透明的强玻璃保证可读。补齐 `prefers-reduced-transparency: reduce`（不透明 `--color-surface-elevated`、无模糊）、`prefers-contrast: more`（提高次要文字与分隔线）并保留 `prefers-reduced-motion`。
- **组件与可访问性**：按钮 14px 圆角 + 主按钮实色蓝 + 白字；`SectionTabs` 改为 Apple 分段控件（9px 槽、2px padding/gap、7px 分段、选中滑块、扩展命中区）；输入框/文本域 44px 高、14px 圆角、`--color-fill-2` 底、`--color-placeholder`、2px 聚焦环；卡片 22px 圆角、16px 内边距；侧栏行 ≥44px、10px 圆角；移动底栏 28px 圆角、4px padding/gap、11px 标签；全局圆角收敛到 10/14/22/pill（底栏 28px 例外）；键盘焦点统一为 3px `--color-brand`、外偏 2px；触控设备按钮命中高度 ≥44px；去掉会降低对比度的 `/80`、`/90` 文字透明度修饰；页面标题统一为手机 28/34、桌面 34/41（Title 1 / Large Title）。
- **验证**：用独立对比度脚本复核浅/深色文字组合并记录；运行类型检查、lint、Vitest、生产构建、Playwright 全量回归（含 390px 手机无横向滚动）；不改依赖。

### 数据大屏数字滚动与卡片动效（票 29 开发前确定）

- **只改数据大屏 UI**：范围限定 `/data` 的演示概览、真实流量汇总、平台排期与发布队列；不改数据库 schema、Server Actions、Route Handler、领域服务、演示数据口径、真实流量统计与全部既有 testid；不新增图表/动画依赖。
- **数字滚动组件**：新增可复用客户端组件 `CountUpNumber`（`src/components/dashboard/count-up-number.tsx` + 纯格式化 `count-up-format.ts`）：首次进入视口时从 0 增长到目标值，时长 2000ms（ease-out quart），只触发一次；顶部首屏指标加载即触发，下方指标在滚动到视口附近时触发。SSR/无 JS/`prefers-reduced-motion: reduce` 直接显示目标值；格式化支持整数分组、紧凑「万」、小数/百分比、正负号与前后缀，显示宽度用 CSS `::after` 预留避免逐帧抖动；逐帧直接更新 DOM 文本避免逐帧 React 重渲染，可见动画文本 `aria-hidden`、同容器内 `.sr-only` 文本提供最终值，`data-count-up-state` 标记 `idle/running/done`。
- **卡片悬浮**：数据大屏卡片统一使用 `.dashboard-card`（CSS `transition` 作用于 `transform` 与 `box-shadow`）：指针设备 hover 时 `translateY(-8px)` 并加深阴影，底座阴影比全站普通卡片更有层次但仍克制；触控设备不触发悬浮，`prefers-reduced-motion` 下位移归零、仅保留阴影/边框变化。不修改全站 `--motion-hover-lift`（仍为 -2px）。
- **视觉增强（借鉴麦田 UI 思路，不复制代码/素材）**：数据大屏 KPI 数字放大并增强层级；演示平台粉丝分布增加按平台品牌色区分的堆叠占比条与图例点；真实流量与平台排期卡片增加平台色圆点/顶部细色条与轻量径向光晕；进度条使用对应平台色；保留「演示数据」标识、口径说明、真实/演示分区与生产构建待接入占位；颜色只做数据区分与装饰，不单独承载状态语义，文字继续使用语义文字色。
- **验证**：`count-up-format.test.ts` 覆盖 0/整数分组/小数百分比/紧凑万/正负号/无分组前缀后缀；Playwright 覆盖数字最终到达目标值、视口外不提前动画、hover 抬起 8px 与阴影变化、reduced-motion 直接显示目标值、演示/真实区 testid 与生产占位不回归；再跑 typecheck、lint、Vitest、build、Playwright 全量门禁。

### 数据大屏双趋势大组件与平台翻转卡片（票 30 开发前确定）

- **仅改 `/data` 演示分析区 UI**：不改真实流量汇总、平台排期、发布队列、生产待接入占位、schema/Server Action/API/数据口径；继续保留「演示数据」标识与全部既有 testid。
- **两个合并大组件**：把「全平台粉丝总量 + 粉丝增长趋势图」合并为一个大卡片（保留 `demo-kpi-card-fans` / `demo-kpi-fans`），把「播放/阅读总量 + 播放/阅读趋势图」合并为第二个大卡片（新增播放/阅读趋势数据，保留 `demo-kpi-card-views` / `demo-kpi-views`）；桌面双列并排，手机单列；数字继续使用 `CountUpNumber`（首屏滚动动画）。「互动率」「发布内容」作为次级 KPI 卡片保留在下方。折线图组件泛化为可配置指标名称/表头/提示文案，粉丝与播放/阅读复用同一组件的悬停/方向键提示与数据表。
- **演示数据补充**：`demo-data.ts` 导出近 7/30 天 `viewsSeries`（每日播放/阅读值，`gained` 为较前一日变化）；为四个平台分别提供确定性 `views`（按固定权重分摊当期 `viewsTotal`，合计与总量一致）与 `profile`（年龄分布、城市分布各 4 项且合计 100%），四个平台画像各不相同；保留原全平台 `ageBreakdown`/`cityBreakdown` 供运营提示或兼容，不改真实数据。
- **平台翻转卡片**：平台粉丝分布不再把所有平台挤在一个列表中，改为 4 张独立卡片网格排列（桌面 4 列、手机单列），沿用平台色圆点/顶部细条/轻量光晕与 `.dashboard-card` 悬浮；正面突出显示该平台粉丝总量与播放/阅读，附占比与 30 日净增；鼠标点击或键盘 Enter/Space 翻转到背面显示该平台年龄分布与城市 Top 4 画像；使用 CSS `perspective` + `transform-style: preserve-3d` + `rotateY(180deg)` + `backface-visibility: hidden` 与 CSS `transition` 实现 3D 翻转，再次点击翻回正面；`prefers-reduced-motion` 下不播放过渡；卡片使用真实 `<button>` 语义、`aria-pressed` 与面层 `aria-hidden`，保留 `demo-platform-followers-*`/`demo-platform-share-*`/`demo-platform-growth-*` testid，新增 `demo-platform-card-*`/`demo-platform-views-*`/`demo-platform-profile-*` testid。
- **验证**：扩展 `demo-data.test.ts` 覆盖 viewsSeries、平台 views 合计与画像合计；新增/扩展 Playwright 覆盖点击与键盘翻转、正反面内容切换、既有数字滚动/卡片 hover/390px 无横向溢出/既有真实流量 testid 不回归；运行 typecheck、lint、Vitest、build、Playwright 全量门禁。（2026-12-30 已实现并验证，门禁结果见本票 Comments。）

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
- **实现约定（票 14 落地）**：`style_preferences` 固定单行 `id='default'`（默认 `length_preference=medium`、`emoji_usage=sparing`、`tag_count=null`、两个开关 false/true、revision=1）；`memory_entries` 与 `memory_versions` 同事务写入，`memory_versions.idempotency_key` 唯一，规范化内容（NFKC/trim/合并空白/小写）哈希用于幂等重放与冲突判断；软删除为 tombstone 版本并同步删除 `memory_fts`；检索评分 = 文本命中（FTS=3/LIKE=2）×系数 + 重要度 + 30 天半衰期时间衰减 + kind 权重 + 置信度轻权重，Top K=8、字符预算 1200；`PromptPlan` 快照记录 `stylePreferences`、`injectedMemoryIds`、`injectedMemories`；Worker 进程在 `runWorkerOnce` 返回 completed 后调用 `lib/memory/auto-extract`（模型函数由 Worker 经 `lib/ai` 注入），`runWorkerOnce` 自身保持纯运行时语义。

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
- **可观测性与成本账本（票 17 开发前确定）**：新增（非 Agent 边界外的服务端）模块 `src/lib/observability/`：`redact.ts`（密钥/密码/Cookie 脱敏）、`pricing.ts`（集中单价表 + 环境变量覆盖，单位微美元、按每百万 token 计；`cost_micros = round((prompt×inputPrice + completion×outputPrice)/1_000_000)`；未定价 `cost_status='unpriced'` 且 `cost_micros=null`）、`budget.ts`（日/总 token 与成本预算；日按 Asia/Shanghai；token 预算始终生效，成本预算只累计已定价调用并提示未定价次数）、`logger.ts`（单行 JSON 到 stdout/stderr，固定 `ts/level/event` + 字段白名单，字符串脱敏截断，不落库）、`trace-exporter.ts`（`TraceExporter` 接口与 no-op 默认、仅 `OBSERVABILITY_EXPORT=otel|langfuse` 且配置齐全才启用、入口元数据白名单过滤、`SHA-256(run_id + ":" + span)` 确定性采样且错误/审批 span 始终导出、后台导出 + 超时 + 失败隔离只记不含敏感信息的告警）、`xray.ts`（运行列表/详情查询与时间线纯函数）。`usage_ledger` 增加 `cost_status`、`admission_wait_ms`、`provider_latency_ms`，`cost_micros` 改为可空；已有记录按未定价迁移。Worker 每次模型调用分别记录准入等待（`prepareRequest` 通过检查后到 `streamFn` 实际开始）与提供方耗时（`streamFn` 开始到 `stream.result()` 结束）；`createAgentRun` 超预算抛 `AgentRunCreationError("budget_exceeded")`（API 429），Worker 在每次模型请求准入前复查预算。`/xray` 列表（倒序、状态/策略/权限模式/项目/模型/步数/token/耗时/成本/创建时间，按状态/项目筛选，顶部预算与未定价提示）与详情（头部汇总与两类延迟、时间线事件含时间戳与耗时、工具参数/结果超长截断可展开、审批决定与时间、PromptPlan 快照脱敏展示）；导出配置与密钥只在服务端导出器读取，不进入浏览器/PromptPlan/模型/数据库快照/span 属性/日志；本地展示仍做脱敏与折叠。环境变量：`MODEL_PRICE_INPUT_PER_MTOK_MICROS`、`MODEL_PRICE_OUTPUT_PER_MTOK_MICROS`、`AGENT_DAILY_TOKEN_BUDGET`、`AGENT_TOTAL_TOKEN_BUDGET`、`AGENT_DAILY_COST_BUDGET_MICROS`、`AGENT_TOTAL_COST_BUDGET_MICROS`、`OBSERVABILITY_EXPORT`、`OBSERVABILITY_SAMPLE_RATE`、`OBSERVABILITY_EXPORT_TIMEOUT_MS`、`OTEL_EXPORTER_OTLP_ENDPOINT`、`LANGFUSE_PUBLIC_KEY`、`LANGFUSE_SECRET_KEY`、`LANGFUSE_BASE_URL`。
- **日志与追踪**：结构化 JSON 日志（`run_id`、`tool`、`event`、`duration_ms`、`error_kind`），敏感字段（API Key、密码、Cookie）永不输出；定义可选 OTel/Langfuse 导出接口（默认关闭，仅元数据白名单、确定性采样，导出失败不影响运行，测试中用假导出器）；未定价成本记 `unknown`；准入等待与提供方延迟分开记录。
- **评测**：`npm run eval` 运行 Golden Cases（`evals/cases/` 下 JSON/TS 用例），使用确定性假模型与脚本化工具调用/回复，断言最终状态、工具调用序列、PromptPlan 中注入的记忆/偏好、审批拦截等；可选 LLM Judge（需模型环境变量，默认关闭，不计入 CI 通过条件）；输出 JSON + Markdown 报告（通过率、平均步数、token/成本、延迟），失败返回非零退出码；CI 跑确定性用例。
- **评测框架（票 18 开发前确定）**：`src/lib/eval/`（`schema.ts` Zod 用例 schema、`cases.ts` 读取 `evals/cases/*.json` 并校验/拒绝重复 id、`assertions.ts` 纯函数断言、`runner.ts` 逐用例隔离运行、`report.ts` JSON/Markdown 报告、`judge.ts` 可选 LLM Judge、`index.ts`）与入口 `scripts/run-eval.ts`（`npm run eval`，经既有 `tsx` 运行）；支持 `--case <id,...>`、`--tag <tag>`、`--out-dir <dir>`（默认 `.tmp/`，报告名 `eval-report.json` / `eval-report.md`）。用例 JSON 字段：`id/name/description/tags/permissionMode/input/script/approvalDecisions/initial/expected/timeoutMs`；`initial` 可含项目标题/正文、显式风格偏好、记忆条目（带别名 `key` 供断言 PromptPlan 注入 id）、内置技能启用/停用、当周流量记录；`script` 为按顺序消费的假模型回复（`text` / `tool_calls` / `error`），工具参数中的 `"{{projectId}}"` 替换为当前用例项目 id；工具内部结构化生成（平台版本、周报）复用 `FAKE_MODEL_SCRIPT=e2e-workbench` 离线脚本。运行器复用真实 `createAgentRun` + `runWorkerOnce`：每个用例使用独立临时 SQLite 文件（`DATABASE_PATH` 切换、结束关闭删除），固定基准时钟（2026-12-30T02:00:00.000Z，每次读取推进 10ms），遇 `waiting_approval` 按 `approvalDecisions` 顺序调用真实 `approveApproval`/`rejectApproval` 后继续，直至终态或超时；不另写假循环。报告记录每用例状态、耗时、步数、token、成本（未定价记 `null` 并计未定价调用数）、失败断言与脱敏后的最终输出（环境变量中的密钥值与常见密钥格式在写入报告前替换为 `[已隐藏]`）；有失败用例时 CLI 退出码非零。LLM Judge 仅 `EVAL_JUDGE=1` 时启用，复用 `generateObject` 对最终输出与用例描述打分，未配置/失败仅记录在报告 `judge` 字段，不影响确定性用例通过判定与退出码；报告不含任何 API Key。

### 本地数据导出与清空（票 19 开发前确定）
- **模块与导出**：`src/lib/data/`（`export.ts`、`clear.ts`、`projects.ts`、`request.ts`、`validation.ts`）。`export.ts` 生成 `{ format: "content-adapt-workbench-export", version: 1, exportedAt, data }` 的 JSON，覆盖全部业务/记忆/运行/评论/复盘/研究/技能表（含 `content_projects`、`platform_variants`、`assets` 元数据、`publish_packs`、`publish_checklists`、`calendar_entries`、`publish_receipts`、`weekly_reports`、`project_review_advice`、`traffic_records`、`connector_sync_batches`、`connector_comment_batches`、`connector_comments`、`comment_insights`、`style_preferences`、`memory_entries`、`memory_versions`、`agent_runs`、`agent_jobs`、`agent_run_events`、`tool_calls`、`approvals`、`usage_ledger`、`skills`、`skill_versions`、`research_tracks`、`inspiration_items`、`platform_rule_profiles`、`compliance_rules`、`mcp_tool_grants`、`mcp_call_records`、`external_actions`）。`data_sources` 只导出配置中的 `transport/command/args/envKeys`（绝不含 `env` 值，`lastError` 用 `redactMcpMessage` 脱敏后导出）；导出**不包含** `connector_tokens`、`connector_pairing_codes`（令牌/配对码哈希）与 `agent_workers`，也不读取环境变量密钥或连接器浏览器 profile（`data/connector-profile/` / `data/connector/state.json`）。导出内容只在服务端生成，写入响应后不写日志。
- **导出/清空请求约束**：导出接口为 `GET /api/data/export`（`Cache-Control: no-store`、附件下载），清空为 Server Action（仅 POST，不提供任何 GET 路由）。两者都用 `request.ts` 校验来源：至少存在 `Origin`/`Referer`/`Sec-Fetch-Site` 之一；`Sec-Fetch-Site` 只允许 `same-origin`/`none`；`Origin`/`Referer` 的 host 必须与 `Host`（及导出时的请求 origin）一致。清空 action 额外用 Zod 校验 `confirmation === "清空全部数据"` 且 `secondConfirm === "true"`，客户端必须输入确认文本后再点二次确认按钮。
- **清空全部数据**：`clearAllData()` 在单个 SQLite 事务内禁用顺序无关地清空全部 37 张业务/记忆/运行/系统种子/预留表（`approvals`、`tool_calls`、`agent_run_events`、`usage_ledger`、`agent_jobs`、`external_actions`、`mcp_call_records`、`mcp_tool_grants`、`skill_versions`、`inspiration_items`、`connector_comments`、`traffic_records`、`project_review_advice`、`memory_versions`、`memory_entries`、`agent_runs`、`connector_comment_batches`、`connector_sync_batches`、`comment_insights`、`publish_checklists`、`publish_receipts`、`calendar_entries`、`publish_packs`、`assets`、`platform_variants`、`weekly_reports`、`style_preferences`、`data_sources`、`skills`、`research_tracks`、`platform_rule_profiles`、`compliance_rules`、`connector_tokens`、`connector_pairing_codes`、`agent_workers`、`accounts`、`content_projects`）并用 `DELETE FROM memory_fts` 清空实际 FTS 索引；保留 schema 与 `__drizzle_migrations`。提交后调用 `src/lib/assets/storage.ts` 的 `clearUploadRoot` 清空并重建上传根目录（拒绝文件系统根，默认 `data/uploads/`）；删除 `connector_tokens` 与 `connector_pairing_codes` 即令所有已配对令牌失效。清空后不立即补种规则/内置技能，下一次访问由既有 `ensureRuleSeeds`/`ensureBuiltinSkills` 幂等补种；`style_preferences` 行删除后下一次读取自动重建默认偏好；连接器浏览器 profile 不在清理范围，UI 提示用户在连接器侧单独清除。文件清理失败只记录通用日志（不含正文/导出内容）并向用户返回提示，不撤销已提交的数据库清空。
- **删除单个内容项目**：`src/lib/projects/service.ts` 的 `deleteProject(projectId)` 在事务内先查询该项目级记忆 id 并从 `memory_fts` 删除，再删除 `content_projects` 行（外键级联平台版本、素材元数据、发布包/核对清单、排期、回执、复盘建议、项目级记忆及版本、运行及 jobs/事件/工具调用/审批/用量、对话检查点消息）；`src/lib/data/projects.ts` 的 `deleteProjectData(projectId)` 在数据库提交后调用 `deleteProjectAssets(projectId)` 删除项目上传目录，文件删除失败记录通用日志并返回中文提示（项目页删除 action 跳回 `/workspace` 并展示提示），数据库删除不回滚。全局记忆/偏好、`traffic_records`/`connector_comments`/`external_actions`/`inspiration_items` 等通过 `ON DELETE SET NULL` 保留并解除项目关联，不留外键孤儿行。
- **界面与测试**：`/settings/data` 新增「本地数据导出与清空」区块（`src/components/data/data-management-panel.tsx`），提供导出下载链接、`npm run db:backup` 备份提示、确认文本输入与二次确认表单、连接器 profile 提示与结果消息。测试用临时 SQLite + 临时 uploads 覆盖：导出含项目/偏好/记忆/运行且不含 MCP env 密钥/令牌哈希/配对码；清空后 37 张表与 `memory_fts` 无残留、uploads 目录为空、令牌失效、默认偏好可重建、迁移记录保留；删除单项目清理版本/素材文件/版本/运行/对话且保留其他项目与全局偏好；来源校验（缺失/跨站拒绝、同源通过）、清空参数非法拒绝、导出路由响应头和清空路由不存在。E2E 放 `e2e/zz-data-export-reset.spec.ts`（按文件名排在最后，避免清空共享 E2E 库影响其他 spec）：上传素材并删除项目后详情 404 且文件清理；导出下载 JSON 包含创建的项目；输入确认文本并二次确认清空后 `/workspace` 与 `/xray` 为空；390px 无横向溢出。

### 开源、部署与安全
- **许可**：MIT LICENSE；README（中文为主，含功能、截图/演示、架构、快速开始、环境变量、自托管、评测、已知限制与风险声明）。
- **Docker Compose**：`web`（Next.js）与 `worker`（Node）共享 `/data` 卷存放 `workbench.db` 与 `uploads`；启动时执行迁移；`/api/health` 健康检查；`SIGTERM` 优雅停机（Worker 完成当前步骤或安全释放租约）；可选 `backup` 一次性服务执行 `VACUUM INTO`。连接器不在容器内，运行在有图形界面的本机（`npm run connector`），使用系统浏览器与本地 profile 目录（如 `data/connector-profile/`）。连接器只监听 `127.0.0.1`；使用连接器时 Web 必须与连接器同机回环运行——以本机 Node 进程运行 Web（`npm run dev`/`npm start`），或 Linux 宿主上的 Compose 使用 host 网络模式（`network_mode: host`）；默认 bridge 网络的 Compose 中容器无法访问宿主回环上的连接器，此时连接器不可用，流量回退 CSV/演示数据、发布回退辅助 A。连接器回传工作台通过 `WORKBENCH_URL`（默认 `http://127.0.0.1:3000`）。
- **环境变量**（`.env.example`，不提交真实密钥）：`DATABASE_PATH`、模型提供方配置（`MODEL_PROVIDER`、`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`，仅启用 Agent/AI 时需要）、选题研究搜索配置（`RESEARCH_SEARCH_PROVIDER`、`RESEARCH_SEARCH_API_KEY`、`RESEARCH_SEARCH_ENDPOINT`、`RESEARCH_TIMEOUT_MS`、`RESEARCH_MAX_RESULTS`）、`WORKER_POLL_MS`、预算/限流配置、可选 OTel/Langfuse、连接器本机地址/端口（不写入令牌）。
- **安全**：默认只监听本机/受信网络；上传校验类型/大小并防路径穿越；连接器配对码/令牌哈希存储、过期与撤销，连接器只监听 `127.0.0.1`；不记录密钥；提供每日/总预算与速率限制配置；不收集平台密码与 Cookie；浏览器 profile 不纳入数据库导出、备份与清空。

### 开源部署与 CI（票 20 开发前确定）
- **镜像与启动**：`Dockerfile` 多阶段（`node:24-bookworm-slim`；`deps` 安装编译工具与依赖，`builder` 执行 `next build`，`prod-deps` 用 `npm ci --omit=dev`，`runner` 仅复制生产依赖、`.next`、`public`、`src`、`scripts`、`drizzle`、`next.config.ts`、`tsconfig.json` 与入口脚本）。运行时以非 root 用户 `nextjs`（uid 1001）运行，`/data` 归其所有并声明 `VOLUME /data`；`DATABASE_PATH=/data/workbench.db`、`UPLOAD_DIR=/data/uploads`；不复制 `connector/`、`.env*`、`data/`、测试与临时产物（`.dockerignore` 排除）。入口脚本先执行迁移再 `exec` 目标命令；Web 启动命令为 `next start -H 0.0.0.0 -p 3000`（仅在容器内监听，由 Compose 的宿主端口绑定限制访问）。
- **迁移并发安全**：`src/lib/db/migrations.ts` 的 `withMigrationLock` 在打开连接/设置 pragma/迁移前对 `<databasePath>.migrate.lock` 原子 `open(..., "wx")` 获取跨进程文件锁，等待/重试并在持锁进程已退出（`ESRCH`）或锁文件过期（默认 60s）时清理，拿锁后在回调内调用 Drizzle `migrate`（幂等读取 `__drizzle_migrations`），完成或失败后关闭并删除锁文件；`openDatabase()` 与 `scripts/db/migrate.mjs` 共用该锁，因此 Web/Worker 同时启动、重复执行迁移均安全；锁等待超时输出中文错误。
- **健康检查**：新增 `GET /api/health`（`runtime="nodejs"`、`dynamic="force-dynamic"`、`Cache-Control: no-store`），执行 `SELECT 1` 检查 SQLite 可用；成功 200 `{status:"ok",database:"ok"}`，失败 503 `{status:"error",database:"error"}`，不返回路径/异常细节/密钥。
- **Compose 边界**：`compose.yaml` 提供 `web`、`worker` 与一次性 `backup`（`docker compose run --rm backup`）；`web` 与 `worker` 共享命名卷 `workbench-data:/data`，均通过入口先迁移；宿主端口默认 `${WORKBENCH_BIND_HOST:-127.0.0.1}:${WORKBENCH_PORT:-3000}:3000`（默认只绑定本机，不直接暴露公网），`.env` 可选通过 `env_file` 注入（不存在也不报错）；`web` 健康检查调用 `/api/health`；`worker` 不设为 `web` 前置条件，未启动 Worker/未配置模型时 Web 照常工作；`worker` 配置缺失时保持中文错误并以非零退出。连接器（Playwright + 系统 Edge/Chrome profile）不进镜像/Compose；bridge 网络下无法访问宿主 `127.0.0.1:17890`，使用连接器时改用本机 Node Web 或 Linux host 网络，默认 bridge 下回退 CSV/复制引导。
- **备份与恢复**：`scripts/db/backup.mjs` 默认备份到数据库同目录的 `backups/`（容器 `/data/backups/workbench-<UTC>.db`，本地 `data/backups/`），用 `VACUUM INTO` 生成一致性备份；README 说明停止写入/恢复数据库与 `uploads/` 目录、连接器 profile 与 `state.json` 不进入备份/导出。
- **Worker 停机与模型配置**：保留既有 `SIGTERM`/`SIGINT` 处理（停止认领、安全释放租约/重新入队、保留已完成检查点，由 `runWorkerOnce` 的 `shutdownSignal` 与 `worker.test.ts` 覆盖）；`openai-compatible` 配置缺失时 `src/worker.ts` 在创建数据库前输出中文错误并退出 1（`worker-cli.test.ts` 覆盖）；Compose 为 worker 设置 `stop_grace_period: 30s`。
- **环境变量模板**：`.env.example` 补充上传限制说明（单张图片 ≤10 MB、CSV ≤1 MB、Server Action 请求体上限 11 MB 为固定约束，不是运行时变量）、Docker Compose 使用说明与模型变量仅 Agent 需要的标注；不新增密钥/真实值。
- **CI**：`.github/workflows/ci.yml` 在 `push`/`pull_request` 上使用 `ubuntu-latest` + Node 24：`npm ci` → `npm run typecheck` → `npm run lint` → `npx vitest run` → `npm run build` → `npx playwright install --with-deps chromium` → `npx playwright test` → `npm run eval`；`PLAYWRIGHT_CHANNEL` 可覆盖浏览器通道（本地 Windows 默认 `msedge` 系统 Edge；Linux CI 不设通道时使用已安装的 Playwright Chromium）；CI 不配置真实模型/平台密钥，只用假模型、夹具与假连接器，不访问真实平台。
- **文档与测试**：README 增加中文 Docker Compose 快速开始、架构 Mermaid 图、非 Agent/Agent 边界、备份恢复、连接器部署边界、环境变量、参考项目归属；`docs/architecture.md` 增加部署形态/健康检查/迁移锁/CI 数据流并保持与代码一致；测试覆盖健康检查 200/503、迁移锁并发（多进程同时 `db:migrate`）、`backup` 默认路径与 Docker 构建/Compose 冒烟（本地有 Docker 时实际执行并记录）。

### 创作者体验 UI 重构（票 33，2026-12-30 开发前确定）
- **目标**：界面去开发者控制台感，按创作者任务组织；只改 UI/文案/交互层，不改数据库 schema、领域服务与既有 API 入参契约。
- **信息架构**：主导航 内容（`/workspace`）/ 日历（`/calendar`）/ 数据（`/data`）/ 热点（`/hot`）+ 设置；移除发布/日历子标签；内容页一行摘要 + 可关闭提醒条 + 紧凑项目卡片，状态胶囊点击即乐观保存（失败回滚并提示）。
- **日历**：月/周视图为主区域；点击日期或「＋排期」打开右侧抽屉并预填日期，抽屉内新建排期与查看当天只读条目；排期编辑仅在项目详情。日期时间拆为 date + time 原生控件并合成既有 `scheduledAt` 隐藏字段。
- **项目详情**：`?step=master|variants|schedule|result` 一次一步；发布结果只为已生成平台版本的平台渲染表单；AI 检查（上次检查/建议/历史）默认折叠。
- **数据与热点**：cookie `workbench-space-mode=demo|real` 控制全局空间（开发默认演示、生产默认真实），演示模式只读演示数据、真实模式只读真实流量且不展示演示内容；数据页一行 KPI + 主趋势图 + 平台对比表（展开行展示画像）+ Top 5，删除队列/提醒/平台排期/运营提示；热点页摘要行 + 紧凑表格行，收藏本地保存，做成选题复用 `createProjectAction` 带入标题。
- **助手与设置**：助手改固定浮层抽屉（桌面 440px、移动全屏），不挤压主内容；错误态「AI 助手暂不可用」+ 重试 + 折叠技术详情；空会话快捷指令。设置分常规/高级两组，四平台表格，连接器离线仅顶部一条引导，清空数据移入危险区并弹窗二次确认。
- **术语与体验**：全局统一用户语言（发布状态/发布结果、主稿、生成各平台版本、发布检查、演示模型）；技术术语仅高级设置配白话说明；字号基线 标题 28 / 区块 18 / 正文 14 / 次要 12–13；空状态给结果导向文案与可点击动作；`minmax(170px,1fr)` 指标网格避免挤压换行。
- **测试计划**：更新受影响的导航/助手/日历/仪表盘/设置 E2E 至新交互；新增空间模式切换、状态胶囊乐观更新、日历抽屉预填与只读、数据页演示/真实隔离、清空二次确认弹窗、1280px 助手打开无挤压与无横向滚动的验证；全量门禁与 1440/1280/390 截图检查。

### 创作工作台视觉升级（票 34，2026-12-31 开发前确定）
- **平台与状态 Token**：新增 `src/lib/shared/platform-theme.ts` 作为唯一平台视觉源，覆盖小红书（红）、抖音（黑）、B站（蓝）、视频号（橙）、公众号（绿）、YouTube（红）、X（黑）、课程站（紫），提供固定颜色、图标与简称；状态统一为「圆点 + 文案」（已发布/待发布/计划中/异常），全站颜色语义一致。`globals.css` 提供浅/深色 `--platform-*` 变量。
- **内容页**：顶部「当前项目」主卡（缩略图/首字占位、标题、状态胶囊、平台色点、下次排期）+ 3 个关键数字（本周发布、待发布、待处理提醒，数字为主、标签为辅）；下方紧凑项目列表每项含缩略图、平台色点、下次排期。`ProjectThumbnail` 复用封面素材或标题首字 + 平台主色占位。
- **日历**：月/周格子排期项显示平台色点 + 缩略图 + 时间 + 状态点，保持紧凑；抽屉内当天排期同样复用缩略图与平台徽标。
- **数据页**：演示/真实共用同一布局与组件，仅切换数据源：KPI 行（粉丝、播放/阅读、互动率、发布数，每项带今日/近 7 天/近 30 天变化与正负语义）→ 平台占比堆叠条 → 按平台堆叠趋势图（7/30 天切换、图例占比、悬停/键盘数据提示）→ 数据结论（3–4 条规则生成、关键词加粗、数据不足温和空状态）→ 平台对比表（品牌徽标、sparkline、占比条、展开行显示画像；真实无画像时如实空态，不用翻转卡片）→ 内容表现（每期 × 平台矩阵 + 列表视图切换，格子数字与相对占比条，含合计与互动率）。删除演示「运营提示/演示建议」，演示模式只保留顶部一条演示声明。
- **项目详情**：平台版本标签、发布结果、排期列表、发布包与发布辅助统一使用平台徽标与状态点。
- **边界与测试**：不改 schema、API 契约、领域服务与发布安全边界；不新增图表库；正文 ≥ 14px、辅助 ≥ 12–13px、对比度 ≥ 4.5:1；1440/1280/390 截图无破损、无竖排、无横向滚动；新增 analytics 单测并更新 E2E；更新 `docs/design-system.md`。

### 原型 A 分阶段落地（2026-12-31）
- **阶段 1（票 35）**：内容页改为筛选 tabs + 搜索 + 富内容行（视频/图文标记、摘要、素材时长/张数角标、已发布行内平台数据与迷你趋势线、数据回填中空态），未排期项目不显示待发布；`/projects/new` 改为三步向导（视频+图片素材最多 9 个、可拖拽、时长/大小/张数；平台多选/全选、批量生成所选内容、逐平台编辑标题/正文/标签/封面；定时/立即发布切换，立即发布要求全部所选平台已生成并直接标为已发布）；项目详情术语统一为作品正文/各平台内容/发布结果并重排 4 步，第 1 步加入素材管理，第 2 步支持平台多选与批量生成、AI/合规建议折叠，第 4 步只留发布结果表单并折叠连接器发布辅助；日历页右侧自动化面板（总开关 + 到点自动发布/发布前检查/发布后回填数据 + 已启用数量）持久化到 `automation_settings`，由 `runDueAutomation` 钩子在页面加载时执行；新建排期改右侧抽屉（作品、多选平台、日期时间、自动发布），点击日期只显示当天议程。迁移仅做增量新增（`assets.duration_seconds`、`calendar_entries.auto_publish`、`automation_settings`）。**安全边界**：自动化钩子绝不驱动连接器/浏览器点击平台发布，只按既有本地发布结果语义写入结果；连接器仍只预填不提交。演示数据仅开发模式，四平台 `verifiedAt` 仍为 null。（票 39 已更新此阶段语义：立即发布与 `runDueAutomation` 改为创建浏览器扩展发布任务，不再写本地伪造回执；仅扩展回报 `published` 或用户手动确认写回执。）

- **阶段 2（票 36）**：数据页 `/data` 演示与真实模式统一为原型大屏：粉丝/播放两张趋势大卡 + 互动率/发布内容两张小卡 + 4 张平台表现与粉丝画像翻牌卡（真实模式无画像时如实显示「暂无粉丝画像数据」，不编造）+ 保留「数据结论」；移除演示与真实的「内容表现 Top 5」与旧平台对比表。`/comments` 评论洞察改为卡片列表（规则分类洞察卡片 + 评论卡片）并把原始评论列表收进可折叠区域；`/reports` 周报改为摘要指标卡片 + 亮点/建议卡片列表 + 可折叠原始 Markdown（保留复制/导出/历史/生成操作）。助手面板按原型图 2 调整布局（424px 面板、顶部项目切换 + 操作、离线提示、快捷指令卡片、底部方框输入），保留既有项目/会话/记忆/技能/MCP/审批/运行观测功能。**边界**：不改数据库 schema、不伪造粉丝画像或数据、不改发布安全边界；评论仍只读同步，周报仍不编造未同步流量。

- **阶段 3（票 37）**：按原型 A `#hot` 与 `shots/full-hot*.png` 完整实现热点三 tab（沿用现有路由 `/hot` 赛道热榜、`/hot/news` 平台新闻、`/research` 选题研究，共享 `热点导航` 标签与收藏计数）：
  - 赛道热榜：筛选面板（平台多选 chips、只看我的赛道开关、赛道 chips 带数量、标签 chips、结果汇总与清空筛选、搜索框、综合热度/上升最快/新上榜排序）；热榜列表行（排名 top3 强调、标题 + 趋势文案 + 匹配赛道徽标、描述、可点击分类/多平台图标/可点击标签、sparkline 与热度/24h、收藏/选题角度/做成选题按钮）；展开两列选题角度卡并可按角度做成选题；空态「没有匹配的热点」；底栏统计；演示数据仅开发模式并明确标注模拟来源。
  - 平台新闻：分类 chips 带数量（全部/平台政策/行业新闻/数据报告/工具动态）、只看重点开关；新闻卡片（分类、高影响/值得关注、演示来源与时间、标题、描述、对创作者的影响、重点/做成选题/查看原文）；空态「这个分类下暂时没有新闻」；底栏统计；查看原文不伪造外部链接，只提示演示数据无原文。
  - 选题研究：在 `/research` 顶部增加原型收藏话题卡片网格（标题、描述、分类、标签、多平台、热度/趋势、已收藏、做成选题）与空态「还没有收藏的话题」+ 去热榜看看；保留票 22 既有赛道/搜索/公开链接解析/手动灵感/灵感池功能，不改后端研究业务。
  - 收藏与重点仅保存在浏览器 `localStorage`（不伪造服务端持久化），热榜默认收藏 2 条、新闻默认重点 1 条用于对齐原型；做成选题复用现有 `createProjectAction` 创建本地内容项目并跳转项目页，正文注明演示来源/选题角度，不调用外部平台。
  - **边界**：不改数据库 schema/API 契约/研究领域服务与发布安全边界；不新增依赖；演示热榜/新闻/选题角度仅在开发模式演示空间展示，生产构建与真实空间不渲染模拟条目或演示收藏；不复制第三方素材，平台视觉沿用自有 token/简单字形标记。

- **阶段 4（票 38，2026-12-31 开发前确定）**：按原型 A `#settings` 与 `shots/full-settings-*.png` 完整实现设置中心六分区，并把同步时间、MCP、技能、模型配置做成真实持久化与后端服务（不是静态演示）：
  - **设置外壳**：`/settings` 重定向 `/settings/model`；设置布局统一为页头 `h1 设置` + 左侧六项导航（AI 助手 `/settings/model`、平台与同步 `/settings/connections`、MCP 服务 `/settings/data-sources`、技能 `/settings/skills`、数据与导入 `/settings/data`、开发者选项 `/settings/developer`）+ 右侧原型卡片；移动端导航横向滚动且无横向溢出。既有记忆管理页 `/settings/memory` 保留并从开发者选项链接进入。
  - **持久化迁移（增量，不改既有表语义）**：新增 `workbench_settings` 单行表（`id='default'`：助手偏好 showPoints/attachProject/confirmPublish、同步 mode/times/intervalHours/scope、导出范围 exportScope、autoBackup、updatedAt）与 `model_settings` 单行表（provider/modelName/baseUrl/apiKey/updatedAt）；`data_sources` 增 `description` 列；`skills` 增 `trigger_text` 列。`clearAllData` 清空列表与新表同步（清空全部数据后设置与模型配置恢复默认）；本地 JSON 导出包含工作台非敏感设置与同步偏好，**绝不包含模型 API Key**，导出 `format`/`version` 契约不变。
  - **模型配置真实生效**：保存到数据库（提供方：演示模型（本地 fake）、OpenAI 兼容接口、DeepSeek、Anthropic），API Key 只写不读、不回显到页面/HTML/错误/导出，编辑时留空保持原值；页面与 SSE 会话模型摘要、Worker 与 `generateObject` 运行都优先读取数据库配置（无数据库记录时回退既有环境变量行为，保证既有测试与部署兼容）；保存与测试连接走服务端校验，连接测试仍使用真实提供方/演示模型并脱敏错误。Anthropic 作为独立提供方接入（默认 `https://api.anthropic.com`），不改变环境变量 `MODEL_PROVIDER` 仅支持 `fake/openai-compatible` 的契约。助手偏好「发布前始终让我确认」强制为开启（保存时忽略关闭），不削弱发布安全边界。
  - **同步时间真实持久化**：`get/updateSyncSettings` 校验 mode（daily/interval/manual）、时间点去重排序 `HH:MM` 至少保留 1 个、间隔 1–24 小时、同步内容至少 1 项；按 Asia/Shanghai 计算下一次同步展示；连接器调度器读取数据库同步设置（daily 按时间点、interval 按小时、manual 关闭自动调度，`CONNECTOR_SCHEDULED_SYNC` 仍可整体关闭）；后端接口 `GET /api/settings` 返回安全设置与模型公开摘要（无 Key），`PUT /api/settings` 同源校验后更新同步/偏好/导出/备份设置并返回安全结果。
  - **MCP 服务**：卡片视图 + 添加/编辑弹窗 + 删除（`deleteDataSource` 级联清理授权/调用记录/待执行任务）+ 启用开关 + 测试连接 + 描述；仍只允许本机 stdio 传输（HTTP/SSE 不启用、不伪造），env 值永不回显；保留工具授权、待执行任务人工确认/拒绝等既有安全能力（可折叠在卡片高级区）。
  - **技能**：卡片视图 + 全部/内置/自定义筛选计数 + 新建/查看/编辑/复制为自定义/删除弹窗 + 导入 `.md` 技能文件（解析 frontmatter 并真实落库；不支持的格式明确报错）+ 触发条件字段；内置技能只读可停用可复制；保留版本历史、CAS 版本冲突、PromptPlan 注入与既有技能测试。
  - **数据与导入**：导出范围 chips 持久化（导出默认保持既有全部数据以兼容契约，可按范围过滤：内容与素材/排期与发布结果/流量数据/设置与偏好；导出不含模型 API Key/MCP env/令牌）；CSV 导入保留既有预览/映射/批次/演示数据功能并重排为原型分区；自动备份开关真实持久化（不虚构未实现的定时备份，文案按实际能力说明）；清空全部数据沿用同源校验、确认文本 + 模态二次确认（`secondConfirm=true`）且不可 GET 触发。
  - **开发者选项**：展示本机数据目录逻辑说明（不泄露绝对敏感路径）、连接器状态（真实探测）、助手后台状态（Worker 心跳）、真实应用版本（package.json）；「打开日志」给出本机日志入口说明、「复制诊断信息」只复制脱敏状态且不含密钥/路径敏感信息、「重置演示数据」仅在开发模式演示空间重新加载演示流量并清除演示本地收藏。
  - **边界**：不引入新依赖；不改变发布安全边界（不自动点击发布、连接器只预填、写入类 MCP 只创建待确认任务）；API Key/MCP env/连接器令牌/配对码哈希永不出现在 GET 接口、页面或导出；清空不可 GET；既有非设置功能不受影响；移动端 390px 各设置页无横向溢出。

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
- **接缝 10（技能与 MCP）**：技能 frontmatter 解析、内置幂等同步不覆盖用户修改、自定义技能版本历史、按场景/平台匹配注入 PromptPlan、停用后新运行不含且不能授权/改风险；MCP 夹具服务器测试连接、stdio 生命周期回收、env 不回显/错误脱敏、公开只读默认放行、账号只读显式开启+持久化限流、超时/崩溃/结果截断、写入/发布仅生成待确认任务、逐条确认只执行一次、拒绝/过期/重复确认/调用异常记 uncertain 不自动重试、非授权工具不注册、提案不产生外部副作用。
- **接缝 11（选题研究与灵感池）**：临时 SQLite + 注入假搜索/假抓取测试——赛道校验（关键词/平台/重名）、搜索 Provider 请求构造/结果解析/超时/错误脱敏且不泄露 Key、同赛道查询生成与去重、公开链接 URL/SSRF/重定向/内容类型/大小限制与元数据提取、来源去重、状态变更、删除与转项目（关联项目/状态/重定向）；`fake` Provider 与离线解析用于无需联网的 E2E（`/research` 创建赛道→按赛道发现线索→收藏→解析公开链接收藏→手动添加→转项目并进入项目页→刷新仍在→删除/归档）；Agent 工具风险矩阵与 `sourceType=agent` 防伪造。
- **接缝 12（评论只读同步与洞察）**：连接器保存 HTML 夹具 + 假连接器测试——4 平台评论页结构/字段提取、分页上限与循环 URL 停止、空态确认、未登录/风控/结构改版/无列表无空态保守失败不写空、独立评论批次 sync 流程与回执；工作台 `POST /api/connector/comments` 回环/令牌/撤销/校验/批次幂等、评论唯一键 upsert 不重复不丢旧数据、失败批次不修改评论、项目唯一匹配关联、洞察规则分类（问题/异议/需求/选题）、转灵感（`sourceType=comment_insight`）与重复转换拒绝、清空/删除；`/comments` E2E 使用假连接器与离线样本，不联网、不访问真实平台。
- **接缝 13（单篇内容复盘）**：临时 SQLite + 假模型测试——按项目聚合母稿/版本/检查/排期/回执/关联流量/评论洞察/灵感来源，未同步流量不按 0、无数据不生成建议；确定性建议顺序与内容稳定；AI 建议成功落库并在刷新后保留、模型失败/畸形/无数据/无流量编造数字降级且不落库、不破坏确定性结果；`get_project_review` 仅当前上下文项目；项目页 E2E 用 CSV 关联项目流量、离线假连接器/假模型，不联网。
- **接缝 7（评测脚本）：Golden Cases 运行器在假模型下确定性通过/失败并输出报告；失败用例退出码非零。
- **接缝 14（浏览器扩展发布）**：临时 SQLite + 假扩展 HTTP 客户端测试——自动连接换令牌（校验扩展标识头 / 拒绝网页 Origin / 回环限制）/撤销/过度令牌自动失效、设备心跳与离线判定；任务创建校验（缺内容/硬限制/不支持媒体与平台/公众号自动发布拒绝/同项目同平台活跃任务去重）；领取互斥与租约过期回收（提交阶段超时保守 `submission_unknown` 不自动重试）；进度事件、结果回报幂等、发布成功写入 `source=extension` 回执并更新作品状态、非成功不写回执；`runDueAutomation` 对到点 `autoPublish` 排期仅入队一次且不伪造本地发布结果；素材按任务鉴权下载且只允许任务所属项目；扩展纯逻辑（适配器配置校验、步骤解析、页面文本判定）用假 DOM/纯函数测试；工作台 E2E 用假扩展客户端走完自动连接→入队→领取→回报→回执/取消/手动确认；不联网、不访问真实平台。
- **接缝 8（本地创作浏览器连接器）**：用 4 平台创作后台/发布页保存的 HTML/JSON 夹具与假连接器 HTTP 服务测试——登录态检测、只读数据提取与落库去重、发布页逐字段预填、绝不触发提交/发布、回执唯一匹配与歧义不写、选择器缺失/页面改版报错停用；健康检查错误分类与保守失败（空列表/结构不匹配不写空数据、不覆盖旧数据）；预填前规格/合规硬错误阻止、未登录停止、未完成风险确认时拒绝预填/不打开平台页面、上传走文件输入且等上传完成再填依赖字段、重复预填不重复追加/上传、页面已有陌生内容停止；选择器由 `adapter.config.json` 驱动（改配置可切换夹具目标）、配置 schema 缺项/非法报错、页面结构标记不匹配报错；状态接口/预填响应/批次正确暴露 `adapterVersion`、`verifiedAt`、`adapter_version`；配对码一次性换令牌与取数/ingest 接口的过期、重复使用、撤销、未配对拒绝；CI 不联网、不启动真实平台浏览器。
- **工具**：Vitest 单元/集成；Playwright E2E；测试数据库使用临时 SQLite 文件；不引入额外测试框架。

## Out of Scope

- **任何收费形态**：支付、订阅、会员、兑换码、付费额度、套餐与计费页面；商业托管与商业合规（由部署者自行负责）。
- **多用户与账号体系**：注册、登录、会话、JWT、多租户、团队协作与权限（明确单用户本地部署，免登录）。
- **高风险自动化**：官方 API 自动发布、非官方 RPA/群控、桌面客户端托管、云端或无头浏览器托管、账号托管、保存平台密码或把 Cookie 导出到工作台；不做多账号切换/矩阵、自动互动（点赞/评论/关注/私信）、自动回复、规避验证码/风控、指纹伪装或代理。自动发布仅限票 39 自建 MV3 扩展在用户本机可见浏览器中执行：默认填好停在发布前，`publish` 需用户显式选择或排期显式开启；公众号不自动提交；平台页面不确定/风控/登录失效时停止并交还用户。
- 浏览器扩展上架应用商店/自动更新分发、Python 自动化脚本（social-auto-upload 等）sidecar、第三方扩展（MultiPost 等）运行时依赖或云服务；连接器与扩展只支持 4 平台，不做 B 站、知乎、快手、海外平台；公众号仅填表，不做管理员扫码自动确认。
- 通用爬虫/绕过登录、验证码或风控采集他人数据、抓取他人账号或公开页面的评论/私信、商单管理（票 23 仅允许连接器只读同步自己账号创作后台可见评论，不做自动回复、点赞、私信、评论删除或批量互动）；AI 选题雷达限定为票 22 的「用户配置赛道 + 可配置公开搜索 Provider + 用户主动提交公开链接的元数据解析 + 本地灵感池」，不内置平台原生热榜/互动数据抓取或竞品监控；流量自动获取仅限本地连接器只读同步自己 4 平台创作后台数据，CSV/演示数据仅兜底。
- 视频转码/裁剪/多比例成片、图片编辑/裁剪/压缩/水印、自动封面成图（只做封面文案建议 + 素材清单）。
- 多 Agent 编排的实际实现、跨进程分布式执行、多实例横向扩展、Postgres/Redis 等外部基础设施。
- 通用技能市场 / 任意代码执行插件；MCP 不做写入/发布的自动执行或永久自动放行（写入/发布只能生成待执行任务并由人工逐次确认后执行一次），不接入非 stdio 传输（HTTP/SSE 后续可选）。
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
- **数据库 ADR**：SQLite 决策见 `docs/adr/0002-sqlite-and-durable-agent-runtime.md`（取代 ADR 0001 的 PGlite/托管 PostgreSQL 方案）；非 Agent 优先与解耦决策见 `docs/adr/0004-non-agent-first-and-agent-decoupling.md`；Agent 运行时选型（`pi-agent-core` + 自建 Durable Runtime，暂不采用 `pi-durable`）见 `docs/adr/0005-agent-runtime-pi-agent-core-vs-pi-durable.md`。
- **产品形态（2026-12-26 确认）**：纯单用户本地部署，完全不做登录/注册/会话/多用户隔离；公网访问由部署者在外层自行加访问控制。
- **路线调整（2026-12-26 确认，二次调整）**：先做非 Agent 功能（票 04–09），与 Agent 代码解耦；未接入模型 Key/Worker 时手动路径独立可用。票号：第一次重排（旧 09→04、旧 10→05、旧 11→06、旧 12→07、旧 16→08、旧 04→09、旧 05→10、旧 06→11、旧 07→12、旧 08→13、新增 14、旧 13→15、旧 14→16、旧 15→17、旧 18 保持 18、旧 17→19、旧 19→20）；随后按体验优先决策新增 07「本地创作浏览器连接器」替代小红书扩展，原 07–20 顺延为 08–21（连接器只读同步为主，CSV/演示数据兜底；发布辅助 B 改为连接器发布页预填 + 回执识别，不做扩展）。
- **待实现时核定的小项**：
  1. 各平台文本层字数/标签限制与创作后台 URL 上线前核实，写入规则配置并标注来源与更新时间；
  2. pi-agent-core / pi-ai 具体版本与类型定义以实施时 `npm view`/文档为准；
  3. 连接器 4 平台创作后台/发布页的 DOM 选择器、可预填字段、登录态检测、页面结构标记与投稿入口配置化到 `adapter.config.json`；上线前用真实账号实测核对通过后填写 `verifiedAt`，选择器随页面改版维护（只影响对应平台），夹具先行；Playwright 版本锁定并复用系统 Edge/Chrome；改夹具/配置不刷新验证日期，未核对不得自动刷新；
  4. 默认每日/总预算数值在环境变量与 README 中给出，不写死；
  5. 简历/面试材料在功能完成后再用实际代码与指标生成，不使用未实现的功能作为卖点。
- **求职材料（票 21，2026-12-30 开发前确定）**：材料集中在 `docs/career/`（`architecture.md`、`claims-evidence.md`、`interview-qa.md`、`demo-script.md`、`resume.md`），只引用本项目真实实现与可复现验证，不改业务代码。所有测试/评测数字写清命令、环境与口径（`npm run eval` 的 token/耗时是离线确定性假提供方数据，不代表真实模型效果）；如实披露四平台 `verifiedAt: null`、真实模型冒烟未在本环境执行、真实外部服务仅用假实现/mock 验证、多 Agent/向量数据库/横向扩展未实现；参考项目仅借鉴设计模式，原创实现与借鉴点逐项列出；对外投递措辞与仓库是否公开由用户最终确认。
- **验证里程碑**：M0–M4 全部验收标准通过（typecheck、lint、build、Vitest、Playwright、eval 全绿；M0 的 E2E 不配置模型、不启动 Worker、不联网/不启动真实平台浏览器；本地 Docker Compose 起服务完成一次真实模型冒烟）；再用真实模型跑通「对话写作 → 适配 → 审批 → 检查 → 发布包 → 周报」演示路径；连接器真实平台只做本机手动冒烟，不进入 CI。
- **Electron spike（票 40，2027-01-02）**：验证 Electron 壳托管现有 Next 服务可行（自动启动/临时 SQLite 迁移/窗口加载/扩展自动连接/退出清理均通过，报告 `docs/spikes/electron.md`），但**不改变当前产品形态与 Out of Scope**：仍默认本地 Web + 一键启动/PWA 路线，Electron 未加入生产依赖、未做正式安装包；是否正式采用桌面壳待用户确认后再另立实现票。
- **一键启动器（票 41，2027-01-02）**：`start.bat` / `start.sh` / `start.command` + `stop.bat` / `stop.sh` 调用 `scripts/launcher/launch.mjs`，自动检查 Node 24+、安装依赖、补 `.env`、迁移、按需构建、复用或后台启动 `next start -H 127.0.0.1`（端口 3000/3100/3001/8080，仅回环）并打开浏览器；停止命令只处理启动器记录且健康检查匹配的进程。不改变单用户免登录、扩展自动连接与安全边界；Electron 仍未纳入生产依赖。
- **风险声明**：本工具不承诺「不封号/不限流」；连接器只读同步与发布页预填不自动提交只是降低风险，不等于平台许可，页面改版/登录失效/风控提示时会停用并回退手动方式；平台页面改版时需更新对应平台适配器（只影响该平台），不承诺适配永久有效；合规检查不是法律意见。
