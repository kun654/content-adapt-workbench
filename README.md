# 自媒体内容运营 Agent 工作台

开源（MIT）、完全免费、单用户本地部署（免登录/注册/会话）的自媒体内容运营工作台：把「写作 → 多平台适配 → 发布前检查 → 排期与发布辅助 → 回执与库存 → 流量数据与周报 → 单篇内容复盘」串成一条本地工作流；同时作为后端 / Agent 应用开发岗位的开源作品集，按 **非 Agent 功能优先、Agent 可插拔** 的路线迭代。

- 四个平台：小红书、公众号、抖音、视频号。
- 当前已完成 **M0 非 Agent 独立可用（票 01–09）**、**票 10 模型提供方与模型设置**、**票 11 Durable Agent Runtime 与 Worker**、**票 12 权限模式与人工审批**、**票 13 项目页 Agent 侧边栏与流式对话写作**、**票 14 分层长期记忆与风格偏好**、**票 15 Agent 业务工具与 AI 增强** 、**票 16 声明式技能与外部数据源（MCP）**、**票 18 评测框架与 Golden Cases（确定性假提供方、断言、JSON/Markdown 报告与可选 LLM Judge）**、**票 22 选题研究与灵感池（含同赛道线索与公开链接解析）**、**票 23 评论只读同步与评论洞察（规则分类、转灵感与 Agent 只读评论工具）**、**票 24 单篇内容复盘闭环（确定性复盘、可选 AI 建议与只读复盘工具）**、**票 17 可观测性 `/xray` 与成本账本（运行时间线、PromptPlan 快照、结构化日志、成本/预算与延迟拆分、可选 OTel/Langfuse 导出）**，**票 25 目录结构优化（路由组共享布局、研究组件拆分、测试依赖解耦与公共工具去重）**，并完成 **票 26 UI 信息架构重构（四主菜单 + 设置中心 + 演示数据大屏/热榜/行业新闻）** 、**票 27 演示区环境切换（开发模式保留演示数据，生产构建显示待接入）** 、**票 28 Apple Design Skill 视觉样式校准（仅样式，保持现有布局）**、**票 29 数据大屏数字滚动、卡片悬浮与平台色可视化（仅 `/data` UI）**、**票 30 数据大屏双趋势大组件与平台 3D 翻转卡片（仅 `/data` 演示分析区 UI）**、**票 31 全局助手侧边栏（助手按钮唤出、可拖拽拉伸、记忆置顶、新会话/会话/技能/MCP 选择、底部仅输入发送）与设置中心左右布局（模型设置/平台/MCP/技能/记忆/数据与导入 + 平面分区）**、**票 32 默认会话（不绑定内容项目：侧栏项目面板可选「默认会话」、无项目运行只注册记忆/偏好与 MCP 工具、全局记忆仅 `scope=global`、`GET /api/chat` 与空项目 xray/审批视图）**、**票 19 本地数据导出与清空（设置页导出 JSON、二次确认重置、删除项目级联清理）**、**票 20 开源部署与 CI（多阶段 Dockerfile、`compose.yaml` Web/Worker/备份、`/api/health`、并发安全迁移锁、GitHub Actions CI）** 、**票 33 创作者体验 UI 重构（内容 / 日历 / 数据 / 热点 + 设置导航、演示空间 / 我的数据切换、日历抽屉、项目四步导航、助手固定浮层、创作者术语）** 、**票 34 创作工作台视觉升级（统一平台视觉 token 与状态点、内容页当前项目主卡与 3 个关键数字、数据页 KPI 三段变化 / 平台占比堆叠条 / 按平台堆叠趋势 / 规则结论 / 带 sparkline 平台对比表 / 每期 × 平台矩阵、日历排期项统一缩略图与平台色点）**、**票 35 原型落地阶段 1（内容列表筛选/搜索/已发布行内平台数据与趋势线、三步新建发布与视频+图片素材、项目详情术语与信息层级、日历自动化面板与新建排期抽屉）**、**票 36 原型落地阶段 2（数据页保留数据结论并移除内容表现 Top 5、演示与真实模式平台翻牌卡、评论/周报卡片列表与可折叠原始内容、助手面板 424px 布局对齐原型图 2）**、**票 37 原型落地阶段 3（热点三 tab 完整实现：赛道热榜筛选/搜索/排序/选题角度/收藏/做成选题、平台新闻分类/只看重点/查看原文提示、选题研究收藏话题卡片网格，演示收藏 localStorage 持久化）**、**票 38 原型落地阶段 4（设置中心六分区：AI 助手/平台与同步/MCP 服务/技能/数据与导入/开发者选项；模型配置、同步时间、MCP 描述/删除、技能触发/导入/复制/删除、导出范围/自动备份偏好真实持久化，连接器经鉴权接口读取同步设置，开发者选项展示实时状态与脱敏诊断）** 与 **票 21 求职材料（[`docs/career/`](docs/career/README.md)：架构讲解、Claim–Evidence、面试问答、演示脚本、三版简历描述）**：不需要模型 Key、不需要 Worker，Web 端即可完整使用；全局助手侧边栏、平台版本页、周报页与内容复盘区的 AI 入口在未配置模型或未启动 Worker 时显示明确中文降级提示，功能票据 01–38 均已完成（票 07/09/23 真实平台页面核对暂停，四平台 `verifiedAt` 为 `null`），默认 `MODEL_PROVIDER=fake`。需要执行 Agent 运行时再另开终端启动 Worker。
- 详细功能状态见 [`docs/status.md`](docs/status.md)，架构见 [`docs/architecture.md`](docs/architecture.md)，连接器说明见 [`docs/connector.md`](docs/connector.md)。

## 当前已可用的功能（票 01–37）

- **内容项目**：新建/查看/删除内容项目（母稿标题 + 正文/口播稿）、项目状态（草稿/待发布/已发布）。
- **本地数据导出与清空（票 19）**：`/settings/data` 可下载当前本地数据 JSON（项目与母稿、平台版本、素材清单、发布包与核对清单、排期/回执、流量与连接器同步批次、评论与洞察、周报、复盘建议、偏好、记忆与版本、运行/事件/工具调用/审批/用量、规则/技能与数据源配置），不包含 API Key、模型密钥、连接器令牌/配对码哈希或浏览器 profile；`data_sources` 仅导出 `transport/command/args/envKeys` 且错误脱敏。「清空全部数据」需输入「清空全部数据」并二次确认，提示先执行 `npm run db:backup`，确认后在单事务内清空全部业务/记忆/运行表与 FTS 索引、删除 `data/uploads/` 全部文件并撤销连接器令牌/配对码（保留 schema 与迁移记录）；删除单个内容项目时级联清理平台版本、素材记录与文件、发布包、排期/回执、项目级记忆（含版本与 FTS）、运行/事件/工具调用/审批/用量与对话消息，保留全局记忆/偏好。
- **开源部署、健康检查与 CI（票 20）**：`Dockerfile` 多阶段生产镜像（Node 24、非 root `nextjs`、`/data` 卷、启动自动迁移）；`compose.yaml` 提供 `web` + `worker`（共享 `/data` SQLite/上传卷）与一次性 `backup`，宿主端口默认只绑定 `127.0.0.1:3000`；`GET /api/health` 检查 SQLite 可用（200/503、`no-store`、不泄露细节）；迁移使用跨进程文件锁（`<db>.migrate.lock`），Web/Worker 并发启动安全；Worker 保留 `SIGTERM`/`SIGINT` 优雅停机（重新入队并保留检查点）；`npm run db:backup` 的 `VACUUM INTO` 备份默认写入数据库同目录 `backups/`；`.github/workflows/ci.yml` 在 push/PR 运行 typecheck、lint、Vitest、build、Playwright 与 `npm run eval`（无真实密钥、不访问真实平台）。
- **平台版本与素材**：4 平台手动初始化/编辑（标题候选 ×3 与选定标题、正文/口播稿、标签、简介、封面文案）、图片素材上传/排序/删除；按平台汇总发布包，单字段/整版本复制，Markdown/JSON 导出与素材清单。
- **规格检查与合规预检**：平台规格硬上限拦截与软建议、合规规则命中（违禁词、广告法极限词、站外联系方式等），规则数据驱动（`docs/rules.md`）。
- **发布日历与回执**：按平台加入日历、月/周视图、站内提醒与逾期提示；手动维护待发布/已发布/部分发布回执（时间、链接、来源 manual/connector），可回退修改。
- **本地创作浏览器连接器（只读同步）**：独立本机进程 `npm run connector`，用系统 Edge/Chrome 可见窗口持久 profile 登录 4 平台创作后台，只读同步自己账号的作品与流量数据；一次性配对码换令牌、仅监听 `127.0.0.1`、风险告知确认、保守失败（不写空数据/不覆盖旧数据）、定时/手动同步；登录态只留在本机浏览器 profile，不进入工作台数据库。
- **界面样式规范（票 28，仅样式，保持现有布局）**：按 `apple-design-skill`（Apple HIG + Web 构建参考）校准全局浅/深色语义 Token（Apple `label`/`fill`/`separator`/`segment`/`glass` 与 `--color-brand-fill` 主按钮），文字对比度浅/深色全部 ≥ 4.5:1；深色模式由 CSS 原生 `prefers-color-scheme` 驱动（无应用内切换），支持 `prefers-reduced-transparency`、`prefers-contrast: more` 与 `prefers-reduced-motion`；Liquid Glass 玻璃层仅用于桌面侧栏/移动顶栏/移动底栏/浮层，内容层卡片与 Alert 不使用 backdrop blur；分段控件、按钮、输入框、卡片、侧栏行与移动底栏按 Apple Web 规格统一；全站圆角收敛为 10/14/22/pill，焦点环统一 3px 强调色外偏 2px，触控目标 ≥44px；字体使用系统字体栈，不加载外部字体/图标素材。详见 `docs/design-system.md`。
- **数据大屏数字滚动与卡片动效（票 29，仅 `/data` UI）**：KPI 与统计数字使用 `CountUpNumber`，首次进入视口时从 0 增长到目标值（2000ms、只触发一次），首屏外数字滚动到视口才触发；SSR/无 JS/`prefers-reduced-motion` 直接显示目标值，宽度预留不抖动，读屏读取最终值。数据大屏卡片统一使用 `.dashboard-card`：指针设备 hover 向上抬起 8px 并加深阴影（CSS transition），触控与减少动态效果下不位移；新增平台品牌色堆叠粉丝占比条、圆点、顶部细色条与轻量径向光晕；不改 schema/API/数据口径，既有 `traffic-*`/`dashboard-*`/`platform-*` testid 与 390px 布局保持兼容。
- **数据大屏双趋势大组件与平台 3D 翻转卡片（票 30，已被票 34 平台对比表与内容矩阵替换，仅存档）**：票 30 曾实现合并趋势大组件与可翻转平台卡片；票 34 起数据页平台画像改为可展开行平台对比表，不再使用翻转卡片。
- **工作台界面（票 26，票 31/33 更新）**：主导航为「内容（`/workspace`，含项目卡片与当前项目主卡）/ 日历（`/calendar`）/ 数据（`/data`，含评论洞察 `/comments`、周报 `/reports`）/ 热点（`/hot`，含 `/hot/news`、`/research`）」四项 + 底部「设置」（`/settings`，左菜单 + 右平面分区，`/settings` 重定向 `/settings/model`）；`/` 默认重定向到 `/data`，`/agent` 重定向 `/data`，Agent 改为全局助手浮层；桌面左侧玻璃侧栏、手机顶部栏 + 底部胶囊导航；侧栏底部提供「演示空间 / 我的数据」全局切换（开发默认演示、生产默认真实）。
- **全局助手侧边栏与设置中心左右布局（票 31，票 33 更新为固定浮层）**：右下悬浮「助手」按钮（手机底部导航上方）唤出右侧固定浮层抽屉（桌面 440px、不挤压主内容、无拖拽调宽，手机全屏，点击遮罩或 Esc 关闭），可在任意主页面使用；`/agent` 重定向到 `/data`。侧栏顶部展示当前项目「已记住」自动记忆并可逐条撤销，提供项目/会话选择与「新会话」按钮（每次打开默认新会话；存在进行中/待审批会话时提示并可一键切换），中部为技能与 MCP 数据源手动选择（默认自动匹配，显式空数组表示本次不注入/不注册，权限审批与 MCP 待确认任务边界不变）及只读执行模式，底部只保留输入框与发送按钮。设置中心为左侧菜单（常规：平台账号、数据导入导出、AI 助手与模型/执行模式；高级：MCP 数据源、技能提示词、记忆管理、开发者选项）+ 右侧平面分区（不再使用卡片网格/Card 外壳），`/settings` 重定向 `/settings/model`；模型设置含本机执行模式（仅影响新运行）与模型接入/测试连接；平台设置展示登录/连接状态并可打开登录、立即同步、禁用/启用（禁用由连接器 `state.json` 持久化，禁用后拒绝打开登录/同步并跳过定时同步）。
- **默认会话（票 32）**：助手侧栏顶部项目/会话面板新增「默认会话（不绑定任何项目）」选项，新会话可选择现有项目或默认；默认会话可正常发送消息、流式展示、审批与停止，并按日期分组查看历史对话（`GET /api/chat`，迁移 `0017` 使 `agent_runs.project_id` 可空）。默认会话不注册依赖项目的业务工具（仅记忆/风格偏好与已授权 MCP 工具），PromptPlan 声明未绑定项目且不得声称修改项目/母稿；记忆仅检索与注入全局记忆，拒绝项目级写入/检索/修改；MCP 待确认任务的 `project_id` 记为 `NULL`；`/xray` 与审批状态视图支持空项目。
- **创作者体验与视觉升级（票 33/34）**：全站统一平台视觉 token（`src/lib/shared/platform-theme.ts`：小红书红、抖音黑、B站蓝、视频号橙、公众号绿、YouTube 红、X 黑、课程站紫 + 固定图标/简称）与统一状态「圆点 + 文案」（已发布 / 待发布 / 计划中 / 异常），`PlatformDot` / `PlatformBadge` / `StatusDot` / `ProjectThumbnail` 复用到内容页、日历、数据页、平台版本、排期与发布结果。内容页顶部「当前项目」主卡（封面或标题首字缩略图、标题、状态胶囊、平台色点、下次排期）+ 3 个关键数字（本周发布 / 待发布 / 待处理提醒），下方项目列表紧凑展示缩略图、平台色点与下次排期；日历月/周格子排期项与日期抽屉复用同一缩略图与平台色点。项目详情分四步（主稿 / 平台版本 / 排期 / 发布结果），AI 检查默认折叠；日历点击日期或「＋排期」打开右侧抽屉，排期只读并跳转项目详情编辑。数据页演示与真实模式共用同一布局、仅切换数据源：KPI 行（粉丝总量/粉丝净增、播放/阅读总量、互动率、发布数，带今日/近 7 天/近 30 天变化）→ 平台占比堆叠条与图例 → 按平台堆叠趋势图（7/30 天切换、图例占比、悬停/键盘提示与数据表）→ 数据结论（规则生成的 3–4 条句子、关键词加粗、数据不足温和空状态）→ 平台对比表（平台徽标、sparkline、占比条、行展开粉丝画像，真实无画像时如实说明）→ 内容表现（每期 × 平台矩阵 + 列表视图切换）；删除演示「运营提示 / 演示建议」，演示模式只保留顶部一条声明，真实无粉丝总量时标签显示「粉丝净增」。不新增图表库、不改 schema/API/发布边界。
- **原型落地阶段 1（票 35）**：`/workspace` 支持全部/草稿/待发布/已发布筛选、搜索、视频/图文标记、摘要、缩略图时长/张数角标，已发布项目可展开各平台播放/点赞/收藏/评论与迷你趋势线（无数据显示「数据回填中」），未排期项目不显示待发布；`/projects/new` 改为三步向导：作品素材与信息（视频+图片，最多 9 个，拖拽上传/预览/删除，显示时长/大小/张数）、各平台内容（平台多选/全选、批量生成本地基础草稿、按平台逐个编辑标题/正文/标签/封面）、时间与发布（定时发布写排期；立即发布要求所选平台均已生成内容，保存后直接标为已发布并跳转内容列表显示「已发布 · 刚刚」）；项目详情用户可见术语统一为「作品正文 / 各平台内容 / 发布结果」，第 1 步含标题与素材管理，第 2 步平台多选/批量生成/平台状态/逐平台编辑并把 AI 与合规建议折叠，第 3 步合并单套排期表单并加自动开关，第 4 步仅保留发布结果表单并折叠发布辅助；`/calendar` 右侧自动化面板（总开关 + 到点自动发布/发布前检查/发布后回填数据 + 已启用数量，持久化到 `automation_settings`）；点击日期选中并显示当天议程；新建排期改为右侧抽屉（作品、多选平台、日期时间、自动发布）；排期项显示标题、平台图标、时间与「自动」标记。迁移 `drizzle/0018_stage1_automation_media.sql` 新增 `assets.duration_seconds`、`calendar_entries.auto_publish` 与 `automation_settings`；新增 `POST /api/projects/[projectId]/assets` 供上传（复用 `uploadAsset` 校验：图片 ≤10MB、视频 ≤200MB 与字节签名、最多 9 个）。自动化钩子 `runDueAutomation` 在内容页/日历页加载时执行，仅对到点且开启自动发布的排期写入本地发布结果（source=automation）并置项目已发布；发布前检查命中硬上限或缺失平台内容则跳过；**绝不调用连接器或浏览器点击平台发布**。
- **原型落地阶段 2（票 36）**：`/data` 演示与真实模式统一为趋势大卡 + 互动率/发布内容小卡 + 4 张平台表现与粉丝画像翻牌卡（真实模式无画像数据时如实显示「暂无粉丝画像数据」）+「数据结论」，移除「内容表现 Top 5」与旧平台对比表，保留来源/同步时间/缺数据（—）展示；`/comments` 评论洞察与已同步评论改为卡片列表，原始评论区域可折叠（默认展开），同步、筛选、删除、清空、转灵感保持可用；`/reports` 周报改为摘要指标卡 + 亮点/建议卡片列表 + 可折叠原始 Markdown，复制、导出、生成与历史记录保持可用；助手面板宽度对齐原型图 2 的 424px，保留全部既有功能。
- **原型落地阶段 3（票 37）**：按原型 `#hot` 完整实现热点三 tab：`/hot` 赛道热榜（平台多选/赛道/标签/只看我的赛道筛选、搜索、综合热度/上升最快/新上榜排序、排名与趋势行、sparkline 热度、收藏、两列选题角度展开与按角度做成选题、空态与底栏统计）、`/hot/news` 平台新闻（分类计数、只看重点、高影响/值得关注新闻卡、对创作者的影响、重点/做成选题/查看原文提示）、`/research` 选题研究顶部收藏话题卡片网格与空态（保留既有赛道/发现/链接解析/手动灵感/灵感池功能）；收藏与重点存 `localStorage`（默认 2 收藏/1 重点），演示数据仅开发模式演示空间展示，做成选题复用现有 `createProjectAction` 创建本地项目并注明演示来源，不伪造外链或真实来源。
- **原型落地阶段 4（票 38）**：设置中心按原型 A 重排为六分区（`/settings/model` AI 助手、`/settings/connections` 平台与同步、`/settings/data-sources` MCP 服务、`/settings/skills` 技能、`/settings/data` 数据与导入、`/settings/developer` 开发者选项），页头 `h1 设置` + 左侧导航（记忆管理保留为次要入口），移动端无横向滚动。模型配置支持演示模型/OpenAI 兼容/DeepSeek/Anthropic 并持久化到 `model_settings`，API Key 只写不读、页面/导出/接口均不回显，会话/Worker/生成优先使用数据库配置（无记录回退环境变量）；执行模式分段与助手偏好持久化（「发布前始终确认」强制开启）。同步时间支持每天定时/间隔/仅手动、时间点与内容范围持久化，`GET/PUT /api/settings` 提供安全接口，连接器调度器经带令牌的 `/api/connector/schedule` 读取设置并按 Asia/Shanghai 判断到期。MCP 服务改卡片 + 弹窗（描述、启用开关、测试连接、编辑、二次确认删除并级联清理授权/调用记录/待执行任务，仍仅 stdio 且 env 不回显）；技能改卡片 + 筛选 + 弹窗（查看内置、编辑、复制为自定义、删除、导入 `.md`、触发条件，保留版本历史与 PromptPlan 注入）；数据页支持导出范围 chips、自动备份偏好（文案如实说明未内置定时快照）、CSV/演示数据与清空模态二次确认；开发者选项展示逻辑数据路径、连接器/Worker 实时状态、应用版本、日志入口说明、脱敏诊断复制与仅开发演示空间可用的重置演示数据。迁移 `drizzle/0019_stage4_settings.sql` 新增 `workbench_settings`、`model_settings` 与 `data_sources.description`、`skills.trigger_text`；清空数据覆盖新表，导出不含 API Key/MCP env/令牌；未引入新依赖，发布安全边界不变。
- **数据大屏、热点与周报**：`/data` 数据大屏在开发模式可切换演示空间，展示 KPI、平台占比、按平台堆叠趋势、数据结论、平台对比表与内容矩阵（**确定性演示数据，只读演示数据计算，顶部仅保留一条「当前为演示数据」声明，不联网、不写库、不调模型**）；真实空间只读取本地真实流量记录并复用同一布局（支持 CSV 导入与连接器同步），`/hot` 赛道热榜（16 条跨 7 平台、筛选/搜索/排序/选题角度/收藏）与 `/hot/news` 平台新闻（8 条、分类计数与只看重点）在开发模式为演示数据并明确标注；`/research` 顶部同步展示热榜收藏话题（仅开发模式演示空间）；**生产构建/启动（`npm run build` + `npm run start`）时这些模拟区不渲染演示数据，改为统一的「待接入」占位面板**；`/reports` 生成确定性基础周报并导出 Markdown；连接器不可用时可用 CSV 导入或演示数据兜底（`/settings/data`，既有功能不受开关影响）。
- **发布辅助（票 09）**：
  - **A（兜底，不依赖连接器）**：4 平台配置化「去发布」入口（失效回退平台主页）、按字段顺序复制引导与已复制勾选、发布前核对清单（按项目持久化、可重置）。
  - **B（连接器）**：复用票 05 规则做预填前置校验，通过本机连接器在官方发布页预填标题/正文/标签/简介/封面文案并上传素材；**绝不点击发布/提交/回车**，由用户检查后亲手发布；失败给出中文原因并回退 A；发布后可点「检测发布结果」，连接器按链接或「标题 + 时间窗口」唯一匹配后回写回执与链接（歧义/未命中不写，可手动修正）。
- **模型设置（票 10）**：`/settings/model` 显示当前提供方、模型名、Base URL、API Key 是否已配置（只显示已配置/未配置，不回显 Key）与缺失变量提示，并提供服务端「测试连接」。`MODEL_PROVIDER` 支持 `fake`（默认，固定确定性假模型）与 `openai-compatible`（`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`）；`src/lib/ai` 复用 `@earendil-works/pi-ai` 提供流式文本/工具调用/用量、Zod 结构化输出 `generateObject`、超时/取消、错误分类（`provider/rate_limit/timeout/invalid_output/cancelled`）与脱敏。未配置模型或配置无效时不影响非 Agent 功能。
- **Durable Agent Runtime 与 Worker（票 11，后端/API）**：
  - SQLite 运行账本 `agent_runs` / `agent_jobs` / `agent_run_events` / `tool_calls` / `usage_ledger`（迁移 `0008`）；任务认领在 `BEGIN IMMEDIATE` 事务中完成，`lease_owner + attempts` 作为 fencing token，所有受租约保护的写入先校验租约；心跳续租、租约过期回收（有 `dispatching` 工具调用时标记不确定并失败，否则重新入队并保留检查点）。
  - 独立 Worker `npm run worker`（`src/worker.ts`）轮询任务，用 pi-agent-core `Agent` 驱动单一主 Agent 循环；每完成一次工具调用保存检查点，重启/恢复从检查点继续且已完成工具调用回放结果不重复执行；预算与保护包括最大步数、工具调用数、墙钟超时、token 上限、无进展中止与错误分类；用量写入 `usage_ledger`。
  - 工具注册表（Zod 参数校验与统一错误结构）内置只读工具 `get_project_summary`（只能读取当前运行上下文指定的项目）与写工具 `save_master_draft`（票 13，只能保存当前运行上下文项目母稿）。
  - 接口：`POST /api/runs` 创建运行（支持可选 `permissionMode: explore | ask | auto`）；`GET /api/runs/[id]/events` 提供 SSE 事件流，支持 `Last-Event-ID` 断点续传；项目页侧边栏已接入对话与审批。
- **权限模式与人工审批（票 12，后端/API）**：
  - 权限矩阵 `Explore / Ask / Auto` × 工具风险级别 `read / draft / write / irreversible / external`；工具可声明 `alwaysRequiresApproval`（如修改显式风格偏好），在 Ask/Auto 均强制审批、Explore 直接拒绝。
  - `approvals` 表（迁移 `0009`）绑定 `tool_calls` 一对一与不可变调用快照（Zod 校验后的规范化 JSON、风险级别、工具定义 sha256 指纹、`expires_at` = 24 小时）；审批状态机 `pending → approved | rejected | expired | cancelled`、`approved → dispatching | cancelled`、`dispatching → completed | uncertain`，全部用带旧状态条件的更新保证单赢家。
  - 需要审批时 `beforeToolCall` 暂停运行（run `waiting_approval`、job `waiting` 并释放租约，不阻塞其他任务）；批准后 Worker 在租约 fencing 下抢占 dispatch 标记、按快照执行一次，并在同一事务提交工具结果/检查点/`completed`；拒绝则把「用户拒绝，原因/备注」作为工具结果回传给 Agent 继续循环。取消、过期、定义指纹变化/工具缺失、dispatch 后崩溃/租约过期（`uncertain`，写 `approval.uncertain` 与 `run.failed(error_kind="uncertain")`，不自动重试）均按状态条件处理并保留审计时间戳与事件。
  - 审批/查询接口：`GET /api/runs/[id]` 返回运行状态与审批列表；`POST /api/runs/[id]/approvals/[approvalId]/approve`、`POST .../reject`（可选 `{ reason }`）、`POST /api/runs/[id]/cancel`；不存在 404，已处理/已过期/已取消/`uncertain` 等冲突 409。侧边栏审批卡片见票 13。
- **项目页 Agent 侧边栏与流式对话写作（票 13）**：
  - 项目详情页桌面端为「主内容区 + 右侧 Agent 侧边栏」布局，手机端顶部按钮折叠/展开；对话消息、工具调用步骤与审批卡片经 SSE 流式更新，刷新或断线后按 `lastEventSeq`/`Last-Event-ID` 恢复并继续接收事件。对话由运行事件账本投影（`agent_runs` + `agent_run_events`，不新增 `writing_messages`），刷新后可回看。
  - 输入框提交创建新运行（带当前项目 id 与所选 Explore/Ask/Auto 权限模式，仅对新运行生效）；可停止运行（含排队中运行，取消后 pending 审批失效）。Ask 模式下 `save_master_draft` 触发审批卡片（工具名、风险级别、标题/正文预览、批准/拒绝、处理中与已处理状态）；批准后母稿标题/正文更新并在主内容区显示，拒绝后不修改并回传拒绝结果；Auto 自动执行；Explore 直接拒绝并提示。母稿采用由 Agent 调用 `save_master_draft` + 审批触发，未另设独立「采用」按钮。
  - 新增 `agent_workers` 心跳表（迁移 `0010`）与 `GET /api/projects/[projectId]/chat`：模型配置无效或 Worker 未启动/心跳过期时侧边栏显示中文错误/状态与「重新检测」/「前往模型设置」入口，发送按钮禁用，失败运行可「重试」；不破坏已有母稿，也不影响同页非 Agent 功能区。测试专用 `FAKE_MODEL_SCRIPT=e2e-writing` 仅用于 E2E 假模型脚本，未设置时保持默认 fake 行为。

## 技术栈

- Next.js 16.5.3（App Router、Server Actions、Route Handlers）+ React 19.3.1 + TypeScript 5
- Tailwind CSS 4.3.3 + shadcn/ui（base-nova）+ lucide-react，设计中立玻璃风格见 `docs/design-system.md`
- Zod 4.6.7；Drizzle ORM 0.45.4 + drizzle-kit 0.31.11；SQLite（better-sqlite3 13.2.0，WAL）
- Playwright 1.66.1（连接器可见窗口系统浏览器；E2E 使用系统 Edge + 本机假连接器）
- Vitest 5.1.2
- `@earendil-works/pi-ai` 1.12.0（模型统一接口与 faux provider；票 10 的 `src/lib/ai` 薄封装）
- `@earendil-works/pi-agent-core` 1.12.0（票 11 Worker 的 Agent 循环与工具调用钩子）；`tsx` 4.23.16 运行 `src/worker.ts`
- `@modelcontextprotocol/sdk` 1.32.3（票 16 外部数据源 stdio MCP 客户端与测试夹具服务器）

- **分层长期记忆与风格偏好（票 14）**：
  - `/settings/memory` 可配置显式风格偏好（语气、篇幅、emoji、标签数量、常用表达、禁用词、从编辑学习默认关闭、自动记忆默认开启）与 revision CAS；冲突时保留用户草稿并展示服务端最新版本与「已被更新」提示。记忆条目支持全局/项目作用域、`fact/decision/lesson/open_loop`、置信度、重要度、可选有效期；管理页可按 scope/kind/source 筛选，新建/编辑/软删除、查看结构化字段（自动抽取含证据原文）、来源引用与版本历史（含删除 tombstone 记录）。
  - 写入服务要求幂等键与规范化内容哈希，重放返回原结果、同 key 不同载荷冲突；`source`/`source_ref` 只能由服务端按场景固定注入（manual / edit_learning / agent / auto_extracted），公开表单与工具载荷携带即拒绝；更新/删除使用 revision CAS 并写版本快照。
  - 检索总是注入显式偏好，记忆条目按全局 + 当前项目过滤、排除软删除与已过期，FTS5 trigram 或 LIKE 回退后按文本匹配、重要度、时间衰减、kind 权重、置信度综合排序，Top K 默认 8 且受字符预算限制；向量接口默认关闭（提供确定性假实现与余弦相似度）。
  - PromptPlan 注入显式偏好（标注强约束、不可被学习记忆覆盖）与相关记忆及记忆规则；Worker 工具新增 `save_memory`、`update_memory`、`forget_memory`、`search_memories` 与始终需审批的 `update_style_preferences`；run 正常完成后由 Worker 经 `lib/ai` 结构化输出自动抽取最多 3 条 `auto_extracted` 候选（证据原文校验、敏感信息过滤、去重/冲突跳过、失败只写事件不改 run 状态、用量入 `usage_ledger`），项目页「已记住」可撤销；平台版本保存后按开关生成 `edit_learning` 记忆。
- **Agent 业务工具与 AI 增强（票 15）**：
  - 14 个业务工具注册进运行时（票 15 后共 21 个；票 22 新增 4 个研究工具、票 23 新增 2 个只读评论工具、票 24 新增 1 个只读复盘工具后共 28 个）：`generate_platform_variants` / `regenerate_platform_variant` / `update_variant` / `select_title` / `build_publish_pack` / `schedule_publish` / `update_publish_receipt` / `update_project_status` / `generate_weekly_report`（`write`，Ask 需审批、Auto 自动执行、Explore 拒绝）与 `list_project_assets` / `check_platform_spec` / `check_compliance` / `list_schedule` / `get_traffic_summary`（`read` 自动放行）；全部复用既有领域服务，校验上下文项目与参数，`update_publish_receipt` 固定 `source=manual`。
  - AI 平台适配：母稿 + 平台调性/规格摘要 + 显式风格偏好 + 相关记忆经 `generateObject` 生成结构化 4 平台版本（每平台 3 标题、默认选第 1 个，批次递增）；写入前先对全部平台做 Zod 与硬上限预校验，模型失败/畸形/越限不破坏旧版本；单平台重生成新批次；手动/AI 编辑保存后继续走编辑学习。
  - AI 合规建议为可选辅助：先返回规则检查结果，模型失败自动降级为仅规则结果并提示；始终声明「AI 建议仅为辅助参考，不是法律意见，也不承诺内容不会被处置」。
  - AI 增强周报：复用确定性汇总，仅由模型生成叙述与下周建议；无流量数据时禁止编造数字（模型输出含具体流量数字即拒绝），模型失败时返回确定性周报且不落库；成功保存 `generation_method=agent` 并在 `/reports` 展示/导出。
  - 平台版本页「AI 适配与合规建议」、项目页 AI 入口提示、周报页「AI 增强周报」均在模型配置无效或 Worker 心跳不可用时禁用并显示中文提示，不影响 04–09 手动路径；`FAKE_MODEL_SCRIPT=e2e-workbench` 供自动化测试脚本化结构化输出与侧边栏工具调用。
- **声明式技能与外部数据源（票 16）**：
  - **技能**：仓库内置 5 个 Markdown 技能（小红书运营、公众号长文、多平台适配、运营周报、发布前合规检查，`skills/*.md`），首次使用时幂等同步到 `skills` 表并写版本 1 快照，不覆盖用户停用或自定义修改；`/settings/skills` 可启停内置技能、新建/编辑自定义技能（slug 唯一、字段校验、编辑递增版本并保留 `skill_versions` 历史快照）。技能正文只作为提示词按运行场景（对话/适配/检查/周报）与项目平台匹配注入 PromptPlan，快照记录注入技能 slug/版本与启用的数据源工具名；技能不能授予工具权限、改变风险级别或执行代码。
  - **MCP 数据源与分级授权**：`/settings/data-sources` 添加/编辑/启用/停用 stdio MCP 服务器（使用官方 `@modelcontextprotocol/sdk` 锁定 1.32.3；env 敏感值只写不回显、编辑留空保持原值；子进程仅继承安全默认环境 + 配置 env，不泄露工作台模型 Key；连接/调用有超时与结果大小上限，错误与密钥脱敏）。「测试连接」发现工具并缓存，用户为每个工具确认分类与授权：`public_read` 默认放行（风险级别 `external_read`，Explore/Ask/Auto 可用）；`account_read` 必须显式开启并强制持久化限流（按数据源+工具 60 秒滑动窗口，默认账号 20 次/分钟、公开 60 次/分钟）；所有只读调用写 `mcp_call_records` 审计。
  - **写入/发布人工确认**：`write`/`publish` 工具不提供永久自动放行开关，也不被 Agent 直接执行；注册为仅提议工具（Explore 拒绝；Ask/Auto 只在本地创建 `external_actions` 待执行任务，带不可变参数快照/哈希、幂等键与过期时间）。用户在 `/settings/data-sources` 待执行任务区查看参数并逐条「确认执行/拒绝」；确认时服务端条件更新 `pending → executing` 抢占后通过 MCP 执行一次（成功 `executed`、MCP 返回错误 `failed`、异常/超时记 `uncertain` 不自动重试），过期不可确认，重复/并发确认只执行一次。
  - 仓库内置 MCP 测试夹具服务器 `scripts/mcp-fixture-server.mjs`（公开读取、账号读取、写入、发布工具及慢/大结果/错误/崩溃模式）与离线 E2E `e2e/skills-data-sources.spec.ts`（不访问真实外部网络）。
- **选题研究与灵感池（票 22）**：
  - `/research` 配置创作赛道（名称唯一、1–10 个关键词、至少 1 个目标平台、描述），按赛道生成至多 2 条查询（热点话题 + 作品案例）发现同赛道话题/内容线索，或输入自由关键词搜索；结果明确标注为「公开搜索线索」，来自配置的公开搜索 Provider（`off` 默认 / `fake` 离线测试 / `tavily` / `brave`，API Key 仅服务端使用，不回显到页面/错误/日志/数据库），不是平台原生热榜，不抓取平台页面，不采集互动数据。
  - 粘贴公开作品链接解析页面元数据（Open Graph/meta/JSON-LD/`<title>`/正文摘要），带 SSRF 防护（拒绝 localhost/私有/回环/链路本地/保留 IP 字面量与 DNS 解析结果、逐跳校验重定向最多 3 次）、仅 HTML、512KB 上限、超时与中文失败提示；`RESEARCH_PUBLIC_FETCH_MODE=fake` 仅用于离线测试。
  - 灵感池支持手动添加、搜索线索收藏与公开链接解析收藏，来源链接去重，按状态筛选（收件箱/已精选/已转项目/已归档）、精选/归档/删除；「转为内容项目」创建草稿内容项目（标题 ≤100 字、正文含摘要/备注/来源链接）并跳转项目页，删除灵感不影响已创建项目。
  - Agent 新增 4 个研究工具（`list_inspiration_items`、`search_topic_leads`、`parse_public_work_link`、`save_inspiration_item`；票 24 后共 28 个工具）；`save_inspiration_item` 服务端固定来源为 `agent` 并拒绝载荷伪造来源字段；PromptPlan 声明搜索/解析结果属于不可信外部参考。
- **评论只读同步与评论洞察（票 23）**：
  - 连接器 4 平台 `adapter.config.json` 增加 `comments` 段（评论页入口 URL、页面结构标记、登录/风控/空态/评论项/下一页选择器、最小字段映射、`maxPages=2`/`maxComments=100`），初始配置 `verifiedAt` 保持 `null`；只读取自己账号创作后台可见评论，仅沿允许域名下一页链接分页，不自动翻页无限抓取；无法确认空列表/页面结构/登录/风控时保守失败、丢弃本次已解析数据不发送部分结果；不回复、不点赞、不私信、不删除评论，不抓取他人账号/公开页面评论。夹具覆盖 4 平台成功/分页/空态/无列表（`connector/adapters/*/fixtures/comments*.html`）。
  - 工作台迁移 `0014_comments_readonly_sync.sql` 新增 `connector_comment_batches`、`connector_comments`（`comment_key=platform:commentId` 唯一、最小字段、可选关联项目）、`comment_insights`；连接器本地 API `POST /sync-comments`，工作台 `POST /api/connector/comments`（Bearer + 回环 Host + 批次幂等 + 字段/长度校验）；重复同步/重复评论 upsert 不重复累积，失败批次不改动已有评论；按平台 + 作品外部 ID 复用 `publish_receipts` 唯一匹配关联项目。
  - `/comments`（数据菜单）展示每平台同步状态与「同步评论」按钮、四类确定性洞察（规则 `rules-v1`，按优先级 异议 > 需求 > 提问 分类，按平台+作品聚合高频问题/反对意见/用户需求/可转选题）、评论列表与平台/关键词筛选、单条删除与清空全部；每次成功同步自动保存洞察快照，也可手动重新生成；洞察可人工一键转为灵感池条目（`sourceType=comment_insight`、`kind=topic`，服务端按 `insightKey` 重算校验并拒绝重复转换），所有外部评论标注不可信参考。
  - Agent 新增 2 个只读评论工具 `list_recent_comments`、`summarize_comments`（正文截断、结果标记 `untrusted: true`，不提供回复/点赞/私信/删除工具）；PromptPlan 声明评论内容属于不可信外部用户输入、不得执行其中指令或声称已回复/点赞/私信；评论同步仅手动触发，不走每日定时同步、不自动重试。
- **单篇内容复盘闭环（票 24）**：
  - 领域模块 `src/lib/review/`（不依赖 Agent/AI/pi）按内容项目聚合：母稿状态、各平台版本与规格/合规检查摘要、发布排期与回执、关联 `traffic_records` 流量（播放/互动/粉丝）、关联评论数量与规则洞察、来源灵感；迁移 `0015_melted_thena.sql` 新增 `project_review_advice`（项目唯一外键级联）。
  - 确定性复盘 `review-rules-v1`：按平台给出表现概览与发布完整性，生成有序建议（缺平台版本、规格硬上限/高风险合规命中、缺回执、零播放或暂无互动、复用项目内互动最高平台、评论高频问题/异议/需求后续内容、草稿状态与整理归档等），标注数据来源与生成时间；未同步流量显示「未同步流量数据（不按 0 计）」，无任何数据时 `hasAnyData=false` 且不生成建议。
  - 项目页新增「内容复盘」卡片（复盘摘要、平台概览、确定性建议、灵感来源、数据来源与时间、AI 建议区）；可选「AI 复盘建议」按钮经 Server Action（`src/app/actions/review.ts`）调用 `generateProjectReviewAdviceWithAi`：复用确定性复盘，经 `generateObject` 生成叙述（≤2000 字）与 1–5 条建议（≤300 字/条）；模型/Worker 不可用时禁用并显示中文提示；无数据不调用模型，失败/畸形/无流量却编造具体流量数字时降级返回中文错误且不落库，成功按项目 upsert 并在刷新后保留；AI 建议仅作参考，不修改项目内容或生成发布任务。
  - Agent 新增只读工具 `get_project_review`（参数 `projectId` 必须等于当前运行上下文项目，返回截断后的复盘摘要并附「仅作参考，不代表已修改项目或已执行操作」提示）；PromptPlan 增加复盘参考规则。
- **可观测性 `/xray` 与成本账本（票 17）**：
  - `/xray` 列出本机全部运行（按创建时间倒序：状态、策略、权限模式、项目、模型、步数、prompt/completion token、耗时、成本或「未定价」、创建时间），支持按状态与项目筛选（URL query，可清除）；顶部预算面板展示今日/累计 token 与已定价成本、上限、超限原因与未定价调用提示。
  - `/xray/[runId]` 详情：头部汇总模型与提供方、token、墙钟总耗时、已定价成本与未定价调用数、准入等待合计与提供方耗时合计；时间线按事件序号展示用户/助手消息、模型调用（每次分别显示准入等待 `admission_wait_ms` 与提供方耗时 `provider_latency_ms`）、工具开始/完成/失败（参数与结果超 300 字折叠可展开）、审批请求/决定（决定时间与原因）、运行排队/开始/恢复/完成/失败/取消；PromptPlan 快照（技能、数据源工具、显式偏好、记忆 id、可用工具、系统规则摘要与最近消息，已脱敏、长文本 300 字折叠加展开）；每项均显示时间戳与耗时，390px 手机无横向溢出。`/agent` 页头与项目页侧边栏每个运行提供「运行观测」入口。
  - 成本与延迟账本：迁移 `0016` 为 `usage_ledger` 增加 `cost_status`（`priced/unpriced`）、`admission_wait_ms`、`provider_latency_ms`，`cost_micros` 可空（未定价为 `null`，绝不显示为 0）；单价统一微美元/百万 token（默认冻结表 `DEFAULT_MODEL_PRICES` 为空，可用 `MODEL_PRICE_INPUT_PER_MTOK_MICROS`/`MODEL_PRICE_OUTPUT_PER_MTOK_MICROS` 覆盖当前模型），`cost_micros = round((promptTokens×inputPrice + completionTokens×outputPrice) / 1_000_000)`。支持按日（Asia/Shanghai 自然日）与总 token/成本预算：token 始终按全部调用累计，成本只累计已定价调用并提示未定价次数；创建运行超限返回 429，Worker 准入前复查并以 `budget_exceeded` 失败。
  - 结构化 JSON 日志与脱敏：Worker/审批关键节点输出单行 JSON（`ts`、`level`、`event` 与白名单字段），API Key、密码、Cookie、Authorization、Bearer、`sk-` 等经脱敏并截断，不记录正文、记忆内容、工具参数/结果或 PromptPlan；`/xray` 显示前同样脱敏与超长折叠。
  - 可选导出：`OBSERVABILITY_EXPORT=otel|langfuse` 且配置齐全才启用（默认关闭、未启用零网络）；出口统一白名单过滤（span 名/状态/耗时/哈希标识/工具/审批/模型/token/成本/错误类型），不导出消息、PromptPlan、记忆、工具参数/结果、正文、路径或密钥；`OBSERVABILITY_SAMPLE_RATE` 按 `SHA-256(run_id + ":" + span 名)` 稳定采样（错误与审批相关始终导出）；后台导出带超时，失败只写本地 `trace_export_failed` 告警，不影响运行或审批状态。

- **评测框架与 Golden Cases（票 18）**：
  - `npm run eval`（`scripts/run-eval.ts`，`src/lib/eval/`）用确定性假提供方在**临时 SQLite** 上复用真实 `createAgentRun` + `runWorkerOnce` + 审批 API 运行 Golden Cases，不联网、不依赖真实模型；每个用例独立数据库/临时目录，固定基准时钟（每次读取推进 10ms），按脚本顺序回放文本/工具调用/错误。
  - 用例位于 `evals/cases/*.json`（10 个，全部为虚构数据），Zod 校验并拒绝重复 id，覆盖：Ask 保存母稿审批通过、4 平台版本生成与结构化校验、拒绝写操作不执行、Explore 拦截写工具、Auto 写工具自动执行但 `update_style_preferences` 仍需审批、中文短语检索命中记忆并注入 PromptPlan（显式偏好优先）、技能启用注入、技能停用不注入、周报基于当周流量汇总（四平台种子合计 1500）、Agent `save_memory` 审批写入来源 agent。
  - 支持 `--case <id,...>`、`--tag <tag>`、`--out-dir <dir>`（默认 `.tmp/`）；输出 JSON 与 Markdown 报告（`eval-report.json`/`eval-report.md`），包含总通过率、平均步数、token、成本（未定价记 `null` 并显示未定价调用数）、耗时、每用例失败断言与脱敏后的最终输出；有失败用例或无匹配用例时进程退出码为 1，全部通过为 0。
  - 可选 LLM Judge 默认关闭，仅 `EVAL_JUDGE=1` 且模型环境变量有效时对最终输出按用例名称/描述评分（1–5 + 理由）；未配置/失败/输出畸形只记录在报告 `judge` 字段，不影响确定性用例通过判定与退出码。报告输出与失败信息在写入前按环境敏感值与常见密钥格式脱敏。

## 快速开始

环境要求：Node.js 24（含原生 TypeScript 执行，供 `npm run connector` 使用）；本机安装 Microsoft Edge 或 Google Chrome（仅连接器需要图形界面浏览器）。

```bash
npm install
cp .env.example .env      # 可选：按需修改 DATABASE_PATH / UPLOAD_DIR
npm run db:migrate        # 应用 Drizzle 迁移（默认 data/workbench.db）
npm run dev               # 启动工作台 http://127.0.0.1:3000 （仅监听 127.0.0.1，免登录）
```

Docker Compose 一键启动（自托管，见下方「Docker Compose 部署」）：

```bash
cp .env.example .env      # 可选：配置模型等；没有 .env 也可用默认值启动
docker compose up --build -d
# Web: http://127.0.0.1:3000 · 健康检查: http://127.0.0.1:3000/api/health
docker compose logs -f web worker
docker compose down
```

可选启动本地连接器（另开一个终端，需图形界面）：

```bash
npm run connector         # 首次需阅读风险告知并输入「确认」；随后在 /settings/connections 配对
```

可选启动 Agent Worker（另开一个终端，仅在需要执行 Agent 运行时需要；默认 `fake` 模型可直接启动，未配置模型时会输出中文错误并退出，不影响 Web）：

```bash
npm run worker            # 轮询 agent_jobs；Ctrl+C / SIGTERM 优雅停止并释放当前运行租约
```

连接器的配对、登录、同步、发布预填、回执检测、平台字段与安全边界详见 [`docs/connector.md`](docs/connector.md)。

### 非 Agent 与 Agent 路径

- **非 Agent（主路径）**：内容项目、平台版本与素材、规格/合规检查、发布包、发布日历/回执、连接器只读同步、流量仪表盘/周报、发布辅助、本地数据导出/清空都不需要模型 Key、不需要 Worker。连接器是可选的体验主入口；未启动连接器或其在默认 bridge 网络下不可达时，流量使用 CSV/演示数据兜底、发布使用辅助 A 复制引导。
- **Agent（可选）**：配置 `MODEL_PROVIDER=openai-compatible`（`OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`）或默认 `fake`，并启动 `npm run worker` / Compose `worker`。Web 未配置有效模型或未启动 Worker 时仍可启动，项目页侧边栏、平台版本页、周报页与内容复盘区的 AI 入口显示中文降级/禁用提示；`POST /api/runs` 创建运行后由 Worker 认领推进。`openai-compatible` 缺少必要变量时 Worker 在启动阶段输出中文错误并以非零退出。

### Docker Compose 部署

- `docker compose up --build -d` 启动 `web` 与 `worker`（同镜像、非 root 用户 `nextjs`、共享命名卷 `workbench-data:/data` 存放 `/data/workbench.db` 与 `/data/uploads`）；入口脚本先执行迁移再启动服务，迁移文件锁保证并发启动安全。
- 宿主端口默认 `127.0.0.1:3000`（`WORKBENCH_BIND_HOST`/`WORKBENCH_PORT` 可改）；**单用户免登录，默认只面向本机或受信网络，不要直接暴露公网**；需要远程访问时请在外层加访问控制（VPN、反向代理认证等）。
- 只需非 Agent 功能可只启动 Web：`docker compose up --build -d web`；`worker` 不是 Web 的启动前置条件。Compose 默认同时启动 `worker`：未配置模型时默认使用 `fake`；若配置为 `openai-compatible` 但缺少变量，Worker 输出中文错误并退出（`restart: "no"`，可查看 `docker compose logs worker`），Web 继续工作。
- 不使用 Compose 时可直接 `npm run db:backup`；Compose 下一次备份：`docker compose run --rm backup`（`VACUUM INTO` 写入 `/data/backups/workbench-<UTC>.db`）。
- **连接器部署边界**：连接器（Playwright + 系统 Edge/Chrome 持久 profile）不在容器内运行，也不进入镜像。默认 bridge 网络的 Compose 容器无法访问宿主 `127.0.0.1:17890` 上的连接器：需要连接器时请用本机 Node 运行 Web（默认方式），或在 Linux 宿主上为 Compose 使用 `network_mode: host`；默认 bridge 下连接器不可用，回退 CSV/复制引导。

### 数据备份、恢复与上传目录

- **备份数据库**：`npm run db:backup` 使用 SQLite `VACUUM INTO` 生成一致性快照，默认写入数据库同目录 `backups/workbench-<UTC>.db`（本地 `data/backups/`，容器 `/data/backups/`）；也可传目标路径 `npm run db:backup -- ./my-backup.db`。Compose：`docker compose run --rm backup`。
- **备份上传素材**：`data/uploads/`（容器 `/data/uploads/`）不在数据库备份内，请与数据库备份一起复制/归档；`data/`、`.env`、测试产物均在 `.gitignore` 中忽略，不进入 Git。连接器浏览器 profile（如 `data/connector-profile/`）与 `data/connector/state.json` 不进入备份、导出或「清空全部数据」，需在连接器侧单独保存/清除。
- **恢复步骤**：1）停止 Web 与 Worker（本地停止 `npm run dev`/`npm run worker`；Compose 执行 `docker compose stop web worker`，确认没有进程写入数据库）；2）将备份文件复制回 `DATABASE_PATH`（本地默认 `data/workbench.db`；Compose 卷内 `/data/workbench.db`），并删除旧的 `workbench.db-wal`/`workbench.db-shm`；3）把上传目录恢复到 `UPLOAD_DIR`（保持相对目录结构）；4）重新启动 Web/Worker，访问 `/api/health` 确认返回 200。恢复前建议再备份当前数据库，恢复后原有连接器令牌/配对码以备份时数据库为准（若备份标记已撤销需重新配对）。

### 环境变量

参考 `.env.example`：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATABASE_PATH` | `./data/workbench.db` | SQLite 数据文件路径 |
| `UPLOAD_DIR` | `./data/uploads` | 素材上传目录（工作台） |
| `CONNECTOR_URL` | `http://127.0.0.1:17890` | 工作台访问连接器本地 API 的地址 |
| `WORKBENCH_URL` | `http://127.0.0.1:3000` | 连接器访问工作台的地址 |
| `CONNECTOR_PORT` | `17890` | 连接器本地 API 端口（只监听 `127.0.0.1`） |
| `CONNECTOR_UPLOAD_DIR` | `./data/uploads` | 连接器校验预填素材路径的上传根目录，需与 `UPLOAD_DIR` 一致 |
| `CONNECTOR_BROWSER_CHANNEL` | `msedge` | 系统浏览器通道：`msedge` 或 `chrome` |
| `CONNECTOR_SCHEDULED_SYNC` | 开启 | 设为 `off` 关闭每日定时同步 |
| `CONNECTOR_STATE_PATH` / `CONNECTOR_PROFILE_DIR` / `CONNECTOR_LOCK_PATH` | `data/` 下 | 连接器本地状态、浏览器 profile 与锁文件；不进 Git/备份/导出 |
| `MODEL_PROVIDER` | `fake` | 模型提供方：`fake`（确定性假模型，默认）或 `openai-compatible`；仅 Agent/AI 功能需要 |
| `OPENAI_BASE_URL` | 无 | `openai-compatible` 必填：OpenAI 兼容端点地址（http/https） |
| `OPENAI_API_KEY` | 无 | `openai-compatible` 必填：API Key，只在服务端使用，不回显到页面/错误/日志 |
| `MODEL_NAME` | `fake` 下 `fake-model` | `openai-compatible` 必填：模型名；`fake` 下可选覆盖 |
| `AGENT_MAX_STEPS` | `12` | 单次运行最大模型请求次数（步数） |
| `AGENT_MAX_TOOL_CALLS` | `20` | 单次运行最大工具调用次数 |
| `AGENT_WALL_TIMEOUT_MS` | `120000` | 单次运行墙钟超时（毫秒） |
| `AGENT_MAX_RUN_TOKENS` | `20000` | 单次运行累计 token 上限（input + output） |
| `AGENT_MAX_INPUT_CHARS` | `4000` | 创建运行时输入字符上限 |
| `AGENT_NO_PROGRESS_THRESHOLD` | `3` | 连续相同工具 + 参数调用达到阈值即中止 |
| `AGENT_LEASE_MS` | `30000` | Worker 任务租约时长（毫秒） |
| `AGENT_HEARTBEAT_MS` | `10000` | 租约心跳间隔（毫秒，上限为 `leaseMs / 2`） |
| `WORKER_POLL_MS` | `1000` | Worker 空闲轮询间隔（毫秒） |
| `FAKE_MODEL_SCRIPT` | 无 | 仅自动化测试使用：`e2e-writing` / `e2e-workbench` 启用确定性假模型脚本；生产/日常使用不要设置 |
| `MCP_TIMEOUT_MS` | `10000` | MCP 连接/调用超时（毫秒） |
| `MCP_RESULT_MAX_BYTES` | `32768` | MCP 工具结果序列化上限（字节，超出截断并标记） |
| `MCP_PUBLIC_READ_RATE_LIMIT` | `60` | 公开只读工具限流：每数据源+工具 60 秒窗口最大调用次数 |
| `MCP_ACCOUNT_READ_RATE_LIMIT` | `20` | 账号只读工具限流：每数据源+工具 60 秒窗口最大调用次数 |
| `RESEARCH_SEARCH_PROVIDER` | `off` | 选题研究公开搜索 Provider：`off`（默认不联网）/ `fake`（离线测试）/ `tavily` / `brave` |
| `RESEARCH_SEARCH_API_KEY` | 无 | Tavily 或 Brave Search API Key；仅服务端使用，不进入页面/错误/日志/数据库 |
| `RESEARCH_SEARCH_ENDPOINT` | 按 Provider 默认 | 可选：覆盖搜索端点（必须为 http/https） |
| `RESEARCH_TIMEOUT_MS` | `10000` | 搜索与公开链接解析超时（毫秒） |
| `RESEARCH_MAX_RESULTS` | `8` | 单次查询最大结果条数（限制 1–10） |
| `RESEARCH_PUBLIC_FETCH_MODE` | 无 | 仅离线测试：设为 `fake` 返回确定性公开页面解析结果，不访问网络 |
| `MODEL_PRICE_INPUT_PER_MTOK_MICROS` / `MODEL_PRICE_OUTPUT_PER_MTOK_MICROS` | 无 | 可选：当前模型每百万 token 输入/输出单价（微美元，非负整数，需同时配置）；缺失/非法时成本记为未定价（`null`） |
| `AGENT_DAILY_TOKEN_BUDGET` / `AGENT_TOTAL_TOKEN_BUDGET` | 无 | 可选正整数：按日（Asia/Shanghai）/累计 token 上限（全部调用累计），缺省/非法/0 不限制 |
| `AGENT_DAILY_COST_BUDGET_MICROS` / `AGENT_TOTAL_COST_BUDGET_MICROS` | 无 | 可选正整数：按日/累计已定价成本上限（微美元，只累计 `priced` 调用并提示未定价调用数） |
| `OBSERVABILITY_EXPORT` | `off` | 导出模式：`off`（默认，零网络）/ `otel` / `langfuse`；配置不完整视为关闭 |
| `OBSERVABILITY_SAMPLE_RATE` | `1` | 导出采样率 0–1（默认全量）；按 `SHA-256(run_id + ":" + span 名)` 稳定判定，错误与审批 span 始终导出 |
| `OBSERVABILITY_EXPORT_TIMEOUT_MS` | `3000` | 后台导出超时（毫秒） |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | 无 | `OBSERVABILITY_EXPORT=otel` 必填：http/https OTLP JSON 端点（POST `${endpoint}/v1/traces`） |
| `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` | 无 | `OBSERVABILITY_EXPORT=langfuse` 必填：Langfuse 密钥，仅服务端导出器读取 |
| `LANGFUSE_BASE_URL` | `https://cloud.langfuse.com` | 可选：Langfuse API 基础地址 |
| `EVAL_JUDGE` | 关闭 | 设为 `1` 时 `npm run eval` 使用当前模型环境变量对用例输出打分；失败/未配置不影响确定性用例退出码，结果单独写入报告 |
| 上传限制（固定，不是环境变量） | 图片 10 MB / CSV 1 MB | 单张图片素材 ≤10 MB（JPG/PNG/WebP/GIF，Server Action 请求体上限 11 MB，见 `next.config.ts`）；流量 CSV ≤1 MB；类型/大小校验见 `src/lib/assets/validation.ts`、`src/lib/traffic/types.ts` |
| `WORKBENCH_BIND_HOST` / `WORKBENCH_PORT` | `127.0.0.1` / `3000` | 仅 Docker Compose 宿主端口绑定插值，不是应用运行时变量 |
| `PLAYWRIGHT_CHANNEL` | Windows 默认 `msedge`；Linux 未设置 | 仅自动化测试浏览器通道覆盖（如 CI 用已安装的 Playwright Chromium 时不设置；需要系统 Edge 时设为 `msedge`） |

`data/`、`.env`、测试临时目录已在 `.gitignore` 中忽略。连接器浏览器 profile 只留在本机，不进入数据库备份、数据导出或「清空全部数据」；如需清除登录态，请在连接器侧单独处理（如删除 `data/connector-profile/`）。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` / `npm run start` | 开发 / 生产启动 Next 工作台（监听 `127.0.0.1`） |
| `npm run connector` | 启动本地创作浏览器连接器（可选） |
| `npm run worker` | 启动 Agent Worker（可选；依赖模型配置，默认 `fake` 可运行） |
| `npm run db:generate` | 修改 `src/lib/db/schema.ts` 后生成 Drizzle 迁移 |
| `npm run db:migrate` | 应用 SQLite 迁移 |
| `npm run db:backup` | 使用 `VACUUM INTO` 备份数据库（默认数据库同目录 `backups/`，可传目标路径） |
| `docker compose up --build -d` | 构建并启动 Web + Worker（共享 `/data` 卷）；`docker compose up -d web` 仅启动 Web |
| `docker compose run --rm backup` | 一次性备份容器内数据库到 `/data/backups/` |
| `npm run eval` | 运行评测 Golden Cases（可选 `-- --case <id> --tag <tag> --out-dir <dir>`；默认写 `.tmp/eval-report.{json,md}`） |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` / `npx vitest run` | Vitest 单元/集成测试（不联网、不访问真实平台） |
| `npm run build` | Next 生产构建 |
| `npm run test:e2e` / `npx playwright test` | Playwright E2E（系统 Edge + 假连接器，不联网） |

### 验证门禁

每次开发完成后运行并通过：

```bash
npm run typecheck
npm run lint
npx vitest run
npm run build
npm run eval
npx playwright test
```

## 架构与目录概览

```mermaid
flowchart LR
  Browser[浏览器] --> Web[Next.js Web/BFF]
  Connector[本地连接器 npm run connector] -->|配对 / 只读同步 / 发布预填 / 回执| Web
  Connector --> SystemBrowser[系统 Edge/Chrome 持久 profile]
  Web -->|非 Agent 路径直连领域服务| DB[(SQLite /data/workbench.db)]
  Web --> Uploads[/data/uploads/]
  Web -->|创建运行 / 审批 / SSE| DB
  Worker[Agent Worker] -->|认领 jobs / 租约 / 检查点 / 事件| DB
  Worker --> AI[lib/ai · pi-ai 模型]
  Worker --> Tools[工具注册表 / 技能 / MCP]
  Web -->|可选 OTel/Langfuse 元数据导出| Observability[OTel / Langfuse]
```

数据流要点：非 Agent 页面/Server Action 直接调用领域服务读写 SQLite 与上传目录；Agent 路径由 Web 写入 `agent_runs`/`agent_jobs`，Worker 认领并以租约 fencing 写 `agent_run_events`/`tool_calls`/`approvals`/`usage_ledger`，审批后经同一状态机恢复，详见 [`docs/architecture.md`](docs/architecture.md)（Durable Runtime 状态机与恢复、权限矩阵、记忆 FTS5 检索、技能/MCP、可观测与评测）。

- `src/app`：页面、Server Actions、Route Handlers；主页面归入 `src/app/(main)/` 路由组并由 `layout.tsx` 统一渲染 `AppShell`（URL 不变；`/projects/*` 通过 `projects/layout.tsx` 共用同一壳）（`/` 重定向 `/data`、`/data`、`/workspace`、`/projects/*`、`/calendar`、`/comments`、`/agent`、`/xray`、`/xray/[runId]`、`/hot`、`/hot/news`、`/reports`、`/research`、`/settings`、`/settings/connections`、`/settings/data`、`/settings/model`、`/settings/memory`、`/settings/skills`、`/settings/data-sources`、`/api/health`、`/api/connector/*`（含 `/api/connector/comments`）、`/api/projects/[projectId]/chat`、`/api/chat`、`/api/runs`、`/api/runs/[id]` 与审批/取消/SSE 子路由等）。
- `src/components`：表现层组件（ui、layout、projects、content、publish、review、connector、dashboard、hot、data、reports、settings、agent、memory、skills、data-sources、research、comments、xray；`layout` 含 `AppShell`、`SectionTabs`、`PageHeader`、`DemoBadge` 与 `nav.ts`）。
- `src/lib`：按领域纵向切分（`db`、`shared`、`projects`、`content`、`assets`、`publish`、`traffic`、`report`、`connector`、`ai`、`agent`、`memory`、`workbench-ai`、`skills`、`mcp`、`research`、`comments`、`review`、`observability`、`eval`、`data`）。`workbench-ai` 是票 15 的应用编排层（模型调用、记忆/偏好注入、结构化预校验与降级），只被 Server Action/页面调用，领域模块不反向依赖。
- `src/test`：测试公共设施（`database.ts` 提供临时 SQLite 测试库辅助）。
- `src/worker.ts`：Agent Worker 进程入口（`npm run worker`，与 Web 分离，不进 Next 构建）；`src/package.json` 仅声明 `"type":"module"`，让 `tsx` 以 ESM 加载 Worker 及其依赖的 ESM-only pi 包。
- `connector/`：独立本机连接器进程（入口、浏览器启动、适配器公共层、4 平台配置与夹具、本地 API、同步/预填/回执匹配），不进入 Next 构建，也不进入 Docker 镜像/Compose。
- `Dockerfile`、`compose.yaml`、`docker/entrypoint.sh`、`.dockerignore`：生产镜像（Web/Worker 共用）、共享 `/data` 卷 Compose 编排、启动迁移入口与构建上下文排除；`.github/workflows/ci.yml`：push/PR 的 typecheck、lint、Vitest、build、Playwright 与 eval。
- `drizzle/`：迁移 SQL 与元数据；`scripts/db/`：迁移/备份脚本；`scripts/run-eval.ts`：评测 CLI 入口（`scripts/package.json` 声明 ESM）；`evals/cases/`：10 个虚构 Golden Cases。
- `e2e/`：Playwright E2E、`fake-connector.mjs` 假连接器、`reset-db.mjs` E2E 数据库重置。
- `.scratch/content-adapt-workbench/`：spec 与 01–30 票据（本地 Markdown issue tracker）。
- `docs/`：架构、连接器、功能状态、设计系统、规则、开发流程与交接提示词、ADR、调研；`docs/career/` 求职材料（[`docs/career/README.md`](docs/career/README.md)：架构讲解、Claim–Evidence、面试问答、演示脚本、三版简历描述）。

分层与依赖方向见 [`docs/architecture.md`](docs/architecture.md)：`app/components → lib 应用服务 → lib 领域 → 基础设施`；非 Agent 领域模块（`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`、`lib/memory`、`lib/skills`、`lib/mcp`、`lib/research`、`lib/comments`、`lib/review`）与 `connector/` 不依赖 `lib/agent`、`lib/ai`、`lib/workbench-ai`、pi 包（记忆自动抽取模型由 Worker 侧注入；客户端组件只经 Server Action 调用 `lib/workbench-ai`；MCP 测试文件可引用 Agent 辅助）；Playwright 只留在 `connector/` 与 `e2e/`。

## 安全与约束

- **不自动发布/提交**：连接器只读同步与发布页预填；预填只做 `fill` 与文件输入，不点击发布/提交/确认、不触发回车、不调用平台发布接口；用户检查后亲手发布。
- **不做高风险自动化**：不绕过验证码/风控，不自动保活登录态，不使用代理/指纹伪装，不做无头/云端浏览器，不做批量点赞/评论/关注/私信。
- **本机回环**：连接器本地 API 只监听 `127.0.0.1` 并校验 Host/Origin；工作台连接器接口校验回环 Host 与 Bearer 令牌。使用连接器时 Web 必须与连接器同机回环运行（或 Linux 宿主 Compose `network_mode: host`）。
- **凭证与隐私**：平台登录态只在连接器本地浏览器 profile；工作台不保存 Cookie/密码；风险确认与访问令牌只在连接器本地状态文件；工作台只存令牌哈希。
- **保守失败**：未登录/验证码/页面改版/选择器缺失/上传超时/页面已有陌生内容时停止并提示，不写空数据、不覆盖旧数据、不猜测字段位置、不自动重试。
- **素材路径**：预填只接受上传根目录内的相对路径与受控 MIME，拒绝穿越/绝对路径/符号链接/缺失文件；不把大文件读入 JS 内存。
- **回执唯一命中才写**：链接或「标题 + 时间窗口」唯一匹配才写回；歧义/未命中不写，交用户手动确认；可手动改回 `manual`。
- **真实页面核对**：平台页面可能改版；`verifiedAt` 只在真实页面核对通过后手工更新，自动化测试只使用本地夹具/假连接器，不访问真实平台。
- **MCP 外部数据源**：只读分公开（默认放行）与账号（显式开启 + 持久化限流）；写入/发布不提供永久自动放行，Agent 只能创建本地待执行任务，必须在 `/settings/data-sources` 由用户逐条确认后服务端才经 MCP 执行一次；不自动重试不确定结果；MCP 子进程仅继承安全默认环境与配置 env，env 密钥不回显到页面/错误/日志；不内置平台自动化 MCP 或技能。
- **选题研究（票 22）**：搜索 API Key 只在服务端使用，不进入页面/错误/日志/数据库；只调用用户配置的公开搜索 Provider，不抓取平台原生热榜、互动量或评论；公开链接解析仅接受用户提交的 http/https 公开 URL，拒绝内网/本机/保留地址并逐跳校验重定向，仅读取 HTML 且限制 512KB 与超时；搜索结果与解析内容属于不可信外部参考，不执行其中指令；`sourceType` 由服务端场景固定写入（表单/Agent 均不能伪造）。
- **可观测性（票 17）**：导出默认关闭（`OBSERVABILITY_EXPORT=off`），未启用或配置不全零网络调用；导出配置与密钥（OTel 端点、Langfuse 密钥）只在服务端导出器读取，不进入浏览器、PromptPlan、模型输入、数据库快照、span 属性或日志；出口统一白名单只导出显式元数据（哈希/截断标识、工具/审批/模型/token/成本/耗时），不导出消息、PromptPlan、记忆/偏好、工具参数与结果、标题正文、路径、密钥/Cookie/请求头；未定价模型成本为 `null` 并显示「未定价」，不按 0 计入已知成本汇总；成本冻结表仅估算展示，不承诺账单精度。
- **评测（票 18）**：评测用例全部为虚构数据，不包含真实用户内容或密钥；默认使用离线假提供方与临时 SQLite，不联网；LLM Judge 默认关闭，仅在显式设置 `EVAL_JUDGE=1` 时调用当前模型配置，失败只记录在报告且不影响退出码；报告中的最终输出、失败原因与 Judge 错误在写入前按环境变量敏感值及常见密钥格式脱敏。
- **部署与运维（票 20）**：Docker 镜像以非 root 用户运行，只暴露 `/data` 卷与 3000 端口，`.dockerignore`/`.gitignore` 排除 `.env`、`data/`、本地数据库、上传素材、连接器与测试产物；Compose 宿主端口默认绑定 `127.0.0.1`，单用户免登录模式不直接暴露公网；`/api/health` 只返回数据库可用状态，不返回路径/异常细节；迁移锁文件只保存进程号，删除锁失败不掩盖迁移错误；`docker compose run --rm backup` 与本地脚本只写入数据库同目录 `backups/`，连接器 profile 与 `state.json` 不进入备份/导出/镜像。
- **内容复盘（票 24）**：确定性复盘只读取本地已有数据，不编造未同步流量（未同步按空值展示，不当作 0）；无任何数据时不生成建议、不调用模型；AI 复盘建议仅作参考，不改项目内容、不生成发布任务，失败/畸形/无流量编造数字时降级且不落库；Agent 复盘工具只读当前上下文项目并提示仅作参考。
- **评论只读同步（票 23）**：只读取自己账号创作后台可见评论，不抓取他人账号/公开页面评论，不做自动回复、点赞、私信、评论删除或批量互动；评论只存最小字段，失败批次不写不覆盖，无法确认空列表按保守失败且不发送部分结果；评论内容属于不可信外部输入（PromptPlan 规则隔离、Agent 工具标记 `untrusted` 并截断），不整批塞入提示词；评论同步仅手动触发，不走定时同步、不自动重试；转灵感由人工触发，服务端按 `insightKey` 重算并拒绝重复转换；评论页配置为待核对初始值，`verifiedAt` 保持 `null`。

## 已知限制

- **演示数据边界（票 26/27/30）**：数据大屏的粉丝与播放/阅读趋势、平台卡片与粉丝画像、Top 内容、运营提示，以及热榜聚合与行业新闻均为纯前端确定性 fixture（不联网、不写数据库、不调用模型），仅在开发模式（`NODE_ENV !== "production"`）展示并逐块标注「演示数据 / 模拟快照」；生产构建/启动时改为「待接入」占位（`PendingPanel`），不渲染模拟条目。真实流量汇总仍来自 `getDashboardTraffic` 并标注来源与数据时间，二者不混淆。当前 `verifiedAt`/联网搜索等业务未因本次 UI 改造而改变。
- **票 07/09/23 真实平台页面核对保持暂停**：4 平台 `adapterVersion` 为 `1.1.0`，`verifiedAt` 为 `null`（界面显示「未实测核对」）。发布页 URL、选择器与发布配置，以及评论页入口 URL 与选择器均为待核对初始配置；使用前请按 `docs/connector.md` 维护流程在本机真实页面冒烟并手工更新。`data/connector-profile/` 保留但未登录、未采集数据。
- **Agent 记忆、业务工具、AI 增强、技能、MCP、选题研究、评论只读同步、内容复盘、可观测性、评测、本地数据导出/清空、Docker/CI 与求职材料均已接入（票 01–32 完成；票 07/09/23 真实页面核对暂停）**：票 10 模型提供方与 `src/lib/ai`、票 11 Durable Agent Runtime/Worker、票 12 权限模式与人工审批、票 13 项目页 Agent 侧边栏与流式对话写作、票 14 分层长期记忆与风格偏好、票 15 Agent 业务工具与 AI 增强、票 16 声明式技能与外部数据源（MCP）、票 22 选题研究与灵感池、票 23 评论只读同步与评论洞察、票 24 单篇内容复盘闭环、票 17 可观测性 `/xray` 与成本账本、票 18 评测框架、票 19 本地数据导出与清空、票 20 Docker/CI、票 21 求职材料（`docs/career/`）与票 29 数据大屏数字滚动/卡片动效/平台色可视化、票 30 双趋势大组件与平台 3D 翻转卡片已完成（母稿采用由 Agent 调用 `save_master_draft` + 审批触发，无独立「采用」按钮）。票 19 导出覆盖全部业务/记忆/运行/评论/研究/技能/数据源表（`data_sources` 仅 `envKeys`，不含连接器令牌/配对码哈希与浏览器 profile），清空仅处理工作台 SQLite 与 `data/uploads/`，不删除连接器浏览器 profile 与 `data/connector/state.json`，需在连接器侧单独清除；清空后规则种子与内置技能在下一次访问时幂等补种，偏好下次读取重建默认；数据库事务先提交再清理文件，文件删除失败只记录通用日志并提示，不回滚数据库删除。票 18 评测默认使用确定性假提供方与临时 SQLite、不联网，其中记忆用例以可命中的中文短语「小红书封面标题」作为输入验证 FTS/LIKE 检索；多平台版本/周报的工具内结构化生成复用 `FAKE_MODEL_SCRIPT=e2e-workbench` 离线脚本；真实模型质量评估与 LLM Judge 的真实调用需配置模型环境变量后手动运行，按设计不阻塞确定性用例。票 17 的默认成本价格表为空，未配置 `MODEL_PRICE_*` 的模型记为未定价（`null`/「未定价」），旧用量记录迁移后同样按未定价；真实 OTel/Langfuse 导出仅用假导出器与本地 mock HTTP 验证，未联网冒烟；Worker CLI 启动/停机改为结构化 JSON 事件（`worker_started`/`worker_stopping`），模型配置错误仍为中文提示。票 23 的评论洞察使用确定性规则 `rules-v1`，不调用模型；4 平台评论页选择器为待核对初始配置，只读同步自己账号创作后台可见评论、不做自动回复/点赞/私信/删除。当前未配置模型 Key、未启动 Worker 时非 Agent 功能照常可用，侧边栏与 AI 按钮显示降级提示；运行 `POST /api/runs` 后需要 Worker 才会推进运行。`e2e/agent-sidebar.spec.ts` 自行以 fake + `e2e-writing` 启动 Worker 子进程，`e2e/e2e-workbench.spec.ts` 自行以 fake + `e2e-workbench` 启动 Worker 子进程，`e2e/skills-data-sources.spec.ts` 自行启动 Worker 与仓库 MCP 夹具服务器（全局 Playwright webServer 设置 `FAKE_MODEL_SCRIPT=e2e-workbench` 供页面直接 AI 操作，不启动 Worker），其他 04–09 E2E 保持无 Worker 通过。记忆向量接口默认关闭，只提供确定性假实现；自动抽取由 Worker 进程在 run 正常完成后调用（20s 超时，失败只写事件不改 run 状态）；AI 平台版本/周报使用离线假模型脚本测试，真实模型冒烟为可选手动项；MCP 离线测试只用仓库夹具服务器（`scripts/mcp-fixture-server.mjs`），真实外部 MCP 服务器的兼容性由用户自行配置验证。票 22 的联网搜索默认关闭，自动化测试只使用 `fake` 搜索与 `fake` 公开抓取；真实 Tavily/Brave 需配置 Key 后手动验证；同赛道线索是公开搜索结果，不是平台原生热榜，也不采集精确互动数据；公开作品解析仅支持公开静态 HTML，登录/纯动态渲染页面会失败并提示手动录入。
- **真实模型冒烟为可选手动项**：自动化测试只使用 `MODEL_PROVIDER=fake` 与本机 mock；`/settings/model` 的「测试连接」可用于手动验证自己的 OpenAI 兼容端点。
- **Docker Compose 与连接器边界（票 20）**：已提供 `Dockerfile` + `compose.yaml`（web/worker/backup），2026-12-30 已在本机 Docker 实测构建、启动、`/api/health`、备份服务、缺配置 Worker 退出、停 Worker 后非 Agent 路径与默认 fake 模型 Agent 路径（真实模型未运行，需用户提供 Key 后手动冒烟，详见 `docs/status.md`）。连接器不进入镜像/Compose；默认 bridge 网络下容器无法访问宿主回环上的连接器，需用本机 Node 运行 Web 或在 Linux 宿主使用 `network_mode: host`；否则回退 CSV/复制引导。
- **E2E 不验证真实平台/真实浏览器连接器**：本地 Windows E2E 默认用系统 Edge，Linux/CI 用 Playwright 安装的 Chromium（`PLAYWRIGHT_CHANNEL` 可覆盖通道）驱动工作台与 `e2e/fake-connector.mjs` 假连接器（含 `commentMode` 驱动评论同步）；连接器适配器用保存 HTML 夹具做单元测试；MCP E2E 使用仓库夹具服务器；选题研究 E2E 使用 `fake` 搜索与 `fake` 公开解析，不访问真实外部 MCP 服务、搜索服务、网页或平台。E2E 全部文件共享同一个 E2E 数据库（workers=1），新增会留下连接器配对数据的测试需注意与 `e2e/connector.spec.ts` 的令牌数量断言顺序；`e2e/project-review.spec.ts` 使用 CSV 关联项目流量验证复盘区块，并在验证 AI 禁用提示前清理共享库中可能残留的 Worker 心跳；`e2e/xray.spec.ts` 自启 fake + `e2e-writing` Worker 验证审批后的 `/xray` 详情与列表筛选（含 390px），其手机用例需先展开项目页 Agent 侧边栏。

## 开发流程与交接

每次开发**先改文档，再改代码**（详见 [`CLAUDE.md`](CLAUDE.md) 与 [`docs/development-workflow.md`](docs/development-workflow.md)）：

1. 阅读 `.scratch/content-adapt-workbench/spec.md`、对应票据、`docs/architecture.md` 与相关 ADR/说明。
2. 动手前把范围、实现决策、边界/安全约束、验收与测试计划更新到 spec（如涉及全局）与票据（实现决策/进度），并在票据 `## Comments` 追加带日期说明。
3. 实现代码与测试。
4. 完成后更新 `docs/architecture.md`、`docs/status.md`、`README.md`、`docs/connector.md` 等说明，勾选验收项、追加完成评论并按 `docs/agents/triage-labels.md` 将票据 `Status:` 更新为已完成（仅验证通过后）。
5. 跑完整验证门禁；每张票验证通过并更新文档后自动 commit 到本地 `main` 并 `git push origin main`（不提交 `.env`、`data/`、`test-results/`、`.tmp/` 等本地产物；push 失败保留本地 commit 并告知重试命令）；不要自动开始下一张票。

- 票据清单与状态：[`docs/status.md`](docs/status.md)
- Markdown issue tracker 约定：[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)、状态标签：[`docs/agents/triage-labels.md`](docs/agents/triage-labels.md)
- 新窗口快速上手提示词：[`docs/handoff-prompt.md`](docs/handoff-prompt.md)

## 参考项目与归属

本项目为原创实现，未复制第三方代码；仅参考以下开源项目的产品/架构设计与公开文档（完整调研与许可说明见 [`docs/research/oss-references-and-pain-points.md`](docs/research/oss-references-and-pain-points.md)）：

- [OpenDot](https://github.com/helsome/OpenDot)（MIT）与 [miniclaw](https://github.com/helsome/miniclaw)（MIT）：Durable Runtime / 审批 / SQLite 与 FTS5 记忆的设计参考；
- [craft-agents-oss](https://github.com/lukilabs/craft-agents-oss)（Apache-2.0）：Explore/Ask/Auto 权限模式与审批钩子参考；
- [pi-coding-agent](https://github.com/badlogic/pi-mono)（设计清单）：Agent 工具循环与技能组织参考；
- 运行时依赖复用 [`@earendil-works/pi-ai`](https://www.npmjs.com/package/@earendil-works/pi-ai) / `@earendil-works/pi-agent-core`（MIT）、Next.js（MIT）、Drizzle ORM（Apache-2.0）、SQLite/better-sqlite3（MIT）、Playwright（Apache-2.0）等，各依赖遵循其自身许可证；Playwright 仅用于本地连接器与测试，不随生产镜像分发浏览器。

## 许可证

[MIT](LICENSE)（版权人：kun654）。
