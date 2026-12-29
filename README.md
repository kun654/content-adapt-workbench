# 自媒体内容运营 Agent 工作台

开源（MIT）、完全免费、单用户本地部署（免登录/注册/会话）的自媒体内容运营工作台：把「写作 → 多平台适配 → 发布前检查 → 排期与发布辅助 → 回执与库存 → 流量数据与周报」串成一条本地工作流；同时作为后端 / Agent 应用开发岗位的开源作品集，按 **非 Agent 功能优先、Agent 可插拔** 的路线迭代。

- 四个平台：小红书、公众号、抖音、视频号。
- 当前已完成 **M0 非 Agent 独立可用（票 01–09）**、**票 10 模型提供方与模型设置**、**票 11 Durable Agent Runtime 与 Worker**、**票 12 权限模式与人工审批**、**票 13 项目页 Agent 侧边栏与流式对话写作**、**票 14 分层长期记忆与风格偏好** 与 **票 15 Agent 业务工具与 AI 增强**：不需要模型 Key、不需要 Worker，Web 端即可完整使用；项目页侧边栏、平台版本页与周报页的 AI 入口在未配置模型或未启动 Worker 时显示明确中文降级提示，后续能力（票 16–21）尚未开始，默认 `MODEL_PROVIDER=fake`。需要执行 Agent 运行时再另开终端启动 Worker。
- 详细功能状态见 [`docs/status.md`](docs/status.md)，架构见 [`docs/architecture.md`](docs/architecture.md)，连接器说明见 [`docs/connector.md`](docs/connector.md)。

## 当前已可用的功能（票 01–15）

- **内容项目**：新建/查看/删除内容项目（母稿标题 + 正文/口播稿）、项目状态（草稿/待发布/已发布）。
- **平台版本与素材**：4 平台手动初始化/编辑（标题候选 ×3 与选定标题、正文/口播稿、标签、简介、封面文案）、图片素材上传/排序/删除；按平台汇总发布包，单字段/整版本复制，Markdown/JSON 导出与素材清单。
- **规格检查与合规预检**：平台规格硬上限拦截与软建议、合规规则命中（违禁词、广告法极限词、站外联系方式等），规则数据驱动（`docs/rules.md`）。
- **发布日历与回执**：按平台加入日历、月/周视图、站内提醒与逾期提示；手动维护待发布/已发布/部分发布回执（时间、链接、来源 manual/connector），可回退修改。
- **本地创作浏览器连接器（只读同步）**：独立本机进程 `npm run connector`，用系统 Edge/Chrome 可见窗口持久 profile 登录 4 平台创作后台，只读同步自己账号的作品与流量数据；一次性配对码换令牌、仅监听 `127.0.0.1`、风险告知确认、保守失败（不写空数据/不覆盖旧数据）、定时/手动同步；登录态只留在本机浏览器 profile，不进入工作台数据库。
- **首页仪表盘与周报**：流量汇总卡片（来源/数据时间/7 天与 30 天趋势）、内容与排期概览、发布队列提醒；`/reports` 生成确定性基础周报并导出 Markdown；连接器不可用时可用 CSV 导入或演示数据兜底（`/settings/data`）。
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

- **分层长期记忆与风格偏好（票 14）**：
  - `/settings/memory` 可配置显式风格偏好（语气、篇幅、emoji、标签数量、常用表达、禁用词、从编辑学习默认关闭、自动记忆默认开启）与 revision CAS；冲突时保留用户草稿并展示服务端最新版本与「已被更新」提示。记忆条目支持全局/项目作用域、`fact/decision/lesson/open_loop`、置信度、重要度、可选有效期；管理页可按 scope/kind/source 筛选，新建/编辑/软删除、查看结构化字段（自动抽取含证据原文）、来源引用与版本历史（含删除 tombstone 记录）。
  - 写入服务要求幂等键与规范化内容哈希，重放返回原结果、同 key 不同载荷冲突；`source`/`source_ref` 只能由服务端按场景固定注入（manual / edit_learning / agent / auto_extracted），公开表单与工具载荷携带即拒绝；更新/删除使用 revision CAS 并写版本快照。
  - 检索总是注入显式偏好，记忆条目按全局 + 当前项目过滤、排除软删除与已过期，FTS5 trigram 或 LIKE 回退后按文本匹配、重要度、时间衰减、kind 权重、置信度综合排序，Top K 默认 8 且受字符预算限制；向量接口默认关闭（提供确定性假实现与余弦相似度）。
  - PromptPlan 注入显式偏好（标注强约束、不可被学习记忆覆盖）与相关记忆及记忆规则；Worker 工具新增 `save_memory`、`update_memory`、`forget_memory`、`search_memories` 与始终需审批的 `update_style_preferences`；run 正常完成后由 Worker 经 `lib/ai` 结构化输出自动抽取最多 3 条 `auto_extracted` 候选（证据原文校验、敏感信息过滤、去重/冲突跳过、失败只写事件不改 run 状态、用量入 `usage_ledger`），项目页「已记住」可撤销；平台版本保存后按开关生成 `edit_learning` 记忆。
- **Agent 业务工具与 AI 增强（票 15）**：
  - 14 个业务工具注册进运行时（共 21 个）：`generate_platform_variants` / `regenerate_platform_variant` / `update_variant` / `select_title` / `build_publish_pack` / `schedule_publish` / `update_publish_receipt` / `update_project_status` / `generate_weekly_report`（`write`，Ask 需审批、Auto 自动执行、Explore 拒绝）与 `list_project_assets` / `check_platform_spec` / `check_compliance` / `list_schedule` / `get_traffic_summary`（`read` 自动放行）；全部复用既有领域服务，校验上下文项目与参数，`update_publish_receipt` 固定 `source=manual`。
  - AI 平台适配：母稿 + 平台调性/规格摘要 + 显式风格偏好 + 相关记忆经 `generateObject` 生成结构化 4 平台版本（每平台 3 标题、默认选第 1 个，批次递增）；写入前先对全部平台做 Zod 与硬上限预校验，模型失败/畸形/越限不破坏旧版本；单平台重生成新批次；手动/AI 编辑保存后继续走编辑学习。
  - AI 合规建议为可选辅助：先返回规则检查结果，模型失败自动降级为仅规则结果并提示；始终声明「AI 建议仅为辅助参考，不是法律意见，也不承诺内容不会被处置」。
  - AI 增强周报：复用确定性汇总，仅由模型生成叙述与下周建议；无流量数据时禁止编造数字（模型输出含具体流量数字即拒绝），模型失败时返回确定性周报且不落库；成功保存 `generation_method=agent` 并在 `/reports` 展示/导出。
  - 平台版本页「AI 适配与合规建议」、项目页 AI 入口提示、周报页「AI 增强周报」均在模型配置无效或 Worker 心跳不可用时禁用并显示中文提示，不影响 04–09 手动路径；`FAKE_MODEL_SCRIPT=e2e-workbench` 供自动化测试脚本化结构化输出与侧边栏工具调用。

## 快速开始

环境要求：Node.js 24（含原生 TypeScript 执行，供 `npm run connector` 使用）；本机安装 Microsoft Edge 或 Google Chrome（仅连接器需要图形界面浏览器）。

```bash
npm install
cp .env.example .env      # 可选：按需修改 DATABASE_PATH / UPLOAD_DIR
npm run db:migrate        # 应用 Drizzle 迁移（默认 data/workbench.db）
npm run dev               # 启动工作台 http://127.0.0.1:3000 （仅监听 127.0.0.1，免登录）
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

`data/`、`.env`、测试临时目录已在 `.gitignore` 中忽略。连接器浏览器 profile 只留在本机，不进入数据库备份或数据导出。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` / `npm run start` | 开发 / 生产启动 Next 工作台（监听 `127.0.0.1`） |
| `npm run connector` | 启动本地创作浏览器连接器（可选） |
| `npm run worker` | 启动 Agent Worker（可选；依赖模型配置，默认 `fake` 可运行） |
| `npm run db:generate` | 修改 `src/lib/db/schema.ts` 后生成 Drizzle 迁移 |
| `npm run db:migrate` | 应用 SQLite 迁移 |
| `npm run db:backup` | 使用 `VACUUM INTO` 备份数据库 |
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
npx playwright test
```

## 架构与目录概览

- `src/app`：页面、Server Actions、Route Handlers（`/`、`/workspace`、`/projects/*`、`/calendar`、`/reports`、`/settings/connections`、`/settings/data`、`/settings/model`、`/settings/memory`、`/api/connector/*`、`/api/projects/[projectId]/chat`、`/api/runs`、`/api/runs/[id]` 与审批/取消/SSE 子路由等）。
- `src/components`：表现层组件（ui、projects、content、publish、connector、dashboard、data、reports、settings、agent、memory）。
- `src/lib`：按领域纵向切分（`db`、`shared`、`projects`、`content`、`assets`、`publish`、`traffic`、`report`、`connector`、`ai`、`agent`、`memory`、`workbench-ai`；规划中 `skills`、`mcp`、`observability`、`eval`、`data`）。`workbench-ai` 是票 15 的应用编排层（模型调用、记忆/偏好注入、结构化预校验与降级），只被 Server Action/页面调用，领域模块不反向依赖。
- `src/worker.ts`：Agent Worker 进程入口（`npm run worker`，与 Web 分离，不进 Next 构建）；`src/package.json` 仅声明 `"type":"module"`，让 `tsx` 以 ESM 加载 Worker 及其依赖的 ESM-only pi 包。
- `connector/`：独立本机连接器进程（入口、浏览器启动、适配器公共层、4 平台配置与夹具、本地 API、同步/预填/回执匹配），不进入 Next 构建。
- `drizzle/`：迁移 SQL 与元数据；`scripts/db/`：迁移/备份脚本。
- `e2e/`：Playwright E2E、`fake-connector.mjs` 假连接器、`reset-db.mjs` E2E 数据库重置。
- `.scratch/content-adapt-workbench/`：spec 与 01–21 票据（本地 Markdown issue tracker）。
- `docs/`：架构、连接器、功能状态、设计系统、规则、开发流程与交接提示词、ADR、调研。

分层与依赖方向见 [`docs/architecture.md`](docs/architecture.md)：`app/components → lib 应用服务 → lib 领域 → 基础设施`；非 Agent 领域模块（`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`、`lib/memory`）与 `connector/` 不依赖 `lib/agent`、`lib/ai`、`lib/workbench-ai`、pi 包（记忆自动抽取模型由 Worker 侧注入；客户端组件只经 Server Action 调用 `lib/workbench-ai`）；Playwright 只留在 `connector/`。

## 安全与约束

- **不自动发布/提交**：连接器只读同步与发布页预填；预填只做 `fill` 与文件输入，不点击发布/提交/确认、不触发回车、不调用平台发布接口；用户检查后亲手发布。
- **不做高风险自动化**：不绕过验证码/风控，不自动保活登录态，不使用代理/指纹伪装，不做无头/云端浏览器，不做批量点赞/评论/关注/私信。
- **本机回环**：连接器本地 API 只监听 `127.0.0.1` 并校验 Host/Origin；工作台连接器接口校验回环 Host 与 Bearer 令牌。使用连接器时 Web 必须与连接器同机回环运行（或 Linux 宿主 Compose `network_mode: host`）。
- **凭证与隐私**：平台登录态只在连接器本地浏览器 profile；工作台不保存 Cookie/密码；风险确认与访问令牌只在连接器本地状态文件；工作台只存令牌哈希。
- **保守失败**：未登录/验证码/页面改版/选择器缺失/上传超时/页面已有陌生内容时停止并提示，不写空数据、不覆盖旧数据、不猜测字段位置、不自动重试。
- **素材路径**：预填只接受上传根目录内的相对路径与受控 MIME，拒绝穿越/绝对路径/符号链接/缺失文件；不把大文件读入 JS 内存。
- **回执唯一命中才写**：链接或「标题 + 时间窗口」唯一匹配才写回；歧义/未命中不写，交用户手动确认；可手动改回 `manual`。
- **真实页面核对**：平台页面可能改版；`verifiedAt` 只在真实页面核对通过后手工更新，自动化测试只使用本地夹具/假连接器，不访问真实平台。

## 已知限制

- **票 07/09 真实平台页面核对保持暂停**：4 平台 `adapterVersion` 为 `1.1.0`，`verifiedAt` 为 `null`（界面显示「未实测核对」）。发布页 URL、选择器与发布配置为待核对初始配置；使用前请按 `docs/connector.md` 维护流程在本机真实页面冒烟并手工更新。`data/connector-profile/` 保留但未登录、未采集数据。
- **Agent 记忆、业务工具与 AI 增强已接入，后续能力尚未开始（票 16–21）**：票 10 模型提供方与 `src/lib/ai`、票 11 Durable Agent Runtime/Worker、票 12 权限模式与人工审批、票 13 项目页 Agent 侧边栏与流式对话写作、票 14 分层长期记忆与风格偏好、票 15 Agent 业务工具与 AI 增强已完成（母稿采用由 Agent 调用 `save_master_draft` + 审批触发，无独立「采用」按钮）；技能/MCP、xray/成本、评测、数据导出、Docker/CI、求职材料尚未实现。当前未配置模型 Key、未启动 Worker 时非 Agent 功能照常可用，侧边栏与 AI 按钮显示降级提示；运行 `POST /api/runs` 后需要 Worker 才会推进运行。`e2e/agent-sidebar.spec.ts` 自行以 fake + `e2e-writing` 启动 Worker 子进程，`e2e/e2e-workbench.spec.ts` 自行以 fake + `e2e-workbench` 启动 Worker 子进程（全局 Playwright webServer 设置 `FAKE_MODEL_SCRIPT=e2e-workbench` 供页面直接 AI 操作，不启动 Worker），其他 04–09 E2E 保持无 Worker 通过。记忆向量接口默认关闭，只提供确定性假实现；自动抽取由 Worker 进程在 run 正常完成后调用（20s 超时，失败只写事件不改 run 状态）；AI 平台版本/周报使用离线假模型脚本测试，真实模型冒烟为可选手动项。
- **真实模型冒烟为可选手动项**：自动化测试只使用 `MODEL_PROVIDER=fake` 与本机 mock；`/settings/model` 的「测试连接」可用于手动验证自己的 OpenAI 兼容端点。
- **未提供 Docker Compose 一键部署**：计划在票 20 完成；当前使用本机 Node 运行。
- **E2E 不验证真实平台/真实浏览器连接器**：E2E 仅用系统 Edge 驱动工作台与 `e2e/fake-connector.mjs` 假连接器；连接器适配器用保存 HTML 夹具做单元测试。

## 开发流程与交接

每次开发**先改文档，再改代码**（详见 [`CLAUDE.md`](CLAUDE.md) 与 [`docs/development-workflow.md`](docs/development-workflow.md)）：

1. 阅读 `.scratch/content-adapt-workbench/spec.md`、对应票据、`docs/architecture.md` 与相关 ADR/说明。
2. 动手前把范围、实现决策、边界/安全约束、验收与测试计划更新到 spec（如涉及全局）与票据（实现决策/进度），并在票据 `## Comments` 追加带日期说明。
3. 实现代码与测试。
4. 完成后更新 `docs/architecture.md`、`docs/status.md`、`README.md`、`docs/connector.md` 等说明，勾选验收项、追加完成评论并按 `docs/agents/triage-labels.md` 将票据 `Status:` 更新为已完成（仅验证通过后）。
5. 跑完整验证门禁；不要自动 commit，不要自动开始下一张票。

- 票据清单与状态：[`docs/status.md`](docs/status.md)
- Markdown issue tracker 约定：[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)、状态标签：[`docs/agents/triage-labels.md`](docs/agents/triage-labels.md)
- 新窗口快速上手提示词：[`docs/handoff-prompt.md`](docs/handoff-prompt.md)

## 许可证

[MIT](LICENSE)
