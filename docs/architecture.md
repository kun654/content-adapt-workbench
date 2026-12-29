# 架构与目录分层

本文约定仓库的模块分层、目录归属与依赖方向。新代码按此落位；尚未实现的目录在对应票据中创建，不提前建空目录。

本项目是**单用户、免登录的本地部署**（ADR 0003）：没有账号/会话/多用户隔离，所有数据属于本机唯一使用者；业务表不带 `user_id`。
路线采用**非 Agent 功能优先、Agent 可插拔**（ADR 0004）：平台版本编辑、规则检查、发布日历/回执、连接器只读同步、流量仪表盘、发布辅助等先在无模型 Key、无 Worker 的情况下独立可用；Agent 运行时与 AI 能力后续接入，复用同一套领域服务。

## 1. 进程形态

```
浏览器（用户本机）
  │
  ├─ 非 Agent 功能（票 04–09，不需要模型 Key / Worker）
  │      │
  │      ▼
  │  Next.js Web/BFF（页面、Server Actions、Route Handlers）
  │      │  参数收集、调用应用服务、渲染
  │      ▼
  │  应用服务层（lib/<领域>/service.ts）→ 领域纯函数 → SQLite
  │
  ├─ 本地创作浏览器连接器（票 07/09，可选、独立本地进程、非 Agent）
  │      │  仅监听 127.0.0.1；配对令牌 + 本机 API / ingest
  │      ▼
  │  connector/（npm run connector）→ Playwright → 系统 Edge/Chrome 持久 profile（可见窗口、非 headless）
  │      └→ 只读同步自己 4 平台创作后台数据；官方发布页预填（绝不提交）
  │
  └─ Agent 功能（票 10 起，可选）
         │
         ▼
     Next.js Web/BFF（创建运行、审批、SSE 事件）
         │  只通过 SQLite 账本/任务/事件表协作，不 HTTP 互调
         ▼
     Agent Worker（src/worker.ts）
         └─ lib/agent runtime → pi-agent-core 循环 → 工具注册表 → 同一套应用服务
                                                      └→ 模型经 lib/ai（pi-ai）
```

- **非 Agent 路径是主路径**：页面与 Server Action 直接调用 `lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`、`lib/review` 等领域服务；不 import `lib/agent`/`lib/ai`，不依赖模型环境变量或 Worker 进程。
- **本地连接器是可选的体验主入口**：连接器同步为主数据源，未启动/未登录时流量回退 CSV/演示数据、发布回退复制引导；连接器只读同步与预填，不自动提交，登录态仅在浏览器 profile，不写入工作台数据库。连接器只监听 `127.0.0.1`，使用连接器时 Web 必须与连接器同机回环运行（本机 Node 运行 Web，或 Linux 宿主 Compose 使用 host 网络）；默认 bridge 网络的 Docker Compose 不支持连接器。
- **Agent 路径可选**：Web 与 Worker 是两个入口、一套 lib；Worker 未启动或模型未配置时，非 Agent 页面和 E2E 照常可用；Agent 入口显示明确降级/错误状态。
- 依赖方向单向：`app/components → lib 应用服务 → lib 领域 → lib 基础设施`；`lib/agent` 只能作为入口侧的外层，调用领域服务，不能被领域服务反向依赖。基础设施不认识页面/React；领域不认识 Drizzle 之外的 Agent 类型；`connector/` 是独立进程边界，不进入 Next 构建。
- **部署形态（票 20）**：`Dockerfile` 构建单一生产镜像（Node 24、非 root `nextjs`、`/data` 卷），`compose.yaml` 以同一镜像启动 `web`（Next.js）与 `worker`（`tsx src/worker.ts`），两者共享 `/data/workbench.db` 与 `/data/uploads`，且都可独立启动：`worker` 不是 `web` 的前置条件，未配置模型或未启动 Worker 时 Web 非 Agent 路径照常可用。入口脚本 `docker/entrypoint.sh` 先以 `withMigrationLock`（`src/lib/db/migrations.ts` 的 `<db>.migrate.lock` 跨进程文件锁）串行执行迁移再 `exec` 目标命令，因此 Web/Worker 并发启动安全、迁移可重复执行；`GET /api/health` 以 `SELECT 1` 探测 SQLite（`no-store`，成功 200/`{status:"ok",database:"ok"}`、失败 503 且不泄露细节），供 Compose 健康检查与运维探活。生产镜像复制 `src`、`scripts`、`drizzle`、`skills`、`evals` 与生产依赖（`tsx`/`better-sqlite3` 可用），不复制 `connector/`、`.env`、`data/` 与测试产物；连接器仍只在本机 Node/图形界面运行，不进镜像。CI（`.github/workflows/ci.yml`）在 push/PR 上安装依赖与 Chromium 后运行 typecheck、lint、Vitest、build、Playwright 与确定性 `npm run eval`，不配置真实模型/平台密钥。

## 2. 目录结构

```
src/
├── app/                       # 接入层：路由、页面、Server Actions、API
│   ├── (main)/                #   主页面路由组（URL 不变，layout.tsx 统一渲染 AppShell）
│   │   ├── layout.tsx         #   主布局：AppShell + children
│   │   ├── page.tsx           #   `/` 重定向到 `/data`（保留 range）
│   │   ├── workspace/  calendar/  data/  comments/  agent/  hot/  reports/  research/
│   │   ├── hot/news/          #   行业新闻（演示数据）
│   │   └── settings/          #   总览 `/settings` + connections / data / data-sources / memory / model / skills
│   ├── actions/               #   表单/操作入口（projects.ts、review.ts…）
│   ├── api/                   #   SSE 事件、health、连接器配对/ingest 等 Route Handlers
│   ├── projects/              #   项目页面（layout.tsx 共用 AppShell；新建/详情/变体/发布包）
│   ├── layout.tsx  error.tsx  not-found.tsx  globals.css
│   └── xray/                  #   运行可观测页 `/xray`、`/xray/[runId]`（票 17 已落地）
├── components/                # 表现层：只接收 props、不直接查库
│   ├── ui/                    #   shadcn 基础组件
│   ├── layout/                #   AppShell、SectionTabs、PageHeader、DemoBadge、PendingPanel/PendingBadge、NAV_ITEMS 与 resolveActiveNav 纯函数
│   ├── dashboard/             #   真实流量汇总 + 确定性演示数据（demo-data/demo-overview/demo-fan-chart/sparkline）
│   ├── hot/                   #   热榜聚合与行业新闻演示数据及筛选组件
│   └── projects/  content/  publish/  review/  agent/  settings/  research/  comments/  xray/
├── test/                      # 测试公共设施（database.ts：临时 SQLite 测试库）
├── worker.ts                  # Worker 进程入口（npm run worker，可选）
└── lib/                       # 核心代码，按领域纵向切分
    ├── db/                    # 基础设施：schema、连接、迁移、备份、SQLite 错误判断（errors.ts）
    ├── shared/                # 跨领域无依赖工具（format、forms、links、time）
    ├── projects/              # 领域：内容项目基础 CRUD
    ├── content/               # 领域：平台版本、规则检查、发布包（无 Agent）
    ├── assets/                # 基础设施：素材存储接口 + 本地实现
    ├── publish/               # 领域：日历/回执/库存/发布辅助/回执匹配（无 Agent）
    ├── traffic/               # 领域：连接器/CSV 导入、流量汇总
    ├── report/                # 领域：确定性周报构建与导出
    ├── connector/             # 领域：连接器 HTTP client、配对/同步状态与共享类型（无 Playwright）
    ├── data/                  # 领域：本地数据导出与清空
    ├── ai/                    # 基础设施：pi-ai 薄封装（配置、错误脱敏、结构化输出）
    ├── agent/                 # Agent 核心：runtime、worker loop、tools、permissions、prompt-plan、events
    ├── memory/                # 领域：偏好、记忆条目/版本、FTS5 检索、注入、run 后自动抽取
    ├── skills/                # 领域：技能解析、匹配、注入（票 16 已落地）
    ├── mcp/                   # 基础设施：MCP 客户端、分级授权、限流审计与待执行任务（票 16 已落地）
    ├── research/              # 领域：选题赛道、公开搜索线索、公开链接解析与灵感池（票 22 已落地）
    ├── comments/              # 领域：评论只读同步入库、规则洞察、转灵感（票 23 已落地；无 Agent）
    ├── review/                # 领域：单篇内容复盘聚合、确定性建议与 AI 建议存储（票 24 已落地；无 Agent）
    ├── observability/         # 基础设施：脱敏、JSON 日志、微美元成本与预算、trace 导出器与 /xray 查询（票 17 已落地）
    └── eval/                  # 工程质量：评测运行器、断言、报告（票 18 已落地）
```

其他目录：

- `scripts/`：数据库脚本（`db/migrate.mjs`、`db/backup.mjs`）、评测 CLI 入口 `run-eval.ts`（`scripts/package.json` 仅含 `"type":"module"` 以 ESM 运行 pi 包）与 MCP 测试夹具服务器。
- `evals/cases/`：10 个 Golden Cases JSON（票 18 已落地，全部为虚构数据）。
- `connector/`：本地创作浏览器连接器（票 07/09）：`npm run connector` 入口、Playwright launcher、4 平台固定适配器、本机 API/ingest；不进入 Next 构建，不放进 Docker 容器。
- `connector/` 的浏览器 profile（如 `data/connector-profile/`）只留在本机，不进入数据库导出、备份与清空。
- `docs/adr/`、`docs/research/`、`docs/career/`、`docs/architecture.md`、`docs/design-system.md`（界面设计规范与动效 token）、`docs/rules.md`（规格/合规规则种子与维护说明）。
- `drizzle/`：Drizzle 生成的 SQLite 迁移，只由 `npm run db:generate` 修改。
- `.scratch/`：spec 与票据（本地 Markdown issue tracker）。

## 3. 每个领域的文件形态

以 `lib/content/` 为例：

| 文件类型 | 职责 | 例子 |
|---|---|---|
| `validation.ts` | 输入 schema（Zod） | 平台、字段长度、标题候选 |
| 领域纯函数 | 无 I/O 的规则 | `spec-check.ts`、`compliance-check.ts`、`publish-pack.ts` |
| `service.ts` | 用例编排 + 资源校验 + 调 db/工具 | 版本编辑、发布包构建 |
| `*.test.ts` | 测试纯函数与用例 | 长度边界、词表命中、不存在 id 拒绝 |

## 4. 边界规则

1. **非 Agent 优先与解耦**
   - `lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`、`lib/memory`、`lib/skills`、`lib/mcp`、`lib/research`、`lib/comments`、`lib/review` 不 import `lib/agent`、`lib/ai`、`lib/workbench-ai`、`pi-ai`、`pi-agent-core`；`connector/` 同样不 import 这些模块；客户端组件不直接 import `lib/ai`/`lib/workbench-ai`/pi 包（只经 Server Action）；
   - Playwright 依赖只留在 `connector/`，不进入 Next 构建；Web 侧只经 `lib/connector` HTTP client 访问连接器，连接器回写只经带令牌的本机 API/ingest；
   - 页面与 Server Action 直接调用这些领域服务，不经过 Agent 运行时；无模型环境变量、无 Worker 时功能完整可用（票 04–09）；
   - Agent 工具（票 15 已落地）只是薄适配层：校验参数、接入运行上下文/审批、调用已有服务；业务规则不写两份。AI 编排（模型调用、偏好/记忆注入、结构化预校验与降级）放应用层 `lib/workbench-ai/`，领域服务不反向依赖。
2. **接入层（app / components）**
   - 主页面位于 `src/app/(main)/` 路由组，由共享 `layout.tsx` 渲染 `AppShell`；`projects/layout.tsx` 同样使用 `AppShell` 并保留项目页返回入口；桌面左侧栏/手机底部导航激活态由 `usePathname` + `resolveActiveNav` 计算，二级导航由 `SectionTabs` 渲染；
   - 只调用 `lib/*/service`、`validation` 与基础设施只读查询；
   - 不直接写 SQL、不直接调用模型、不 import pi-agent-core；
   - 不实现登录/会话；项目 id 等资源参数由服务端校验存在性与格式；
   - Agent 入口在模型未配置或 Worker 不可用时显示明确中文状态，不影响同页非 Agent 功能区。
3. **应用服务层（`lib/*/service.ts`）**
   - 显式接收 `projectId` 等业务参数并校验资源存在；
   - 负责事务与编排；不依赖 Next.js 运行时 API，便于 Worker 与测试直接调用。
4. **领域层（纯函数）**
   - 规格检查、合规匹配、发布包构建、周报汇总、状态流转都是纯函数或可注入依赖；
   - 规则、技能、平台配置数据驱动，不写死在组件里。
5. **基础设施层**
   - `db`：只被 service 与 agent runtime 使用；单用户，业务表不带 `user_id`；
   - `ai`：复用 pi-ai，不重复造 provider 接口；只放配置、错误分类/脱敏、结构化输出与连接测试；pi-ai 类型限制在 `lib/ai` 内；
   - `assets`：本地文件实现可替换；`mcp`（票 16）：stdio MCP 客户端、工具 schema 转换、能力分级授权、持久化限流审计、写/发布待执行任务，环境变量与错误脱敏；`observability`（票 17 已落地）：`redact.ts` 脱敏、`logger.ts` 结构化 JSON 日志、`pricing.ts` 微美元单价与成本、`budget.ts` 日/总预算、`trace-exporter.ts` 白名单/确定性采样/失败隔离的可选 OTel/Langfuse 导出器、`xray.ts` 运行查询与纯函数时间线、`display.ts` 展示格式；导出默认关闭且密钥只在服务端导出器读取；未定价模型 `cost_micros=null` 不当作 0；本地实现可替换。
6. **Agent 核心（`lib/agent/`）**（票 11 已落地 runtime/worker/tools；票 12 已落地 permissions/approvals；票 13 已落地 chat/worker-heartbeat/save_master_draft 与侧边栏接入；票 14 已落地记忆工具、PromptPlan 记忆注入与自动抽取；票 15 已落地 14 个业务工具薄封装 `tools/{helpers,content,publish,report}.ts`，共 21 个工具；票 16 已落地 `tools/mcp.ts` 动态 MCP 工具注册、`external_read` 风险与 `proposalOnly` 提议工具；票 22 已落地 4 个选题研究工具，共 25 个工具；票 23 已落地 2 个只读评论工具，共 27 个工具；票 24 已落地只读复盘工具 `get_project_review`，共 28 个工具；票 17 已接入预算准入复查、延迟拆分、成本记录、结构化日志与 trace span，审批 API 经 `approval-trace.ts` 发决定 span；评测运行器经 `lib/eval` 复用本层）
   - `runtime`：run/job 状态机、认领、租约、检查点、事件、预算（`state.ts`、`fencing.ts`、`events.ts`、`store.ts`、`worker.ts`、`types.ts`、`config.ts`、`db-tx.ts`）；
   - `tools/`：工具注册表（名称、schema、风险级别、`alwaysRequiresApproval`、sha256 工具定义指纹、handler）；注册时要求显式风险级别，handler 调业务服务，不自己写 SQL；
   - `permissions`：Explore/Ask/Auto × 风险级别矩阵，`beforeToolCall` 拦截审批与直接拒绝；
   - `approvals`（票 12）：`approvals` 表（与 `tool_calls` 一对一、不可变参数快照/指纹/`expires_at`/审计时间戳）、审批状态机、批准/拒绝/取消/查询服务、Worker 侧 dispatch/完成 fencing 写；API 入口 `GET /api/runs/[id]`、`POST /api/runs/[id]/approvals/[approvalId]/{approve,reject}`、`POST /api/runs/[id]/cancel`；
   - `prompt-plan`：系统规则 + 技能 + 偏好 + 检索记忆 + 项目摘要 + 工具清单（票 14 已注入显式风格偏好强约束、相关记忆与记忆规则，并在快照记录 `stylePreferences`/`injectedMemoryIds`/`injectedMemories`；票 16 按运行场景/项目平台匹配启用技能并注入正文，快照记录 `skills` 与 `dataSourceTools`）；
   - `tools/mcp.ts`（票 16）：`createRuntimeToolRegistry` 默认注册 28 个内置工具 + 当前有效授权的 MCP 工具；Worker 按 PromptPlan 快照 `dataSourceTools` 仅注册对应工具并复核当前授权；只读工具为 `external_read`，写/发布工具为 `external` + `proposalOnly`（仅本地创建 `external_actions`，不连接 MCP）；权限矩阵 Explore 允许只读、拒绝提议工具，Ask/Auto 允许只读与提议（提议不弹审批，因无外部副作用）；MCP 工具结果作为不可信数据写入系统规则。
   - 业务代码不反向依赖 Agent 核心；只有入口（Server Action / Worker）调用 runtime。
   - 模型只经 `lib/ai` 接入：Worker/Agent 使用 `getModelRuntime()` 返回的 `model` 与 `streamFn`（满足 pi-agent-core `StreamFn` 形态），`streamFn` 的入参/出参类型由 `lib/ai` 重导出或在 `lib/ai` 内消费，非 Agent 模块不直接依赖 pi 包。
   - 租约 fencing：`agent_jobs.attempts` 每次成功认领 +1，与 `lease_owner` 组成单调 fencing token；所有受保护写通过 `fencedWrite(db, lease, fn)` 在 `BEGIN IMMEDIATE` 事务内先条件更新 `agent_jobs`（`id/status='running'/lease_owner/attempts`，changes===1）再写入；旧租约写入抛 `LeaseLostError`，Worker 仅本地告警并停止。运行时选型（`pi-agent-core` + 自建 durable，暂不采用实验性 `pi-durable`）见 `docs/adr/0005-agent-runtime-pi-agent-core-vs-pi-durable.md`。
   - 恢复语义：`recoverExpiredRuns(now)` 扫描过期 `running` job；存在 `tool_calls.status='dispatching'` 或 `approvals.status='dispatching'` 时置 `uncertain`、run `failed(error_kind="uncertain")`、job `done`，写 `approval.uncertain`（含 `approval_id` 等）与 `run.failed`（不重试）；否则 job/run 回 `queued` 并写 `run.requeued(reason="lease_expired")`；新 Worker 认领有进展检查点时写 `run.resumed`，已完成的工具调用按 `idempotency_key` 回放结果不重复执行。检查点在 toolResult 消息落库时保存（不含 system 的 pi-ai `Message[]`、`completedToolCalls`、`usage`、`step`）。
   - 审批语义（票 12）：`beforeToolCall` 在 pi 完成 Zod 校验后按权限矩阵判定；需审批时在租约事务内写 `approvals(pending)`、保存暂停后检查点、run `waiting_approval`、job `waiting` 并清空租约，中止当前轮；批准只允许 `pending` 且未过期且 run `waiting_approval`，恢复 `approved`/run `running`/job `queued`；Worker 认领后校验工具存在、定义指纹与过期时间，fencing 下抢占 `dispatching` 标记，事务外按快照执行，随后同一事务落库结果/检查点/`completed`；拒绝把「用户拒绝，原因/备注」写入检查点作为工具结果继续循环；过期在执行批准/拒绝/取消事务内判定并失败运行；已有 `dispatching` 时取消返回冲突，结果照常记录；所有审批迁移使用带旧状态条件的 `UPDATE`。

7. **模型接入（`lib/ai/`，票 10 已完成）**
   - `config.ts`：解析 `MODEL_PROVIDER`（`fake` 默认 / `openai-compatible`）与 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`；提供不含 Key 的 `PublicModelConfig` 与 `ModelConfigError`。
   - `runtime.ts`：经 pi-ai `createModels/createProvider + openAICompletionsApi`（OpenAI 兼容，非官方域名使用通用 compat 开关）或 `fauxProvider`（确定性假模型，可脚本化文本/工具/错误/延迟）创建运行时；对外暴露 `model`、`streamFn`、`stream`、`complete`，事件协议沿用 pi-ai `AssistantMessageEventStream`；在流出出口统一脱敏、分类（`AiError`）并即时收口超时/取消。
   - `errors.ts`：错误分类 `provider/rate_limit/timeout/invalid_output/cancelled`、中文标签与消息脱敏（Key、Authorization/Bearer/x-api-key、`sk-` 形状 token），不写日志。
   - `structured.ts`：`generateObject` 提示 + JSON 提取 + Zod 校验，失败抛 `invalid_output`；`connection.ts`：`testModelConnection` 极短提示测试连接并返回中文分类结果。

8. **业务 AI 应用编排（`lib/workbench-ai/`，票 15 已完成）**
   - 位于领域服务与工具/Server Action 之间的应用层：可 import `lib/ai`、领域服务、`lib/memory` 与 Worker 心跳；领域模块不反向 import，客户端组件只经 Server Action 调用。
   - `variants.ts`：4 平台/单平台 AI 适配生成；读取母稿、平台调性/规格摘要、显式风格偏好与按母稿标题检索的相关记忆；`generateObject` 结构化输出 + Zod 校验（`src/lib/content/ai-schemas.ts`）；要求目标平台集合精确匹配，全部平台先通过 `variantInputSchema` 与硬上限预校验后才调用新增领域函数 `saveGeneratedVariantWithSpecCheck`/`saveGeneratedVariant` 写入（已有平台 `batch+1`，新平台 `batch=1`）；任何失败不破坏旧版本。`updateVariantWithLearning`/`selectVariantTitleWithLearning` 复用 `saveVariantWithSpecCheck` 并调用编辑学习。
   - `compliance.ts`：先复用规则检查，AI 建议为可选辅助（Zod 校验最多 8 条）；模型缺失/失败/畸形时返回规则结果与 `status="fallback"` 中文错误，始终带规则免责声明与 AI 辅助声明（不是法律意见、不承诺不被处置）。
   - `weekly-report.ts`：复用 `lib/report` 新增 `prepareWeeklyReport` 只读确定性构建；模型生成叙述与 1–5 条下周建议（Zod 校验）；无流量数据时若输出包含具体流量数字判为不合规并降级；成功时追加 Markdown 章节/写入 summary 并保存 `generation_method=agent`；模型失败/校验失败不落库，返回确定性周报（`fallback: true`）与明确中文错误。
   - `review.ts`（票 24）：`generateProjectReviewAdviceWithAi(projectId)` 复用 `lib/review` 的 `getProjectReview` 确定性结果；无数据不调用模型直接返回降级提示且不落库；`generateObject` + `projectReviewAdviceSchema`（叙述 ≤2000 字、1–5 条建议每条 ≤300 字）；无流量数据时若输出包含具体流量数字（复用 `containsFabricatedTrafficNumbers`）拒绝并降级；失败/畸形不落库，成功按项目 upsert `project_review_advice` 并返回带 `aiAdvice` 的复盘。
   - `availability.ts`：服务端检查公开模型配置有效性与 Worker 心跳（`getWorkerAvailability`），供平台版本页/项目页/周报页/复盘区禁用 AI 按钮并显示中文提示；未导出到 `index.ts`。
   - `errors.ts`：`WorkbenchAiError`、`AiCallOptions`、脱敏中文错误映射。测试：`workbench-ai.test.ts`、`tools/business-tools.test.ts`、`e2e/e2e-workbench.spec.ts`；领域层 `saveGeneratedVariant`、`saveGeneratedVariantWithSpecCheck`、`prepareWeeklyReport`/`saveWeeklyReport`、`ai-schemas.ts` 不含 Agent/AI 依赖。

## 5. 模块与票据对应

| 模块 | 票据 |
|---|---|
| `lib/db` | 03 SQLite 切换 |
| `lib/content` + `lib/assets` | 04 版本/素材/发布包、05 检查、15 AI 适配 schema/批次写入 |
| `lib/publish`（日历/回执/库存/发布辅助） | 06 日历回执、09 发布辅助/回执识别、15 工具 |
| `lib/traffic` + `lib/report` + `components/dashboard` | 08 仪表盘/周报、15 AI 周报 |
| `connector/` + `lib/connector` + 连接器 API/设置页 | 07 本地创作浏览器连接器、09 发布预填 |
| `lib/ai` | 10 模型提供方与设置 |
| `lib/agent`（runtime、worker、tools、permissions、approvals） | 11 Runtime/Worker（已完成）、12 权限与审批（已完成）、15 业务工具（已完成） |
| `lib/workbench-ai` + 版本页/周报页 AI 入口 | 15 AI 改编/合规建议/增强周报与降级（已完成） |
| `app/projects/[id]` + `components/agent` | 13 侧边栏与对话（已完成） |
| `lib/memory` | 14 长期记忆与偏好（已完成） |
| `lib/skills` + `lib/mcp` | 16 技能与 MCP（已完成） |
| `lib/research` + `app/(main)/research` + `components/research` | 22 选题研究与灵感池（已完成） |
| `lib/comments` + `app/(main)/comments` + `components/comments` + 连接器评论同步 | 23 评论只读同步与洞察（已完成） |
| `lib/review` + `components/review` + `workbench-ai/review.ts` + 项目页内容复盘 | 24 单篇内容复盘闭环（已完成） |
| `app/(main)` 路由组/布局、`components/layout`、`src/test/database.ts`、`lib/db/errors.ts`、研究 UI 拆分 | 25 代码审查与目录结构优化（已完成） |
| `app-shell.tsx`、`section-tabs.tsx`、`page-header.tsx`、`demo-badge.tsx`、`/data`、`/agent`、`/hot`、`/hot/news`、`/settings` 总览、`components/dashboard` 演示数据、`components/hot` | 26 UI 信息架构重构（已完成） |
| `lib/shared/demo-mode.ts`、`components/layout/pending-panel.tsx`、`/data`、`/hot`、`/hot/news` 环境切换 | 27 演示区仅开发模式展示、生产待接入（已完成） |
| `src/app/globals.css`、`components/ui/*`、`components/layout/*` 与全站类名归一化 | 28 按 Apple Design Skill 统一全站视觉样式（已完成） |
| `lib/observability` + `app/xray` + `components/xray` + `lib/agent/approval-trace.ts` | 17 可观测与成本（已完成） |
| `lib/eval` + `evals/cases/` + `scripts/run-eval.ts` | 18 评测框架与 Golden Cases（已完成） |
| `lib/data` | 19 本地数据导出与清空（已完成） |
| `Dockerfile`、`compose.yaml`、`.dockerignore`、`docker/entrypoint.sh`、`src/lib/db/migrations.ts`、`src/app/api/health`、`.github/workflows/ci.yml` | 20 开源部署与 CI（已完成） |
| `docs/career/` | 21 求职材料（架构讲解、Claim–Evidence、面试问答、演示脚本、简历三版） |

## 6. 当前已落地（票 01–28）

- `src/app`（主页面在 `(main)/` 路由组：`/` 重定向到数据大屏 `/data`、workspace、calendar、comments、agent、hot、hot/news、reports、research、settings 总览与 6 个设置子页，共享 `(main)/layout.tsx` 的 `AppShell`；`projects/*` 共用 `projects/layout.tsx` 的 `AppShell`；单用户免登录）、`src/components`（layout、projects、content、publish、connector、dashboard、hot、data、reports、settings、agent、memory、skills、data-sources、research、comments、ui）、`src/test/database.ts`。
- `src/lib/db`（SQLite + Drizzle + 迁移 + 备份脚本）、`src/lib/projects`、`src/lib/shared`（含 `time.ts` 本地时区解析/UTC 转换）。
- `src/lib/content`（平台版本、素材/发布包、规则规格与合规检查）、`src/lib/assets`、`src/lib/publish`（排期/日历边界、回执、库存状态、站内提醒、发布辅助 A 视图与核对清单 `assist.ts`、平台发布入口配置 `platform-config.ts`、预填编排/回执匹配窗口 `prefill.ts`；数据不依赖 Agent）。
- `src/lib/connector`（共享类型、配对/令牌、ingest 校验与幂等落库、连接器 HTTP client（含预填/回执检测/评论同步 `requestConnectorSyncComments`）、回执回写服务 `receipt.ts`、回环校验）与 `/api/connector/pair`、`/api/connector/ingest`、`/api/connector/receipt`、`/api/connector/comments`、`/settings/connections`、`src/app/actions/connector.ts`、`src/components/connector`。
- `connector/`：独立进程入口 `connector/index.ts`、CLI/风险确认、连接器本地状态文件与单实例锁、`browser.ts`（系统 Edge/Chrome 可见窗口持久 profile + 文档导航白名单）、`adapters/common/`（配置 schema、公共流程、归一化、错误分类、预填 `prefill.ts`、回执匹配 `receipt-match.ts`、评论只读分页 `comments.ts`、夹具测试）、`adapters/<platform>/adapter.config.json` + 保存的 HTML 夹具（同步页、评论页与发布页）、`sync-comments.ts`、调度器与同步编排、`POST /sync-comments`；`connector_sync_batches` 与 `traffic_records` 迁移 `drizzle/0004_known_absorbing_man.sql`，评论三表迁移 `drizzle/0014_comments_readonly_sync.sql`。说明见 `docs/connector.md`。
- `src/lib/traffic`（统一去重键 `keys.ts`、截点汇总 `summary.ts`、CSV 解析/列映射 `csv.ts`、CSV 批次与演示数据 `service.ts`；CSV 批次复用 `connector_sync_batches` 并标记 `adapter_version=csv-import`）与 `src/lib/report`（`weekly-report.ts` 确定性周报纯函数、`service.ts` 落库与查询）；`weekly_reports` 迁移 `drizzle/0005_nice_alex_wilder.sql`。
- 首页仪表盘 `/`：流量汇总卡片（总计与 4 平台，标注来源/数据时间，7/30 天趋势与空状态）、按平台内容/排期、近 7/30 天发布队列与即将到期提醒、最近内容；数据源状态与「高级 / 兜底导入」在 `/settings/data`（连接器立即同步、失败保留旧数据提示、CSV 导入预览/错误行/批次清除、演示数据）；`/reports` 生成/复制/导出 Markdown 周报（`/api/reports/[reportId]/markdown`）与历史列表。
- 发布能力：`/calendar` 月/周视图与新建/改期/删除排期，项目页按平台加入日历并维护回执，`/workspace` 展示逾期/24 小时内提醒与「标记已发布」快捷入口；项目状态独立于平台回执。
- 发布辅助（票 09）：项目详情页「发布辅助」卡片按已初始化平台版本展示。**辅助 A**：配置化「去发布」入口（缺失/非法回退平台主页）、按字段顺序的复制引导与「已复制」勾选、发布前核对清单（按 `publish_checklists` 表持久化，迁移 `drizzle/0007_volatile_purple_man.sql`，可重置）。**辅助 B**：点击「打开发布页并预填」经 `src/lib/publish/prefill.ts` 复用票 05 规则阻断硬错误并检查连接器风险确认/配对/令牌，调用连接器 `POST /prefill`（只 `fill`/`setInputFiles`，绝不点击/提交）；逐字段结果、需手动项、适配器版本与 `verifiedAt` 展示，失败回退辅助 A；「检测发布结果」调用连接器 `POST /detect-receipt`，唯一命中时连接器带令牌调用工作台 `POST /api/connector/receipt` 写入 `publish_receipts`（来源 `connector`，幂等，可手动改回 `manual`），未命中/歧义不写。
- `src/lib/ai`（票 10）：`config.ts`（环境变量解析、公开配置、`ModelConfigError`）、`errors.ts`（`AiError` 分类、中文标签、脱敏）、`runtime.ts`（pi-ai 1.12.0：`openai-compatible` 经 `createProvider + openAICompletionsApi`，`fake` 经 `fauxProvider`；`model`/`streamFn`/`stream`/`complete`、用量结构 `AiUsage`、流出口脱敏与超时/取消收口）、`structured.ts`（`generateObject` + `parseModelJson`）、`connection.ts`（`testModelConnection`）、`index.ts`（barrel）及边界/契约测试；`src/app/(main)/settings/model/page.tsx`、`src/components/settings/`（模型配置摘要 + 客户端测试按钮）、`src/app/actions/model.ts`（唯一引入 `lib/ai` 的 Server Action）、`e2e/model-settings.spec.ts`；`SiteHeader` 新增「模型设置」。非 Agent 模块与客户端组件不引用 `lib/ai`/pi 包（`src/lib/ai/boundary.test.ts` 守护）。
- `src/lib/agent` 与 Worker（票 11/12）：`types.ts`、`config.ts`、`db-tx.ts`、`state.ts`（运行/工具/审批状态机）、`fencing.ts`（租约校验、fencing 事务、心跳）、`events.ts`（只追加事件与 `(run_id, seq)` 唯一）、`prompt-plan.ts`、`store.ts`（创建运行、恢复回收、认领、fencing 写工具调用/用量/检查点）、`worker.ts`（pi-agent-core `Agent` 循环、权限判定与审批暂停/恢复、预算/超时/无进展保护、优雅停机重入队）、`permissions.ts`（Explore/Ask/Auto × 风险矩阵）、`canonical.ts`（规范化 JSON 与稳定性序列化）、`approvals.ts`（审批快照/状态条件迁移、批准/拒绝/取消、查询视图、Worker dispatch/完成 fencing 写）、`tools/registry.ts`（Zod 校验、统一错误结构、工具定义指纹、`executeRegistered`）与 `tools/get-project-summary.ts`（`get_project_summary` 只读工具）、`index.ts`；SQLite 新表 `agent_runs`、`agent_jobs`（状态 `queued/running/waiting/done`）、`agent_run_events`、`tool_calls`、`usage_ledger`（迁移 `drizzle/0008_grey_gamma_corps.sql`）与 `approvals`（迁移 `drizzle/0009_omniscient_the_santerians.sql`，`tool_call_id` 唯一外键、外键按运行级联、事件与幂等键唯一）；接口 `POST /api/runs`（支持可选 `permissionMode`）、`GET /api/runs/[id]`、`POST /api/runs/[id]/approvals/[approvalId]/approve`、`POST /api/runs/[id]/approvals/[approvalId]/reject`、`POST /api/runs/[id]/cancel` 与 `GET /api/runs/[id]/events` SSE；独立入口 `src/worker.ts`（`npm run worker`，`tsx@4.23.16`；`src/package.json` 仅含 `"type":"module"` 保证 ESM 加载 pi 包）；依赖新增 `@earendil-works/pi-agent-core@1.12.0`。测试覆盖临时 SQLite + 假模型 + 可控时钟与租约接管（`src/lib/agent/*.test.ts`）。
- 项目页 Agent 侧边栏（票 13）：`src/lib/agent/chat.ts`（`getProjectChatState` 从 `agent_runs`/`agent_run_events` 投影最近 50 个运行的消息、工具步骤、审批与 `lastEventSeq`，无 `writing_messages`，并返回公开模型摘要与 Worker 可用性）、`src/lib/projects/chat-view.ts`（纯类型与事件 reducer/中文标签，无 agent/ai 依赖）、`src/lib/agent/worker-heartbeat.ts` 与 `src/worker.ts`（`agent_workers` 心跳表，30 秒过期判断；迁移 `drizzle/0010_nebulous_rocket_raccoon.sql`）、`src/lib/agent/tools/save-master-draft.ts`（`save_master_draft`，`write` 风险，仅当前运行上下文项目，调用 `src/lib/projects/service.ts` 的 `updateProjectMasterDraft`；PromptPlan 规则要求写/改母稿调用它，未收到成功结果不得声称已保存）、`src/components/agent/agent-sidebar.tsx`（项目页右侧约 390px 粘性侧边栏/手机可折叠、SSE 流式/重连/`seq` 去重、审批卡片、Explore/Ask/Auto、停止运行、错误重试/重新检测、模型配置/Worker 不可用中文降级）、`GET /api/projects/[projectId]/chat`（`Cache-Control: no-store`，不存在 404）；项目页 `force-dynamic` 且不 import `lib/agent`/`lib/ai`；`src/lib/ai/fake-scripts.ts` 提供测试专用 `FAKE_MODEL_SCRIPT=e2e-writing` 确定性假模型脚本（未设置保持原 fake 行为）；取消运行扩展到 `queued`；`tool.completed` 事件补向后兼容的 `error_message`。测试：`chat-view.test.ts`、`chat.test.ts`、`worker-heartbeat.test.ts`、`tools.test.ts`、`runtime.test.ts` 与 `e2e/agent-sidebar.spec.ts`（自行启动 fake + `e2e-writing` Worker 子进程；其余 E2E 无 Worker 通过）。
- 分层长期记忆与风格偏好（票 14）：迁移 `drizzle/0011_green_scalphunter.sql` 新增 `style_preferences`（固定单行默认值 + revision CAS）、`memory_entries`、`memory_versions`（动作/快照/唯一幂等键）与 `memory_fts`（FTS5 trigram 虚拟表，应用层写事务内同步）；`src/lib/memory/` 提供 `preferences.ts`（偏好读取与 CAS 更新）、`entries.ts`（严格 Zod 校验、服务端 provenance 封装、revision CAS、幂等重放/冲突、软删除 tombstone、版本历史、列表/来源与运行辅助）、`search.ts`（显式偏好恒返回、scope/kind/过期/软删除过滤、FTS5/LIKE 回退、综合评分、Top K/字符预算、可选 embedding 加权）、`prompt-injection.ts`、`embeddings.ts`（`EmbeddingProvider` + 确定性假实现 + 余弦相似度，默认关闭）、`edit-learning.ts`（平台版本保存后按字段变化生成 `edit_learning` 记忆）、`auto-extract.ts`（最终文本证据校验、敏感/闲聊/猜测过滤、去重与偏好冲突跳过、最多 3 条、`auto_extracted` 写入、事件与用量）、`labels.ts` 与 `index.ts`；`src/lib/agent/tools/memory.ts` 注册 5 个记忆工具（`update_style_preferences` 声明 `alwaysRequiresApproval`）；`src/worker.ts` 在 run completed 后调用自动抽取（保持 `runWorkerOnce` 纯运行时语义）；`/settings/memory` 管理页与客户端表单、`src/app/actions/memory.ts`、`SiteHeader`「记忆」、项目页「已记住」撤销区块；`saveVariantAction` 保存后调用编辑学习。测试：`src/lib/memory/memory.test.ts`、`memory-agent.test.ts`、`auto-extract.test.ts`、`e2e/memory-settings.spec.ts` 与 `lib/memory` 生产代码边界守护。
- `scripts/db/`、`e2e/`（启动前 `reset-db.mjs` 清空 E2E 库，`fake-connector.mjs` 假连接器驱动连接器与发布辅助 E2E）、`drizzle/`、`docs/adr/0002-sqlite-and-durable-agent-runtime.md`、`docs/adr/0003-single-user-local-no-auth.md`、`docs/adr/0004-non-agent-first-and-agent-decoupling.md`、`docs/adr/0005-agent-runtime-pi-agent-core-vs-pi-durable.md`、`docs/connector.md`、`docs/rules.md`、`docs/design-system.md`、`docs/status.md`（功能状态清单）、`docs/development-workflow.md`（开发/交接流程）、`README.md`。
- Agent 业务工具与 AI 增强（票 15）：`src/lib/content/ai-schemas.ts`（平台版本/合规建议/周报叙述 Zod schema 与合规声明常量）；`src/lib/content/service.ts` 新增 `saveGeneratedVariant`（批次递增写入，原手动 `saveVariant` 行为不变）、`src/lib/content/rules/service.ts` 新增 `saveGeneratedVariantWithSpecCheck`；`src/lib/report/service.ts` 拆分 `prepareWeeklyReport`（只读确定性构建）与 `saveWeeklyReport`（指定生成方式落库，原 `generateWeeklyReport` 保持 manual/兼容）；`src/lib/workbench-ai/{variants,compliance,weekly-report,errors,availability,index}.ts`（AI 适配/合规/周报编排、预校验、无数据防编造、降级与可用性）；`src/lib/agent/tools/{helpers,content,publish,report}.ts` 与 `index.ts` 注册 14 个业务工具（`generate_platform_variants`、`regenerate_platform_variant`、`update_variant`、`select_title`、`build_publish_pack`、`list_project_assets`、`check_platform_spec`、`check_compliance`、`schedule_publish`、`update_publish_receipt`、`update_project_status`、`list_schedule`、`get_traffic_summary`、`generate_weekly_report`；共 21 工具，显式风险级别，项目上下文校验与真实项目存在性，工具错误统一映射，`update_publish_receipt` 拒绝 `source` 字段并固定 manual，`list_project_assets` 不返回 `storagePath`）；`src/lib/projects/chat-view.ts` 工具中文标签与 `src/lib/agent/prompt-plan.ts` 业务工具使用规则；`src/lib/ai/fake-scripts.ts` 新增 `FAKE_MODEL_SCRIPT=e2e-workbench`（结构化输出 + 对话工具调用）与 `runtime.ts` 支持；`src/app/actions/content.ts`（`generateVariantsAction`、`aiComplianceAction`）与 `src/app/actions/reports.ts`（`generateEnhancedWeeklyReportAction`）；`src/components/content/ai-variant-actions.tsx`、`src/components/reports/enhanced-report-button.tsx`、项目页/平台版本页/周报页 AI 入口与不可用禁用中文提示（`getWorkbenchAiAvailability` 检查模型配置与 Worker 心跳），原 04–09 手动路径未改；无新数据库迁移。测试：`src/lib/workbench-ai/workbench-ai.test.ts`、`src/lib/agent/tools/business-tools.test.ts`、`src/lib/ai/boundary.test.ts`（新增 `lib/workbench-ai` 与客户端约束）、`e2e/e2e-workbench.spec.ts`（自启 fake + `e2e-workbench` Worker 覆盖侧边栏审批适配 4 平台→编辑/切换/重生成→检查/合规→排期/回执→AI 增强周报并刷新保留）；`playwright.config.ts` webServer 环境设置 `MODEL_PROVIDER=fake`/`FAKE_MODEL_SCRIPT=e2e-workbench`（不启动 Worker，04–09 手动 E2E 继续通过）。
- 声明式技能与外部数据源（票 16）：迁移 `drizzle/0012_mean_zarda.sql` 新增 `skills`、`skill_versions`、`data_sources`、`mcp_tool_grants`、`mcp_call_records`、`external_actions`；`src/lib/skills/`（`parse.ts` frontmatter + Zod 校验、`service.ts` 幂等内置同步/自定义版本 CAS/场景与平台匹配、`labels.ts`、`types.ts`、`index.ts`）与仓库根 `skills/*.md` 5 个内置技能；`/settings/skills`、`src/components/skills/skill-forms.tsx`、`src/app/actions/skills.ts`；`src/lib/mcp/`（`config.ts` 配置校验与密钥脱敏、`schemas.ts` 工具 inputSchema 转 Zod、`client.ts` 官方 SDK stdio 客户端与超时/截断、`policy.ts` 能力建议与限流、`service.ts` 数据源 CRUD/测试连接/授权/只读审计调用/待执行任务状态机、`labels.ts`、`types.ts`、`index.ts`）；`/settings/data-sources`、`src/components/data-sources/data-source-forms.tsx`、`src/app/actions/data-sources.ts`；`src/lib/agent/tools/mcp.ts` 动态工具注册（只读 `external_read`；写/发布 `external` + `proposalOnly` 仅创建 `external_actions`，幂等键 `runId:toolCallId`、参数哈希、24h 过期）；人工确认在 `/settings/data-sources` 条件更新 `pending→executing` 后经 MCP 执行一次，成功 `executed`、MCP 错误 `failed`、异常/超时 `uncertain` 不重试，拒绝 `rejected`；限流持久化于 `mcp_call_records`（默认公开 60 次/分钟、账号 20 次/分钟，可由 `MCP_*` 环境变量覆盖），MCP 子进程仅继承 SDK 安全默认环境与配置 env；`scripts/mcp-fixture-server.mjs` 测试夹具与 `e2e/skills-data-sources.spec.ts`。测试：`src/lib/skills/skills.test.ts`、`src/lib/mcp/mcp.test.ts`、`src/lib/mcp/mcp-agent.test.ts`、`src/lib/agent/permissions.test.ts`、`src/lib/ai/boundary.test.ts`（`lib/skills`/`lib/mcp` 非 Agent 边界）。
- 选题研究与灵感池（票 22）：迁移 `drizzle/0013_overrated_violations.sql` 新增 `research_tracks`（名称唯一、关键词/目标平台 JSON）与 `inspiration_items`（来源链接唯一、来源/类型/状态、可选赛道与项目关联、元数据 JSON）；`src/lib/research/`（`config.ts` 搜索配置与状态、`provider.ts` fake/tavily/brave 搜索与同赛道查询、`public-work.ts` SSRF 防护/逐跳重定向/512KB 与 HTML 限制/元数据提取、`service.ts` 赛道与灵感池 CRUD/去重/状态/转项目事务、`errors.ts`、`labels.ts`、`types.ts`、`index.ts`）；`src/app/actions/research.ts`、`/research` 页面（Provider 状态、赛道管理、自由/按赛道发现、公开链接解析、手动添加、灵感池筛选/精选/归档/删除/转项目）、`src/components/research/`（票 25 拆分为 `form-controls`、`track-form`、`discovery-panel`、`inspiration-forms`、`inspiration-item-card`）、顶栏「选题研究」入口；Agent 工具 `list_inspiration_items`（read）、`search_topic_leads` / `parse_public_work_link`（external_read）、`save_inspiration_item`（write，服务端固定 `sourceType=agent` 且严格拒绝载荷来源字段），PromptPlan 声明搜索/解析内容为不可信外部参考；`RESEARCH_*` 环境变量与测试专用 `RESEARCH_PUBLIC_FETCH_MODE=fake`。搜索仅返回公开线索，不抓取平台原生热榜或互动数据，公开链接仅解析用户提交的公开 HTML 元数据。测试：`src/lib/research/research.test.ts`、`src/lib/agent/tools/research-agent.test.ts`、`e2e/research-inspiration.spec.ts`。
- 代码审查与目录结构优化（票 25）：主页面迁入 `src/app/(main)/` 路由组并由共享 `layout.tsx` 渲染顶栏，URL 保持不变；`SiteHeader` 移至 `src/components/layout/site-header.tsx`，导航配置与激活态解析拆为纯函数 `nav.ts`（`resolveActiveNav`，新增 `nav.test.ts`）；共享测试库 `src/test/database.ts`（`setupTestDatabase`/`TestDatabase`）替换原 `lib/agent/test-helpers.ts`，非 Agent 测试不再依赖 `lib/agent`；`isHttpUrl` 统一复用 `lib/shared/links.ts`，SQLite 唯一约束判断收敛到 `lib/db/errors.ts`（mcp/skills/research service 复用）；`components/research/` 拆为 `form-controls.tsx`、`track-form.tsx`、`discovery-panel.tsx`、`inspiration-forms.tsx`、`inspiration-item-card.tsx`，`/research` 页面只负责数据读取与页面编排。未改变 schema、权限、安全边界与 E2E testid；三处边界测试的页面路径同步到 `(main)`。测试：`src/components/layout/nav.test.ts`；全量 Vitest 72 文件 450 测试通过；Playwright 25 E2E 通过。大型 Agent/MCP 服务文件保留现状，后续按用例拆分。
- UI 信息架构重构（票 26，仅 UI、无 schema/迁移/Server Action/API/业务变更）：`src/components/layout/app-shell.tsx`（桌面左侧 232px 玻璃侧栏、手机顶部栏 + 底部胶囊主导航，四主菜单：发布 `/workspace`、数据 `/data`、Agent 对话 `/agent`、热点 `/hot`，设置中心 `/settings` 独立入口）、`section-tabs.tsx`、`page-header.tsx`、`demo-badge.tsx`；`nav.ts` 重写为四主菜单与 `PUBLISH_TABS`/`DATA_TABS`/`HOT_TABS`/`SETTINGS_TABS` 及 `resolveActiveNav`；`site-header.tsx` 移除；`projects/layout.tsx` 复用全局壳。`/data` 数据大屏：`components/dashboard/demo-data.ts`（确定性 fixture，锚点 2026-12-29、61 点序列；粉丝增长/平台分布/画像/Top 内容/运营提示）与 `demo-overview.tsx`、`demo-fan-chart.tsx`（SVG 单序列折线，指针/键盘提示与数据表）、`sparkline.tsx`，逐块标注「演示数据」；下方继续使用真实 `getDashboardTraffic`、`DashboardTraffic`（区间链接改 `/data?range=`，旧 testid 保留）、`DashboardPlatforms`、`DashboardQueue`。热点：`components/hot/demo-hot-data.ts`、`hot-board.tsx`（16 条跨 6 平台、平台筛选）、`news-board.tsx`（8 条行业新闻、分类筛选），`/hot` 与 `/hot/news` 标注演示/非实时。Agent：`/agent` 读取项目列表，复用 `AgentSidebar`（新增 `variant: "sidebar" | "page"`；项目详情与侧边栏分栏断点由 `lg` 调整为 `xl`），不新增/修改 API。设置中心：`/settings` 总览真实读取连接器/模型/MCP/技能等状态摘要，6 个设置页头部下方加入统一 `SETTINGS_TABS` 子导航（保留既有链接名称与 `aria-current`）。`/workspace` 增加真实统计与卡片布局，`/calendar`、`/reports`、`/research` 头部接入页头与二级导航，业务与 testid 不变。测试：`src/components/layout/nav.test.ts`、`src/components/dashboard/demo-data.test.ts`、`e2e/ui-shell.spec.ts`，并调整 `projects`/`dashboard-report`/`calendar`/`research-inspiration` 受根路径与导航影响的断言；2026-12-29 全量门禁通过（Vitest 73 文件 464 测试、Playwright 27 项）。
- 演示区环境边界（票 27）：`src/lib/shared/demo-mode.ts` 的 `isDemoSectionsEnabled()` 以 `process.env.NODE_ENV !== "production"` 判断；`/data` 顶部演示概览、`/hot` 热榜、`/hot/news` 行业新闻仅在开发/测试模式渲染演示数据与标识，生产构建/启动时改为 `PendingPanel`（`src/components/layout/pending-panel.tsx`，含 `PendingBadge` 与待接入项列表）且不调用演示数据函数或渲染演示条目，页头徽标/说明同步切换。真实流量汇总/平台排期/发布队列、`getDashboardTraffic` 与票 08 `/settings/data` 演示流量兜底不变，无 schema/迁移/API/业务改动。测试：`src/lib/shared/demo-mode.test.ts`、`src/components/layout/pending-panel.test.ts`；生产模式以 `npm run start` 冒烟验证三页均为待接入（Vitest 75 文件 468 测试、Playwright 27 项）。
- Apple Design Skill 样式校准（票 28，仅样式层、无 schema/迁移/Server Action/API/业务变更）：`src/app/globals.css` 对齐 `apple-design-skill` Web tokens 与 HIG —— 浅色画布 `#f2f2f7`/纯黑主文字、`--color-brand-fill`（`#0071ec`/`#0974df`）主按钮、状态/品牌文字按实际表面与 tinted 底重算（浅/深色全部文字组合 ≥4.5:1）；深色 Token 改为 CSS 原生 `@media (prefers-color-scheme: dark)`（不依赖 `.dark` 类或 JS，不提供应用内切换）；`prefers-reduced-transparency: reduce` 回退不透明表面、`prefers-contrast: more` 增强次要文字/分隔线、保留 `prefers-reduced-motion`；`.glass-surface`/`.glass-surface-strong` 使用 0.5px 边框 + 1px 顶部高光 + 24px blur/180% saturate（先写 `-webkit-` 再写标准属性以保留编译后的 `backdrop-filter`），仅用于侧栏/移动顶栏/移动底栏/浮层/工具提示；共享组件按 web-build 规格调整：`Button`（14px 圆角、semibold、实色主按钮、`touch-hit` 触控最小 44px）、`SectionTabs`/时间范围/平台切换/日历视图（Apple 分段控件 track/selected 滑块与扩展命中区）、`Input`/`Textarea`（44px 高、`--color-fill-2` 底、`--color-placeholder`）、`Card`（22px 圆角、16px 内边距）、`Alert`（去内容层 backdrop blur）、`AppShell`（侧栏行 ≥44px/10px 圆角、移动底栏 28px 圆角/4px padding、44px 设置按钮）、`PageHeader`（28/34 手机、34/41 桌面）；全站类名归一化圆角 10/14/22/pill、移除减弱对比度的文字透明度与旧焦点 ring、改用未分层全局 3px 焦点环（输入 2px）；`docs/design-system.md` 同步并记录对比度数值。
- 评论只读同步与洞察（票 23）：迁移 `drizzle/0014_comments_readonly_sync.sql` 新增 `connector_comment_batches`（同步批次，独立于流量批次）、`connector_comments`（`comment_key=platform:commentId` 唯一、最小字段、可选关联项目、原始 JSON 可空）与 `comment_insights`（来源范围/规则版本/结构化洞察/时间戳）；`src/lib/comments/`（`types/errors/validation/service/insights/ingest`）规则 `rules-v1` 按优先级 异议 > 需求 > 提问 分类并聚合为高频问题/反对意见/用户需求/可转选题，每次成功同步自动保存快照且可手动重新生成；按平台 + 作品外部 ID 复用 `publish_receipts` 唯一匹配关联项目；评论以 `comment_key` upsert（跨批次不重复、失败批次不改动评论）；转为灵感写入 `inspiration_items`（`sourceType=comment_insight`、`kind=topic`，服务端按 `insightKey` 重算并拒绝重复转换）；`POST /api/connector/comments`（Bearer + 回环 Host + 批次幂等 + 字段/长度校验）、`/comments` 页面与 `src/components/comments/`（同步状态与按钮、四类洞察、评论列表平台/关键词筛选、单条删除/清空全部，外部评论标注不可信参考）、`src/app/actions/comments.ts`；连接器 4 平台 `comments` 配置与 `fetchOwnComments` 只读分页（确认风控/登录/结构/列表或空态，无法确认按保守失败不发送数据，仅沿允许域名下一页链接且受 `maxPages`/`maxComments` 上限保护），`POST /sync-comments` 与 `connector/sync-comments.ts`，不通知定时调度器；Agent 只读工具 `list_recent_comments`、`summarize_comments`（截断、标记 `untrusted: true`、不提供回复/点赞/私信/删除工具，共 27 工具），PromptPlan 增加不可信评论规则；`src/lib/ai/boundary.test.ts` 守护 `lib/comments` 非 Agent 边界。测试：`connector/adapters/common/config.test.ts`、`adapter.test.ts`、`connector/sync-comments.test.ts`、`connector/{runtime,server,workbench-client}.test.ts`、`src/lib/comments/comments.test.ts`、`src/lib/connector/api.test.ts`、`src/lib/agent/tools/comments-agent.test.ts`、`e2e/data-comments.spec.ts`。
- 单篇内容复盘闭环（票 24）：迁移 `drizzle/0015_melted_thena.sql` 新增 `project_review_advice`（项目唯一外键级联、叙述、建议 JSON、模型名、生成时间）；`src/lib/review/`（`types.ts`、`build.ts` 纯聚合/建议 `review-rules-v1`、`service.ts` 读取并调用既有服务、`index.ts`，不依赖 Agent/AI）；复用 `lib/publish` 排期/回执、`lib/content` 版本与 `checkVariant` 检查摘要、`lib/traffic/service.ts` 新增的 `getProjectTrafficSummary`（复用 `summarizeTraffic`）、`lib/comments` 新增按 `contentProjectId` 过滤的评论与 `buildCommentInsights`、`lib/research` 新增按 `projectId` 过滤的来源灵感；未同步流量平台 `traffic: null` 并显示「未同步流量数据（不按 0 计）」，无数据时 `hasAnyData=false` 且不生成建议；确定性建议覆盖缺平台版本、规格/合规风险、缺回执、零播放/无互动、复用项目内互动最高平台、评论高频问题/异议/需求、草稿状态与归档提示；`src/lib/workbench-ai/review.ts` 的 `generateProjectReviewAdviceWithAi` 与 `projectReviewAdviceSchema`、`src/app/actions/review.ts` 的 `generateProjectReviewAdviceAction`；项目页「内容复盘」区块（`src/components/review/project-review-section.tsx` + `project-review-ai-button.tsx`，摘要、平台概览、确定性建议、灵感来源、数据来源与时间、AI 建议与不可用提示）；Agent 只读工具 `get_project_review`（`src/lib/agent/tools/review.ts`，仅当前上下文项目，结果截断并附参考提示；PromptPlan 增加复盘仅作参考规则，内置工具共 28 个），`src/lib/ai/boundary.test.ts` 守护 `lib/review`。测试：`src/lib/review/review.test.ts`、`src/lib/workbench-ai/review.test.ts`、`src/lib/agent/tools/review-agent.test.ts`、`e2e/project-review.spec.ts`。
- 可观测性 `/xray` 与成本账本（票 17）：迁移 `drizzle/0016_safe_starfox.sql` 为 `usage_ledger` 增加 `cost_status`（`priced/unpriced`）、`admission_wait_ms`、`provider_latency_ms`，`cost_micros` 可空，旧记录迁移为未定价（`NULL, 'unpriced', 0, 0`）；`agent_runs.cost_micros` 只累计已定价成本，token 照常累计；`usage.recorded` 事件载荷增加 `cost_status`/`cost_micros`/两项延迟。`src/lib/observability/`：`redact.ts`（Authorization/Cookie/API Key/Bearer/`sk-`/密码/JSON 形式 Cookie 脱敏与环境密钥收集）、`logger.ts`（单行 JSON `{ts,level,event,...}`、固定字段白名单、脱敏截断 160、`silentLogger`）、`pricing.ts`（微美元/百万 token 单价，默认冻结表 `DEFAULT_MODEL_PRICES` 为空，`MODEL_PRICE_INPUT_PER_MTOK_MICROS`/`MODEL_PRICE_OUTPUT_PER_MTOK_MICROS` 覆盖当前模型，缺失/非法即 `unpriced` 且 `cost_micros=null`，`formatMicrosUsd(null)` 显示「未定价」）、`budget.ts`（`AGENT_DAILY_TOKEN_BUDGET`/`AGENT_TOTAL_TOKEN_BUDGET`/`AGENT_DAILY_COST_BUDGET_MICROS`/`AGENT_TOTAL_COST_BUDGET_MICROS`，日按 Asia/Shanghai 自然日，token 按全部调用累计、成本只累计 `priced`，存在未定价调用时提示）、`trace-exporter.ts`（`TraceExporter` + 默认 no-op；`OBSERVABILITY_EXPORT=otel|langfuse` 且配置齐全才启用，否则零网络；span 名/状态/属性白名单、SHA-256 截断标识、未知值 `unknown`、`cost_status` 仅 `priced/unpriced/none`；`OBSERVABILITY_SAMPLE_RATE` 按 `SHA-256(run_id + ":" + span 名)` 稳定采样，错误与 `approval*` 始终导出；AbortController 超时与后台派发，失败仅写不含敏感信息的 `trace_export_failed` 告警；OTel JSON `resourceSpans` 与 Langfuse `span-create` 载荷）、`xray.ts`（`parsePromptPlan`/`buildTimeline`/`listXrayRuns`/`getXrayRunDetail`、`redactUnknown` 敏感对象键替换 `[已隐藏]`、取消运行显示「运行已取消」/`cancelled`）、`display.ts`（300 字截断、耗时/token/成本格式化、Asia/Shanghai 时间）。`src/lib/agent/store.ts` `createAgentRun` 预算超限抛 `AgentRunCreationError("budget_exceeded")`（`POST /api/runs` 返回 429）；Worker `prepareRequest` 准入前复查预算，包装 `streamFn` 分别记录准入等待（`prepareRequest` 通过后到实际调用 `streamFn`）与提供方耗时（调用到 `stream.result()` 结束），`message_end` 定价并写账本/事件/日志/span；Worker/审批申请与恢复/模型调用/工具调用/失败/运行结果写结构化日志与 `run`/`run.error`/`model.call`/`tool.call`/`approval.request`/`approval.completed` span；`src/worker.ts` 输出 JSON 生命周期事件并在退出前 flush 导出器；审批 API 经 `src/lib/agent/approval-trace.ts` 发 `approval.decision` span；`/xray` 列表页（预算面板、状态/项目筛选、运行成本与未定价调用数）与 `/xray/[runId]` 详情页（头部延迟拆分/token/成本/模型汇总、时间线、审批记录、用量与每次模型调用两项延迟、PromptPlan 快照与最近消息，文本 300 字截断可展开），`/agent` 页头与侧边栏每个运行提供「运行观测」入口；390px 无横向溢出。`.env.example` 补充票 17 变量说明。测试：`src/lib/observability/{redact-logger,pricing,budget,trace-exporter,xray}.test.ts`、`src/lib/agent/{worker-observability,approval-trace}.test.ts`、`e2e/xray.spec.ts`。
- 评测框架与 Golden Cases（票 18）：`src/lib/eval/`（`schema.ts` Zod 用例 schema；`cases.ts` 读取 `evals/cases/*.json`、校验并拒绝重复 id，`filterEvalCases` 支持 `caseIds`/`tags` 全匹配；`assertions.ts` 纯函数断言运行状态/错误类型、输出包含排除、工具调用序列/状态、审批请求/状态、PromptPlan 内容/顺序/注入记忆别名/技能/数据源工具、记忆写入来源、母稿与平台版本、周报数量/生成方式/流量合计/叙述、风格偏好；`runner.ts` 复用真实 `createAgentRun` + `runWorkerOnce` + `approveApproval`/`rejectApproval`，每用例独立临时 SQLite 与临时目录、固定基准时钟 2026-12-30T02:00:00.000Z 每次读取推进 10ms、`{{projectId}}` 占位替换、`FAKE_MODEL_SCRIPT=e2e-workbench` 供工具内结构化生成、结果输出与失败信息按环境敏感值/常见密钥格式脱敏；`report.ts` JSON/Markdown 报告与成本未定价语义；`judge.ts` 仅 `EVAL_JUDGE=1` 时用 `generateObject` 对最终输出评分，失败脱敏且不影响确定性判定与退出码；`suite.ts` 顺序运行用例与 Judge；`cli.ts` 解析 `--case`/`--tag`/`--out-dir`，默认写 `.tmp/eval-report.{json,md}`，失败或无匹配退出码 1；`index.ts`）；`scripts/run-eval.ts` 为 `npm run eval` 入口。`evals/cases/` 含 10 个虚构 Golden Cases：Ask 保存母稿审批通过、4 平台版本生成与结构化校验、拒绝写操作不执行、Explore 拦截写工具、Auto 写工具自动执行但 `update_style_preferences` 仍需审批、中文短语检索命中记忆并注入 PromptPlan（显式偏好优先）、技能启用注入、技能停用不注入、周报基于当周流量汇总（四平台种子含 0 值平台，合计 1500）、Agent `save_memory` 审批写入来源 agent。测试：`src/lib/eval/{cases,assertions,report,runner,judge,cli}.test.ts`（25 个测试）；`npm run eval` 10/10 通过。
- 本地数据导出与清空（票 19）：`src/lib/data/`（`export.ts` 生成 `{format:"content-adapt-workbench-export",version:1,exportedAt,data}` JSON，覆盖项目/版本/素材清单/发布包与核对清单/规则/排期/回执/流量/同步批次/评论与洞察/周报/复盘/偏好/记忆与版本/运行与 jobs/事件/工具调用/审批/用量/技能与版本/数据源/MCP 授权与审计/外部待执行/研究赛道与灵感池；`data_sources` 只导出配置的 `transport/command/args/envKeys` 并用 `redactMcpMessage` 脱敏 `lastError`，不导出 `connector_tokens`/`connector_pairing_codes`/`agent_workers` 与环境密钥；`clear.ts` 单事务清空 37 张应用表 + `DELETE FROM memory_fts` 并保留 schema/`__drizzle_migrations`，提交后清空并重建上传根，删除连接器令牌/配对码令既有令牌失效；`projects.ts` 先 DB 事务后删项目上传目录、失败记录通用日志并返回提示；`request.ts` 同源校验（`Origin`/`Referer` 的 host 与 `Host` 一致，`Sec-Fetch-Site` 仅 `same-origin`/`none`，兼容 Next `request.url` 主机名归一 localhost）；`validation.ts` 确认文本「清空全部数据」与 `secondConfirm=true`）；`src/lib/assets/storage.ts` 新增 `clearUploadRoot`（拒绝文件系统根/工作区父目录）；`src/lib/projects/service.ts` 的 `deleteProject` 在事务内清理项目级记忆 `memory_fts` 后删除项目（外键级联版本/素材记录/发布包/排期/回执/复盘/项目级记忆及版本/运行与 jobs/事件/工具调用/审批/用量/对话检查点，全局记忆/偏好保留，评论/流量/外置任务/灵感通过 `SET NULL` 保留并解除关联）；`GET /api/data/export`（`Cache-Control: no-store`、附件下载、不写日志）与 `src/app/actions/data.ts` 的 `clearAllDataAction`（仅 POST Server Action，校验来源与参数，`revalidatePath("/","layout")`）；`/settings/data` 新增 `src/components/data/data-management-panel.tsx`（导出下载、`npm run db:backup` 提示、确认文本 + 二次确认、连接器 profile 说明）；`/workspace?cleanup=files_failed` 显示项目文件清理失败提示。无迁移、无新环境变量。测试：`src/lib/data/data.test.ts`（导出脱敏/清空 37 表与 FTS/令牌失效/默认偏好重建/单项目级联与文件清理/来源与参数校验/导出路由）、`e2e/zz-data-export-reset.spec.ts`（按文件名排最后，避免清空共享 E2E 库影响其他 spec）。
- 开源部署与 CI（票 20）：`Dockerfile`（Node 24 多阶段：`deps` / `prod-deps` 安装 `python3 make g++` 编译 `better-sqlite3`，`builder` 执行 `next build`，`runner` 为非 root `nextjs`（uid 1001）、`/data` 归其所有、`VOLUME /data`、默认 `DATABASE_PATH=/data/workbench.db`/`UPLOAD_DIR=/data/uploads`/`PORT=3000`/`HOSTNAME=0.0.0.0`，复制 `.next`、`public`、`src`、`scripts`、`drizzle`、`skills`、`evals` 与生产依赖）；`docker/entrypoint.sh` 先 `node scripts/db/migrate.mjs` 再 `exec`；`src/lib/db/migrations.ts` `withMigrationLock` 用 `<databasePath>.migrate.lock` 原子 `wx` 文件锁 + PID/过期判定 + 重试/超时中文错误，`openDatabase()` 与 `scripts/db/migrate.mjs` 在锁内完成打开连接、pragma 与 Drizzle `migrate`（启动并发安全、幂等）；`GET /api/health`（`runtime="nodejs"`、`dynamic="force-dynamic"`、`Cache-Control: no-store`，`SELECT 1` 成功 200/失败 503 仅状态字段）；`compose.yaml`（`web`/`worker` 共享 `workbench-data:/data`、可选 `.env` `env_file`、宿主端口默认 `127.0.0.1:3000`、Web healthcheck 调用 `/api/health`、worker `init: true` + `stop_grace_period: 30s` + `restart: "no"`、`backup` 一次性服务执行 `VACUUM INTO` 到 `/data/backups/`）；`scripts/db/backup.mjs` 默认写入数据库同目录 `backups/`；`.env.example` 补充上传限制固定约束（图片 10 MB/CSV 1 MB/请求体 11 MB）与 Compose 端口插值说明；`playwright.config.ts` 支持 `PLAYWRIGHT_CHANNEL`（Windows 默认 `msedge`，Linux/CI 用安装的 Chromium）；`.github/workflows/ci.yml`（Ubuntu + Node 24：`npm ci` → typecheck → lint → 安装 Chromium → Vitest → build → Playwright → `npm run eval`，无真实密钥）。Worker `SIGTERM`/`SIGINT` 优雅停机与 `openai-compatible` 缺配置中文退出保持既有实现与 `worker.test.ts`/`worker-cli.test.ts` 覆盖。测试：`src/app/api/health/route.test.ts`（200/503/`no-store`）、`src/lib/db/deploy-scripts.test.ts`（4 进程并发 `db:migrate` 仅记录一次迁移、锁文件清理、`db:backup` 默认目录与可读备份）。
- 求职材料（票 21）：`docs/career/`（`README.md` 索引、`architecture.md` 面试讲解版、`claims-evidence.md` 声明–代码–测试–边界账本、`interview-qa.md` 业务五问与技术追问、`demo-script.md` 5–10 分钟演示脚本、`resume.md` 三版简历描述）；仅文档，不改业务代码。
- 下一步：票 01–28 与票 21 求职材料（`docs/career/`）均已完成；票 07/09/23 真实平台页面核对仍保持暂停，四平台 `verifiedAt` 为 `null`（`adapterVersion` 1.1.0，评论页配置同为待核对初始配置）；对外投递前待用户确认简历措辞与仓库是否公开。
