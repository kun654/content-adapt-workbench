# 项目架构讲解（面试版）

> 依据：本仓库 2026-12-30 的真实代码与验证结果（Node 24.21.0 / Windows 11）。与 `docs/architecture.md`、`docs/adr/` 一致；本文是面向面试口述的精简版，引用均使用真实文件名。尚未验证的边界见 [`claims-evidence.md`](claims-evidence.md) 与 [`interview-qa.md`](interview-qa.md)。

## 1. 两分钟项目介绍（口播稿）

这是一个**单用户、免登录、本地部署的开源自媒体内容运营 Agent 工作台**（MIT，不收费），目标用户是同时运营小红书、公众号、抖音、视频号的腰部个人创作者。它解决两个问题：一是把「母稿 → 各平台原生版本 → 规格/合规检查 → 发布包 → 日历/回执 → 流量与周报」这条日常运营链路做成**不依赖模型 Key、不启动 Worker 也能完整使用**的 Web 工作台；二是在此之上提供一个**可靠、可审计的 Agent 运行时**：运行账本、Worker 租约与 fencing、检查点与崩溃恢复、人工审批、分层长期记忆、声明式技能与只读 MCP、`/xray` 可观测与 Golden Cases 评测。

最关键的工程取舍有三条：第一，**非 Agent 优先、Agent 可插拔**（ADR 0004），领域服务与 Agent/模型代码单向解耦，模型未配置或 Worker 未启动时业务照常运行；Agent 只是同一套领域服务之上的可选外层。第二，**SQLite + 单 Worker + 自建 durable runtime**（ADR 0002/0005）：用 `BEGIN IMMEDIATE` 认领、`lease_owner + attempts` 租约 fencing、检查点与工具幂等回放保证崩溃后不重复执行已完成工具，写入口用 `beforeToolCall` 拦截并落不可变审批快照。第三，**不做高风险自动化**：本地连接器是独立本机进程，用系统 Edge/Chrome 持久 profile 可见窗口只读同步自己账号数据、在官方发布页逐字段预填并上传素材，**绝不点击发布/提交**，最终由用户亲手发布；不保存 Cookie/密码，不绕验证码，不做无头/代理/指纹伪装，也**不承诺不封号**。

验证方面：截至 2026-12-30，本地门禁全部通过——`npx vitest run` 97 个文件 594 个测试、`npx playwright test` 35 个 E2E（Windows 系统 Edge + 假连接器 + 离线 fake 模型）、`npm run eval` 10/10（100%，离线确定性假提供方）。Docker Compose 已在本地完成构建、健康检查、备份、优雅停机、非 Agent 冒烟与 fake 模型 Agent 冒烟；**真实模型冒烟与四平台真实页面核对尚未执行**，材料中如实标注为边界，不把未验证项当卖点。

## 2. 三层数据流

```text
┌──────────────────────────────── 非 Agent 独立路径（默认可用、无模型/无 Worker）───────────────────────────────┐
│ 浏览器                                                                                                      │
│   │ 页面 / Server Actions / Route Handlers（src/app/**）                                                   │
│   ▼                                                                                                         │
│ Next.js Web/BFF（App Router）                                                                               │
│   │ 直接调用领域服务（不做 Agent/模型调用）                                                                  │
│   ▼                                                                                                         │
│ src/lib/{projects,content,assets,publish,traffic,report,connector,research,comments,review,data}            │
│   │ better-sqlite3 + Drizzle（短事务、WAL）                                                                  │
│   ▼                                                                                                         │
│ SQLite（默认 data/workbench.db） + 上传目录（默认 data/uploads/）                                            │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

┌────────────────────────── 本地创作浏览器连接器（可选、独立进程、非 Agent）───────────────────────────────────┐
│ 工作台页面 / Server Action（如「打开发布页并预填」「同步评论」）                                              │
│   │ 回环 HTTP（校验令牌）                                                                                    │
│   ▼                                                                                                         │
│ connector/ 独立本机进程（npm run connector；本地 API 只监听 127.0.0.1:17890）                                 │
│   │ Playwright（可见窗口、非 headless、不进入 Next 构建/Docker 镜像）                                         │
│   ▼                                                                                                         │
│ 系统 Edge/Chrome 持久 profile（data/connector-profile/；登录态只留在这里）                                   │
│   │ 只读同步自己账号的流量/作品/评论；发布页只做 fill + setInputFiles 预填，绝不提交                           │
│   ▼                                                                                                         │
│ 官方平台创作后台/发布页（4 平台白名单与官方域名导航限制）                                                     │
│   │ 连接器带 Bearer 令牌回传                                                                                 │
│   ▼                                                                                                         │
│ 工作台 POST /api/connector/{ingest,comments,receipt}（回环 Host 校验 + 令牌哈希校验）→ SQLite                │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────── Agent 路径（可选、Web 与 Worker 两个进程）─────────────────────────────────┐
│ 项目页/Agent 页侧边栏（src/components/agent/agent-sidebar.tsx）                                               │
│   │ POST /api/runs（创建运行，写 PromptPlan 快照 + 初始检查点）                                               │
│   ▼                                                                                                         │
│ SQLite Run Ledger（agent_runs / agent_jobs / agent_run_events / tool_calls / approvals / usage_ledger）      │
│   │ 仅通过 SQLite 协作（BEGIN IMMEDIATE 认领、租约 + 心跳、fencing）                                          │
│   ▼                                                                                                         │
│ Agent Worker（src/worker.ts → src/lib/agent/worker.ts 的 runWorkerOnce）                                     │
│   │ pi-agent-core Agent 循环（streamFn 来自 @earendil-works/pi-ai 薄封装 src/lib/ai）                         │
│   ▼                                                                                                         │
│ 工具注册表（28 个内置工具 + 已授权 MCP 工具）                                                                 │
│   │ beforeExecute：标记 dispatching / 回放已完成结果；beforeToolCall：权限判断 → 审批拦截                     │
│   ▼                                                                                                         │
│ 领域服务（与第一层同一套 lib/* 服务；记忆/技能/PromptPlan 由 src/lib/memory、src/lib/skills 注入）              │
│   │ 事件只追加；工具结果/检查点/用量同一事务落库（受租约 fencing 保护）                                        │
│   ▼                                                                                                         │
│ GET /api/runs/[id]/events（SSE，Last-Event-ID 续传） → 侧边栏流式文字/工具步骤/审批卡片                       │
│ /xray 与 /xray/[runId]：timeline、PromptPlan 快照、工具参数/结果、审批、token/成本/延迟拆分                    │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 非 Agent 独立路径：Web → 领域服务 → SQLite

- 入口是 `src/app/**` 的页面、Server Actions 与 Route Handlers；它们只做参数收集、调用应用服务、渲染，不直接写 SQL、不直接调模型（`docs/architecture.md` 第 4 节）。
- 领域模块按纵向切分：`src/lib/content`、`assets`、`publish`、`traffic`、`report`、`projects`、`research`、`comments`、`review`、`data`、`connector` 等；`src/lib/db` 只负责数据库/迁移/schema。
- **解耦是可执行的约束**：`src/lib/ai/boundary.test.ts`、`src/lib/publish/boundary.test.ts`、`src/lib/traffic/boundary.test.ts`、`src/lib/connector/boundary.test.ts` 检查非 Agent 模块（含 `connector/`、`lib/memory`、`lib/skills`、`lib/mcp`、`lib/research`、`lib/comments`、`lib/review`、`lib/data` 等）不 import `lib/agent`、`lib/ai`、`lib/workbench-ai`、pi 包或模型 SDK；客户端组件只能经 Server Action 调 AI。
- Agent 工具的 handler 只是薄封装：例如 `generate_platform_variants` 等最终调用与 Web 手动路径相同的 `src/lib/content` / `publish` / `report` 领域服务，避免「手动一套、Agent 一套」。
- 模型不可用/未启动时，手动路径与测试均不受影响；页面内 AI 按钮与侧边栏显示中文降级提示。

### 2.2 本地创作浏览器连接器：本机独立进程，不是 Agent

- **独立进程**：`connector/` 由 `npm run connector` 启动，入口 `connector/index.ts`，不进入 Next 构建，不进入 `Dockerfile`/`compose.yaml`。
- **系统浏览器**：`connector/browser.ts` 用 Playwright 驱动系统 Edge/Chrome 的持久 profile（`data/connector-profile/`）；可见窗口、非 headless；只允许顶层文档导航到 4 平台官方域名与工作台/本机回环地址，子资源不阻断。
- **本机回环 + 令牌**：本地 API 只监听 `127.0.0.1:17890`（`connector/server.ts`），拒绝非回环 `Host` 或非本机 `Origin`（防 DNS 重绑定）。工作台 `/settings/connections` 生成 10 分钟一次性配对码（`src/lib/connector/pairing.ts` 只保存 SHA-256 哈希），换成 `wbct_` 访问令牌（工作台只存哈希，可撤销）；工作台 `/api/connector/*` 同时校验回环 Host 与令牌。
- **三条数据流**：
  - 只读同步：`connector/adapters/common/adapter.ts` 提取自己账号创作后台的作品与流量 → `POST /api/connector/ingest` → `traffic_records` / `connector_sync_batches`（按唯一键 upsert；失败批次不写、不覆盖旧数据）。
  - 评论只读同步：`connector/adapters/common/comments.ts` + `connector/sync-comments.ts` → `POST /api/connector/comments` → `connector_comments` / `connector_comment_batches`；最多 2 页、100 条，手动触发、不自动重试。
  - 发布页预填与回执检测：工作台先做规格/合规硬校验与连接器状态检查 → `POST /prefill` → `connector/adapters/common/prefill.ts` 只调用 `fill` 与 `setInputFiles`，**代码中不包含提交/发布动作**；用户亲手发布后点「检测发布结果」，`receipt-match.ts` 在窗口内唯一命中才回写 `publish_receipts`，歧义/未命中不写。
- **降级**：连接器未运行/未确认风险/未配对/令牌撤销/未登录/验证码风控/页面改版/上传超时/页面已有陌生内容时明确报错并回退「发布辅助 A」（复制引导 + 跳转 + 核对清单）；流量数据回退 CSV 导入/演示数据。风险告知未确认时不会打开任何平台页面。
- **如实边界**：四平台适配器配置为初始配置，`adapterVersion` 1.1.0、`verifiedAt` 全部为 `null`；真实页面核对保持暂停，自动化测试只用保存的 HTML 夹具与假连接器。

### 2.3 Agent 路径：Run Ledger → Worker → pi 循环 → 工具/审批 → SSE/`/xray`

1. **创建运行**（`src/lib/agent/store.ts` `createAgentRun`）：校验输入（默认 ≤ 4000 字）、权限模式（默认 Ask）、预算（长期/每日 token/成本）；解析匹配技能（`src/lib/skills`）；检索记忆/显式偏好（`src/lib/memory`）；在 Web 侧构建 **PromptPlan 快照**（系统规则、项目摘要、工具与风险级别、启用技能、显式偏好、已检索记忆、最近 10 条消息）；同一 `BEGIN IMMEDIATE` 事务写 `agent_runs`（含 `promptPlanJson`、`checkpointJson`）、`agent_jobs`、`agent_run_events`（`run.queued`、`message.user`）。
2. **Worker 认领**（`src/worker.ts` 轮询 `runWorkerOnce`）：先 `recoverExpiredRuns` 处理过期租约，再 `claimNextJob` 用 `BEGIN IMMEDIATE` + 条件更新认领 `agent_jobs`，`attempts + 1` 写入 `leaseOwner`/`leaseExpiresAt`；续跑时追加 `run.resumed`（含 from_step、跳过的已完成工具数）。Worker 每 10 秒心跳续租 30 秒租约（默认值，可由环境变量覆盖，`src/lib/agent/config.ts`）。
3. **Agent 循环**（`src/lib/agent/worker.ts`）：用 `@earendil-works/pi-agent-core` 的 `Agent` 驱动循环，`streamFn` 来自 `src/lib/ai/runtime.ts` 的 pi-ai 薄封装（`MODEL_PROVIDER=fake` 默认离线确定性；或 `openai-compatible` 端点）；`toolExecution: "sequential"`；预算与保护在 `prepareRequest`/`beforeToolCall`/`beforeExecute` 执行。
4. **工具与审批**：内置工具 28 个（`src/lib/agent/tools/index.ts`）覆盖内容、发布、周报、记忆、研究、评论、复盘与 `save_master_draft`；已授权 MCP 只读工具动态注册。`beforeExecute` 先把 `tool_calls` 置 `dispatching` 或回放已完成结果；`beforeToolCall` 调 `decideToolPermission`（`src/lib/agent/permissions.ts`）：`deny` 直接拦截、`require_approval` 落不可变审批快照并暂停运行、`allow` 执行。工具执行仍调同一套领域服务。
5. **落库与事件**：每次写都用 `fencedWrite`（`src/lib/agent/fencing.ts`）在事务中校验 `jobId + owner + attempts`；事件只追加到 `agent_run_events`；模型用量写 `usage_ledger`；工具结果、审批完成与检查点在同一事务提交。
6. **SSE 与观测**：Web 的 `GET /api/runs/[id]/events` 轮询事件表（支持 `Last-Event-ID` 续传）推给侧边栏；`/xray` 与 `/xray/[runId]` 展示时间线、PromptPlan 快照、工具/审批/用量/预算与延迟拆分（`src/lib/observability/xray.ts`）。

## 3. 状态机

定义在 `src/lib/agent/state.ts`（迁移时强校验）与 `src/lib/agent/approvals.ts`。本仓库支持如下转移：

### 3.1 运行（`agent_runs.status`）

```text
queued ──认领──▶ running ──正常完成──▶ done（终态）
  │                │
  │                ├─失败/预算/超时/错误──▶ failed（终态）
  │                ├─需要审批──▶ waiting_approval ──批准/拒绝后继续──▶ running（审批后任务重新入队）
  │                │                    ├─取消/过期──▶ failed
  │                │                    └─暂停──▶ paused（状态表保留，当前无主动暂停入口）
  │                ├─优雅停机/重新入队──▶ queued（run.requeued，reason=worker_shutdown）
  │                └─暂停──▶ paused（状态表保留，当前无主动暂停入口）
  └─创建后立即失败──▶ failed
```

代码中允许的转移表为：`queued → running | failed`；`running → done | failed | waiting_approval | paused | queued`；`waiting_approval → running | failed | paused`；`paused → running | queued | failed`；`done`/`failed` 无出边。关键恢复路径：

- **Worker 优雅停机**（SIGTERM/abort，Docker/本地）：中止 Agent，受 fencing 写入把运行重置为 `queued`、任务重置为 `queued`、追加 `run.requeued`；重启后 Worker 从检查点续跑，已完成工具由 `tool_calls` 结果回放。
- **租约过期**（进程崩溃/失联）：`recoverExpiredRuns` 检查过期 `running` 任务。没有 `dispatching` 工具/审批时，任务重新入队（`lease_expired`），下一 Worker 从检查点恢复并跳过已完成工具；**存在 `dispatching` 的工具调用或审批时，不自动重试**——工具调用与审批置 `uncertain`、运行置 `failed`、写 `approval.uncertain`/`run.failed`，提示「结果不确定，请人工核对。」。
- **审批等待**：审批 pending 时任务状态为 `waiting`，运行 `waiting_approval`；批准时同事务把审批置 `approved`、运行回 `running`、任务回 `queued`；拒绝时审批置 `rejected`、把拒绝结果写回检查点消息、运行回 `running`、任务回 `queued`，让 Agent 继续回复但不执行该工具（见 3.2）。

### 3.2 审批（`approvals.status`）与工具调用（`tool_calls.status`）

```text
approval: pending ──▶ approved ──▶ dispatching ──▶ completed（终态）
             │            │              └──────▶ uncertain（终态，不自动重试）
             │            └──────────▶ cancelled（未 dispatch 前可取消）
             ├──────────▶ rejected（终态，Agent 收到拒绝结果后继续）
             ├──────────▶ expired（终态，TTL 24h）
             └──────────▶ cancelled

tool_call: pending ──▶ dispatching ──▶ completed / failed / uncertain
               ├──────▶ rejected（用户拒绝）
               └──────▶ failed（校验/预算/权限拒绝等）
```

- 审批快照包含工具名、风险级别、校验后的参数、`definitionFingerprint`（sha256）、暂停时检查点与 `expiresAt`（默认 24 小时，`APPROVAL_TTL_MS`）。
- **单赢家 dispatch**：批准不是「直接执行」，而是把运行重新入队；Worker 认领后重新校验工具仍存在、定义指纹未变、审批未过期，再通过 `claimApprovalDispatchFenced` 原子置 `dispatching`，**只执行审批快照里的参数**（不信任检查点里可能被改动的参数）；执行结果、审批 `completed`、检查点在同一受 fencing 保护的事务落库。
- **不确定态**：已置 `dispatching` 后崩溃/租约过期，恢复逻辑置 `uncertain` 并失败运行，不重试；用户需人工核对后重新发起调用。测试覆盖「dispatch 前/后」崩溃与旧 Worker fencing 写入被拒（`src/lib/agent/hitl.test.ts`）。
  面试讲解要点：审批状态机与工具执行之间用持久化状态而不是内存 Promise 串联，因此 Web 审批接口与 Worker 不共享内存也能安全交接。

### 3.3 外部写入/发布（MCP）的本地待执行任务

`external_actions` 状态为 `pending → executing → executed / failed / uncertain`（确认时在同一事务内直接置 `executing` 并写 `confirmedAt`；`pending` 还可转 `rejected` / `expired`；`confirmed` 仅保留在状态类型与显示标签中，当前流程不写入）。Agent 调用写入/发布类 MCP 工具只创建 `pending` 记录，**不调用 MCP**；用户在 `/settings/data-sources` 逐条确认后服务端才执行一次；写入前原子置 `executing`，并发确认只有一个成功；调用异常/超时置 `uncertain` 不重试（`src/lib/mcp/service.ts`、`src/lib/mcp/mcp.test.ts`）。

## 4. 关键取舍

### 4.1 为什么用 SQLite 而不是 Postgres/PGlite

- **取舍**：目标是单用户本地/单机 Docker 一键部署，零外部数据库依赖；SQLite 单文件同时承载业务表、记忆 FTS5、Agent 运行账本、任务队列与事件流，备份只需 `VACUUM INTO`（`scripts/db/backup.mjs`）。
- **配置**（`src/lib/db/index.ts`、`src/lib/db/database.test.ts`）：`journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`；写操作用短事务，不在事务中 `await`；认领/审批/工具标记用 `BEGIN IMMEDIATE` 条件更新。
- **中文检索**：FTS5 `tokenize='trigram'`（迁移 `drizzle/0011_green_scalphunter.sql`），查询 ≥3 字走 MATCH，短查询回退 `LIKE`；另有应用层排序与字符预算（`src/lib/memory/search.ts`）。
- **并发代价与兜底**：写是串行化的，不支持多实例横向扩展，数据库卷不能放网络文件系统；单 Worker 是硬约束。Web 与 Worker 并发启动时用跨进程文件锁 `withMigrationLock`（`src/lib/db/migrations.ts`，`<db>.migrate.lock`，写 PID、超时 30s、死进程/过期锁清理）包住打开连接、pragma 与 Drizzle migrate，避免首启 `SQLITE_BUSY`；4 进程并发迁移测试见 `src/lib/db/deploy-scripts.test.ts`。需要水平扩展时应迁移到 Postgres，属于当前范围外。

### 4.2 为什么单 Worker，但仍做租约并发防护

- 单 Worker 足够个人本地负载，省掉分布式调度/分布式锁。
- 但进程崩溃、重启、误启动第二个 Worker 都可能发生：任务认领用 `BEGIN IMMEDIATE` + 条件更新保证同一任务只有一个赢家；每次领取 `attempts` 递增，租约绑定 `lease_owner` 与 `attempts`；旧 Worker 的心跳、检查点、事件、工具结果、审批写入全部走 `fencedWrite`，失败抛 `LeaseLostError` 并停止推进（`src/lib/agent/fencing.ts`、`fencing.test.ts`）。
- 即使两个 Worker 共享同一 SQLite，也只有当前租约持有者能写；但产品层面仍声明**不支持多 Worker 横向扩展**，因为轮询与事件模型按单实例设计。

### 4.3 为什么 `pi-agent-core` + 自建 Durable Runtime，而不用 LangChain / 多 Agent / `pi-durable`

- `@earendil-works/pi-ai` 提供模型抽象、流式事件、工具调用协议与离线 faux provider；`pi-agent-core` 提供单进程 Agent 循环、工具执行顺序、`prepareRequest`/`beforeToolCall`/`afterToolCall` 钩子与事件订阅。**它不负责**持久化队列、租约、审批状态机、记忆与业务一致性。
- 自建 `src/lib/agent` 的价值正在于这些「运行时可靠性」：与 Drizzle/SQLite 业务表同库同事务，审批快照/工具幂等/检查点/usage 账本都由我们掌控，能被单元测试逐条注入崩溃与竞态；同时复用同一套领域服务。
- 不选 `@earendil-works/pi-durable` 的理由记录在 ADR 0005：当时核对到包标注 Experimental、API 可能无预告变化，自带 `Harness/Session/Conversation/Document/Task` 与独立存储抽象且依赖较多（约 5 MB 解包体积），接入后仍要解决业务表/审批/记忆同库事务问题。判断依据如实记录为「票 11 当时未单独 spike，事后补记」，不追溯宣称做过完整对比。
- 不选 LangChain/LangGraph：本项目模型与工具协议由 pi 生态覆盖，重框架会掩盖我们要展示的状态机与事务边界；多 Agent 编排**未实现**，不是卖点；单用户、单 Agent + 窄工具面（仅当前项目、无 bash/任意 HTTP）下多 Agent 只会增加协调与评测复杂度。
- 不引入向量数据库：默认记忆检索是 FTS5 + 应用层排序；`EmbeddingProvider` 接口默认关闭，仅有确定性假实现与余弦相似度测试（`src/lib/memory/embeddings.ts`、`memory.test.ts`），不宣称语义向量检索。

### 4.4 为什么审批放在 `beforeToolCall`

- `pi-agent-core` 的 `beforeToolCall` 是**模型决定调用工具之后、工具真正执行之前**的最后一个钩子；放在这里可以保证任何写/外部副作用工具都无法绕过权限矩阵，而不是靠提示词「请不要这样做」。
- 拦截后不是让模型「等一下」，而是立即持久化审批快照 + 暂停检查点、置运行 `waiting_approval` 并中止循环；审批由 Web API 单独驱动，Worker 可在任意时刻退出/重启。**工具名 + 参数 + 指纹**进入不可变审批记录，恢复执行只读审批快照，避免「批准后参数被换掉」。
- 补充一层 `beforeExecute` 在 `pi-agent-core` 执行前做 `tool_calls` 的 `pending → dispatching` 原子标记与已完成结果回放；两层职责不同：权限/审批在 `beforeToolCall`，执行幂等与租约 fencing 在 `beforeExecute` + 工具落库。

### 4.5 为什么先做非 Agent 功能，以及如何解耦

- 产品必须先有独立价值：不配模型 Key、不启动 Worker 时，用户仍能完成内容项目、平台版本、检查、日历/回执、CSV 流量、周报与发布辅助。这既让作品可演示，也避免业务功能长在 Agent 工具里导致难调试、难测试。
- 技术解耦靠目录边界 + 边界测试 + 依赖方向：`app/components → lib 服务/领域 → 基础设施`；非 Agent 领域模块、`lib/memory`、`lib/skills`、`lib/mcp`、`connector/` 不得 import `lib/agent`/`lib/ai`/pi/模型 SDK。Agent 工具只是调用领域服务的薄适配层。
- 兜底：模型调用失败、Worker 未启动、未配置模型时，非 Agent 页面零影响，AI 入口显示明确中文降级提示；AI 生成版本/合规建议/周报失败不破坏手动结果（手动路径始终保留）。

### 4.6 为什么本地专用浏览器连接器，而不是扩展 / MCP 自动发布 / 云端 AI 浏览器

- **扩展（MV3）**：原路线评估后放弃（ADR 0004），避免维护扩展商店/页面注入权限与跨浏览器差异；独立进程更易限制网络导航、做回环安全校验与本地状态隔离。
- **MCP 自动发布**：MCP 协议只接 stdio 数据源，写/发布工具只创建本地 `external_actions` 待确认任务，由用户逐条确认后执行一次；**不做平台自动发布器**，MCP 不被用作自动发布通道。
- **云端/无头 AI 浏览器**：登录态/Cookie 要离开本机，违背「不把账号交给云端自动化」与不合规风险；因此只用本机可见窗口、系统浏览器 profile、用户手动登录，不导出 Cookie，不使用代理/指纹伪装/验证码绕过。
- **为什么只填不发**：预填减少机械复制与上传；发布是最终不可逆动作，留给用户。实现上 `connector/adapters/common/prefill.ts` 只调用 `fill` 与 `setInputFiles`，夹具测试用计数器断言 `clicks: 0, submits: 0, formSubmits: 0, enterKeys: 0`（`prefill.test.ts`）。页面已有陌生内容时在写入前停止，上传超时停止且不填依赖字段，选择器缺失/改版保守失败，绝不猜测字段位置。
- **降级与风险**：连接器不可用回退 A 路径（复制/跳转/核对清单）+ CSV；真实页面未核对（`verifiedAt: null`），随时可能改版失效。连接器只是降低工具侧风险，**不承诺平台不处置/不封号**。

### 4.7 可观测与评测的取舍

- `/xray` 的事件、PromptPlan 快照与 usage 账本都在主 SQLite 中，默认零外部依赖；OTel/Langfuse 导出默认关闭，仅在显式配置且齐全时启用，出口是元数据白名单，不导出消息/正文/工具参数/密钥，未定价成本为 `null` 不按 0 计。
- 评测以**离线确定性**为默认：10 个 JSON Golden Cases 在临时 SQLite、固定时间、假模型脚本上跑真实 Worker 循环与断言；可选 LLM Judge 默认关闭，失败只记报告不影响确定性用例退出码。代价是它验证工程行为与回归，不证明真实模型在真实平台上的效果。

## 5. 延伸阅读

- 仓库架构与分层：[`docs/architecture.md`](../architecture.md)
- 本地连接器、预填、回执、评论同步：[`docs/connector.md`](../connector.md)
- ADR：[`0002 SQLite 与 Durable Runtime`](../adr/0002-sqlite-and-durable-agent-runtime.md)、[`0003 单用户免登录`](../adr/0003-single-user-local-no-auth.md)、[`0004 非 Agent 优先与解耦`](../adr/0004-non-agent-first-and-agent-decoupling.md)、[`0005 pi-agent-core 与自建运行时`](../adr/0005-agent-runtime-pi-agent-core-vs-pi-durable.md)
- 参考项目调研与许可：[`docs/research/oss-references-and-pain-points.md`](../research/oss-references-and-pain-points.md)
