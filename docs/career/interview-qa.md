# 面试问答与高频追问

> 用法：每个亮点都按「是什么 → 为什么 → 怎么做 → 出问题怎么兜底 → 如何验证」准备。下面的回答基于 2026-12-30 的真实代码与验证，**数字与边界**以 [`claims-evidence.md`](claims-evidence.md) 为准；被追问到未验证项时直接说明边界，不硬答。

## 1. 业务五问

### Q1 解决什么问题？

**口述版**：腰部创作者同时运营多个平台时，写作、改稿、一稿多发、发布前检查和复盘是割裂的：和通用 AI 聊天没有风格记忆；每个平台的标题/正文/标签/简介要手改，容易漏字段；违禁词与规格靠感觉；发布后在几个后台之间抄数据，周报靠回忆。市面上的自动化工具又往往把「填写」和「发布」混在一起，依赖 Cookie/RPA/自动提交，账号风险高。

**拆开说**：三个环节——① 写作与改稿缺少可控的长期记忆与项目上下文；② 一稿多发缺少「母稿 → 各平台原生版本 → 规格/合规检查 → 发布包 → 人工发布回执」的确定性流程；③ 发布后缺少统一的本地数据、确定性周报与复盘。

### Q2 面向谁？

- 主要用户：同时运营小红书、公众号、抖音、视频号的 **1 万–50 万粉腰部个人创作者**、1–3 人小工作室；不是矩阵群控/全自动托管玩家，也不是需要多租户与团队权限的企业。
- 这个画像是基于调研文档（`docs/research/creator-pain-points.md`、`oss-references-and-pain-points.md`）与公开产品形态的**推断**，没有做付费意愿访谈或真实用户增长验证；不要把它说成已验证的商业结论。

### Q3 方案是什么？

1. **非 Agent 先独立可用**（`src/app/**` → `src/lib/{projects,content,assets,publish,traffic,report,...}` → SQLite）：项目、四平台版本、素材、规则检查、日历/回执、CSV/演示数据、仪表盘、确定性周报、发布辅助 A（跳转+复制+清单）。不需要模型 Key、不需要 Worker。
2. **本地创作浏览器连接器**（`connector/`，独立本机进程）：可见系统 Edge/Chrome 持久 profile，只读同步自己账号的流量与评论，在官方发布页逐字段预填并上传素材（**只 `fill` + `setInputFiles`，绝不提交/发布**）；失败回退 A 路径。
3. **可选 Agent 层**：`pi-agent-core` 循环 + 自建 SQLite durable runtime（账本、队列、租约 fencing、检查点、审批、usage、事件/SSE）、28 个内置工具、5 个内置技能、MCP 只读外部数据源与待确认写入任务、分层记忆、`/xray` 与状态机/成本观测、离线 Golden Cases 评测。
4. **交付**：MIT 单用户免登录本地部署；Docker Compose（web/worker/backup）与 CI；本地导出/清空。

### Q4 结果如何？

只用可复现的工程结果，不编业务指标：

- 截至 2026-12-30 本地门禁：`typecheck`、`lint`（0 error/0 warning）、`build` 通过；Vitest **97 文件 594 测试**全过；Playwright **35 E2E**（2.5m）全过；`npm run eval` **10/10（100%）**。
- Docker Compose 在 Windows Docker Desktop 实测：构建、健康检查 `/api/health` 200 + `no-store`、非 root、默认只绑 `127.0.0.1`、Web/Worker 同时启动均完成迁移、备份服务、缺配置 Worker 退出码 1、`SIGTERM` 优雅停机、停 Worker 的非 Agent 冒烟、fake 模型 Agent 冒烟均通过；跨进程迁移锁另有 4 个并发子进程测试（`src/lib/db/deploy-scripts.test.ts`）。
- 未验证：真实模型冒烟（无 Key）、真实平台页面（`verifiedAt: null`）、真实 OTel/Langfuse、真实搜索/MCP 外部服务、Linux host 网络连接器。**不把这些包装成已完成结果。**

### Q5 个人贡献是什么？

- 本项目是从零搭建的原创实现：业务领域服务、37 张应用表/17 个迁移、durable runtime（认领/租约/检查点/审批/幂等/事件）、记忆服务、连接器独立进程与 4 平台夹具/配置、MCP 策略、评测与 `/xray`、Docker/CI、测试与文档。
- 仅借鉴了公开项目的设计与模式（OpenDot 的审批状态机与 uncertain、miniclaw 的 SQLite/FTS5/记忆 CAS、craft-agents-oss 的权限模式、pi 生态的 Agent 循环与模型封装、麦田的预填产品思路等），**未复制第三方代码/选择器/页面脚本**；详细对照见 [`claims-evidence.md`](claims-evidence.md) 第 3 节。
- 开发使用 AI 编程工具（Claude Code）辅助，由作者做需求取舍、审阅与验证；git 历史可按票据追溯（`git log --oneline`）。对外投递时如实说明 AI 辅助协作，不宣称「每一行都是手敲」或「完全独立无参考」。

## 2. 技术追问

### T1 崩溃后如何恢复，且不重复执行已完成的工具？

- **是什么**：运行状态、检查点（消息、已完成工具调用 id、累计用量）和每次工具调用结果都在 SQLite 中；Worker 崩溃、重启、优雅停机、租约过期后可继续。
- **怎么做**：
  - 创建运行时 `agent_runs` 保存 PromptPlan 快照与初始 `checkpointJson`，`agent_jobs` 入队；
  - 每次工具调用在 `tool_calls` 以 `idempotency_key = runId:toolCallId` 记录；`beforeExecute` 调 `markToolCallDispatchingFenced`：`pending → dispatching` 是原子条件更新；若已是 `completed/failed` 且有结果，返回 `{ action: "replay", result }`（`src/lib/agent/store.ts`、`worker.ts`）；
  - 工具结果与检查点写入后，恢复时 `checkpoint.messages` 已包含工具结果，模型不会重新发起已完成的调用；即使重放，也回放已落库结果而不是再次执行；
  - 优雅停机（SIGTERM）：中止 Agent 后受 fencing 把运行/任务重置 `queued`、写 `run.requeued`（`reason=worker_shutdown`）；重启认领写 `run.resumed`（`from_step`、`skipped_completed_tool_calls`）；
  - 租约过期：`recoverExpiredRuns` 在没有 `dispatching` 工具/审批时重新入队；**有 `dispatching` 时，工具/审批置 `uncertain`、运行 `failed`，不自动重试**。
- **兜底**：外部副作用存在「发出成功但结果未落库」窗口，因此是至少一次语义；该窗口被识别为 `uncertain` 并提示「结果不确定，请人工核对。」，审批类还需重新发起（旧审批不可复用）。
- **验证**：`src/lib/agent/worker.test.ts` 三个恢复用例（优雅停机续跑不重复工具、过期租约回收后跳过已完成工具、旧 Worker 租约被接管后返回 lease_lost）；`hitl.test.ts` 的 dispatch 前/后崩溃与旧 Worker 写入被 fencing 全拒；`fencing.test.ts`。

### T2 租约并发怎么保证同一任务只有一个执行者？

- `claimNextJob` 在 `BEGIN IMMEDIATE` 事务里按 `availableAt/createdAt` 取一条 `queued` 任务，用条件更新 `WHERE id=? AND status='queued' AND attempts=?` 改 `running`、写 `lease_owner`、`lease_expires_at`，`attempts+1`；只有 `changes=1` 的进程拿到租约（`src/lib/agent/store.ts`）。
- 心跳每 `heartbeatMs`（默认 10s）续租 `leaseMs`（默认 30s），同时更新 `agent_jobs` 与 `agent_runs` 的租约到期时间；续租条件同样校验 owner+attempts（`fencing.ts`）。
- 所有状态/事件/检查点/工具结果/审批/用量写入走 `fencedWrite`：事务内先 `assertLeaseTx` 校验 `jobId + status=running + owner + attempts`，不匹配抛 `LeaseLostError`；旧 Worker 即使还在跑也写不进任何数据，会停止并返回 `lease_lost`。
- `verifyLease` 还在发起模型请求/工具前检查 `leaseExpiresAt > now`；租约长度与心跳由 `AGENT_LEASE_MS`/`AGENT_HEARTBEAT_MS` 控制（心跳不超过租约一半）。
- **边界**：产品按单 Worker 设计，多个 Worker 共享同一 SQLite 不被支持；上述机制是防止进程重启/误启动/租约接管下的写入冲突，不是横向扩展方案。验证：`fencing.test.ts`（旧租约写检查点、事件、用量、工具、心跳全被拒且无变化）、`worker.test.ts`、`hitl.test.ts`。

### T3 SQLite 并发与 WAL 怎么配？有什么代价？

- `src/lib/db/index.ts` 打开时设置 `journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`，用 `better-sqlite3` 同步驱动 + Drizzle；`database.test.ts` 断言这些 pragma。
- WAL 让读不阻塞写、写不阻塞读；SQLite 同时只有一个写者，所以约定**短事务、事务内不 `await` 网络/模型调用**；队列认领、审批、工具 dispatching、状态转移用 `BEGIN IMMEDIATE`（Drizzle `behavior:"immediate"`）+ 条件更新/CAS，避免读后写竞态。
- 中文记忆用 FTS5 `tokenize='trigram'`；`<3` 字查询 trigram 无法命中，回退 `LIKE`（转义 `%_`），排序在应用层。
- **启动并发**：Web 与 Worker 可能同时启动执行迁移；`withMigrationLock`（`src/lib/db/migrations.ts`）在 `<db>.migrate.lock` 用 `openSync(..., "wx")` 原子建锁并写 PID，50ms 重试、30s 超时；`openDatabase` 与 `scripts/db/migrate.mjs` 把**打开连接 + pragma + migrate 全部放进锁内**，避免最初只锁 migrate 时并发 `journal_mode=WAL` 先报 `SQLITE_BUSY` 的问题。死进程 PID（ESRCH）或超过 60s 的锁会被清理。
- 备份：`VACUUM INTO`（`scripts/db/backup.mjs`）生成一致副本，默认放数据库同目录 `backups/`（容器为 `/data/backups/`）。
- **代价**：不适合高写并发/多实例横向扩展；数据库卷不能放网络文件系统；需要横向扩展时迁移 Postgres。验证：`database.test.ts`、`deploy-scripts.test.ts`（4 个并发子进程迁移全部退出 0、迁移记录数等于文件数、无残留锁）。

### T4 审批状态机如何避免重复执行与「批准后被换参数」？

- **状态**（`src/lib/agent/state.ts`、`approvals.ts`）：`pending → approved → dispatching → completed`；`pending → rejected | expired | cancelled`；`approved → cancelled`（未 dispatch 前）；`dispatching → uncertain`（结果不明，终态不自动重试）。工具调用同步是 `pending → dispatching → completed/failed/uncertain`，拒绝时 `rejected`。
- **首次拦截**：`beforeToolCall` 根据 `decideToolPermission(mode, riskLevel, alwaysRequiresApproval, proposalOnly)` 决定 `allow / require_approval / deny`。Ask 下写/外部工具审批；Auto 下 `external`/`irreversible` 仍审批；Explore 非只读直接拒绝不建审批。需审批时保存**不可变快照**（工具名、校验后参数、风险、定义指纹 sha256、暂停检查点、24h `expiresAt`），运行置 `waiting_approval`、任务 `waiting`、事件 `approval.request`，中止 Agent 循环。
- **批准**：HTTP API 在同一 `BEGIN IMMEDIATE` 事务中校验 `pending` + 未过期 + 运行 `waiting_approval`，置审批 `approved`、运行 `running`、任务 `queued`（事件 `approval.approved`）；不是当场执行。
- **执行**：Worker 认领后先查已批准审批：校验工具仍存在、当前定义指纹等于快照指纹、未过期；不满足则取消审批并失败运行。满足则 `claimApprovalDispatchFenced` 原子置 `dispatching`（条件更新，只有一个赢家）；`executeSnapshotTool` 只用**审批记录里的参数**，不读可能被改动的检查点参数；结果、审批 `completed`、检查点在同一 fenced 事务提交。
- **拒绝**：审批 `rejected`、工具调用 `rejected`，把错误结果写入检查点消息，Agent 继续下一轮回复，但不执行工具。
- **取消/过期/不确定**：取消会取消 pending 及尚未 dispatch 的 approved；过期 24h 后批准/拒绝返回冲突并记录 `expired`；`dispatching` 后崩溃/租约过期恢复为 `uncertain` + 运行失败，不自动重试。
- **验证**：`hitl.test.ts` 覆盖 snapshot、批准只执行一次、恢复忽略篡改参数、拒绝、Explore/Auto/alwaysRequiresApproval、过期与取消、指纹变化拒绝、租约过期与 uncertain、旧 Worker fencing；`approvals-api.test.ts` 接口契约。

### T5 记忆的 CAS、幂等、来源和检索排序怎么做的？

- **显式偏好**：`style_preferences` 有 `revision`；更新要求 `expectedRevision`，`WHERE revision = expectedRevision` 条件更新；冲突返回 `revision_conflict` 与服务端当前值，表单保留用户草稿，用户以最新 revision 重提；严格 Zod 拒绝客户端传 `source/source_ref` 等伪造字段（`src/lib/memory/preferences.ts`）。
- **记忆条目**：`memory_entries`（`revision`、`deleted_at`、`expires_at`、`importance`、`confidence`、scope/kind/source/sourceRef、可选 embedding JSON）+ `memory_versions`（历史与幂等键）；更新/删除要求 `expectedRevision`，冲突返回服务端当前条目；`idempotency_key` 相同且规范化载荷相同则幂等重放，不同载荷报 `idempotency_conflict`；删除是 tombstone（`deleted_at`，写新版本）并移出 `memory_fts`；source/sourceRef 由服务端场景封装写入（`src/lib/memory/entries.ts`）。
- **检索**（`src/lib/memory/search.ts`）：排除软删除与已过期；按 scope/kind/project 过滤；查询规范化长度 ≥3 先 FTS5 trigram `MATCH`，无命中回退 `LIKE` 子串。打分 `textHit(1) + importance/5×0.6 + 时间衰减×0.5（30 天半衰期，基于 updatedAt）+ kind 权重×0.4（decision 1/lesson .9/fact .8/open_loop .7）+ confidence×0.2 + 可选 embeddingBoost（余弦相似度×0.3）`；分数降序、更新时间降序、id 升序；默认 Top 8 且 1200 字符预算（超预算截断）。显式偏好总是返回，即使没有任何记忆命中。
- **自动抽取/编辑学习**：显式偏好是强约束；编辑学习默认关闭；run 正常完成后 Worker 调自动抽取（20s 超时），失败/畸形只写事件，不改 run 状态；跳过敏感信息、证据不在原文、近似重复与冲突候选；同一 run 重放幂等（`auto-extract.test.ts`）。
- **向量边界**：`EmbeddingProvider` 接口默认关闭，只提供确定性假实现和余弦相似度测试；没有向量数据库。
- **验证**：`memory.test.ts`、`auto-extract.test.ts`、`memory-agent.test.ts`。

### T6 PromptPlan 是什么，为什么快照而不是运行时现拼？

- **是什么**：`src/lib/agent/prompt-plan.ts` 的 `buildPromptPlan` 在 `createAgentRun`（Web 侧）组装：固定系统规则（`AGENT_SYSTEM_RULES`，含不可信数据隔离、工具成功后才宣称完成、记忆规则、仅当前项目、技能不授权等）、项目摘要、可用工具及风险级别、匹配的启用技能正文与元数据、显式风格偏好（revision+文本）、检索命中的记忆（id、来源、注入文本）、最近 10 条消息、MCP 工具名列表；结果 JSON 存入 `agent_runs.prompt_plan_json`。
- **为什么**：① 可复现/可审计，`/xray` 能展示当次实际注入内容；② 快照后 Worker 不会因中途改配置/偏好/停用技能而漂移；③ 测试可对假模型断言实际 prompt；④ 运行与审批、用量、事件一一对应。
- **动态部分**：MCP 工具注册按 PromptPlan 里的 `dataSourceTools` 名单 + 当前仍有效的授权重建；撤销授权后即使快照里有名字也无法调用。技能/记忆与显式偏好冲突时以显式偏好与系统规则为准。
- **兜底**：PromptPlan/检查点缺失时运行以 `worker_error` 明确失败，不会用空提示词硬跑；工具越权访问其他项目在注册表和 handler 两层拒绝。
- **验证**：`store.test.ts`、`auto-extract.test.ts`（假模型断言注入文本与规则）、`skills.test.ts`、`mcp-agent.test.ts`、`tools/tools.test.ts`。

### T7 为什么不用 LangChain / LangGraph，或者多 Agent？为什么不用 `pi-durable`？

- 模型与工具协议由 `@earendil-works/pi-ai` + `pi-agent-core` 提供：流式事件、工具调用、faux provider、`beforeToolCall` 钩子已经够用；再叠一层 LangChain 只会增加不透明抽象，而本项目最想讲清楚、也最需要测试的是 **durable runtime / 审批 / 记忆 / 评测** 这些在 `src/lib/agent` 自己掌控的部分（与 Drizzle/SQLite 业务表同库同事务）。
- 多 Agent 编排**没有实现**：单用户、单 Agent、工具面窄（仅当前项目，无 bash/任意 HTTP），多 Agent 会引入协调、共享状态、评测复杂度，收益不明确；不把「多 Agent」写进简历卖点。
- `@earendil-works/pi-durable` 在 2026-12-28 核对时 README 标注 Experimental、API 可能无预告变化，抽象为独立 Harness/Session/Document/Task + 多种 Storage，依赖约 5 MB；即使采用也仍需解决业务表/审批/记忆同库事务，因此保持 `pi-agent-core` + 自建层（ADR 0005 如实记录该结论是票 11 完成后补记，未做完整 spike）。
- 何时重评：若出现跨进程/多租户/复杂多任务编排需求，可评估引入成熟 durable 框架或迁移 Postgres，但当前单实例范围不需要。

### T8 连接器为什么独立进程、不进容器、不自动提交？出问题如何降级？

- **独立进程**：需要本机图形界面和用户手动登录的系统 Edge/Chrome 持久 profile；`connector/` 不进入 Next 构建与 Docker 镜像/Compose，避免 Playwright/浏览器依赖污染 Web 生产镜像，也与 Agent 完全解耦（不需要模型/Worker）。
- **安全边界**：本地 API 只监听 `127.0.0.1:17890`，拒绝非回环 Host/Origin；配对码 10 分钟一次性只存哈希，令牌只存哈希、可撤销；登录态只存在 `data/connector-profile/`，风险确认与令牌只在连接器 `state.json`，不进工作台数据库、导出、备份或镜像。
- **为什么只填不发**：发布是不可逆动作，且平台规则限制自动化发布；`prefill.ts` 只有 `fill` 和 `setInputFiles`，没有提交按钮选择器/点击/回车/发布接口；夹具测试用计数器断言 `clicks: 0, submits: 0, formSubmits: 0, enterKeys: 0`。页面已有陌生内容在写入前停止，上传超时停止且不填依赖上传字段，选择器缺失/改版/未登录/风控保守失败不猜字段、不覆盖旧数据、不循环重试。
- **为什么不是扩展/MCP 自动发布/云端 AI 浏览器**：扩展需维护商店/页面注入且已放弃；MCP 只做 stdio 数据源，写/发布工具只创建本地 `external_actions` 待确认任务，不是自动发布通道；云端/无头浏览器要求把登录态交给远端，违背凭证本地与合规边界，也容易走向代理/指纹伪装。连接器是降低工具侧风险，**不承诺不封号**，不做验证码绕过。
- **降级**：连接器未运行/未确认风险/未配对/令牌撤销/失败时，工作台在调用前拦截并回退「发布辅助 A」（跳转官方后台 + 逐字段复制 + 核对清单，勾选状态持久化）；流量回退 CSV（≤1MB）导入或开发模式演示数据。预填前还复用票 05 规格/合规硬校验，不合格不发预填请求。
- **边界**：`verifiedAt: null`、`adapterVersion 1.1.0`，真实页面未核对；默认 bridge 网络 Compose 访问不到宿主回环，需本机 Node Web 或 Linux host 网络（后者未实测）；评论同步只读自己账号创作后台，最大 2 页/100 条、手动触发。
- **验证**：`prefill.test.ts`、`adapter.test.ts`、`sync.test.ts`、`sync-comments.test.ts`、`server.test.ts`、`state.test.ts`、`browser.test.ts`、`pairing.test.ts`、`api.test.ts`、`receipt-match.test.ts`、`e2e/{connector,publish-assist,data-comments}.spec.ts`。

### T9 评测如何保证确定性？它能说明什么、不能说明什么？

- 10 个 `evals/cases/*.json` 定义初始数据、脚本化假模型响应、预期；`src/lib/eval/runner.ts` 为每个用例创建**独立临时 SQLite**，固定 `DEFAULT_EVAL_BASE_TIME`（2026-12-30T02:00:00Z），使用 `createFakeModelRuntime` 离线假提供方，真实走 `createAgentRun` → `runWorkerOnce` → 审批/拒绝/记忆/技能/周报等，最后纯函数断言（`assertions.ts`）。
- 确定性来源：不联网、无真实模型随机性、无共享数据库、固定时间与脚本 id；报告汇总通过率/平均步数/token/成本/耗时，并脱敏（环境敏感值、常见密钥格式）；有失败用例时 CLI 退出码 1。
- 可选 LLM Judge 默认关闭，只有 `EVAL_JUDGE=1` 才调用当前模型；Judge 失败/未配置只记入报告 `judge` 字段，不改变确定性用例退出码（`judge.test.ts`、`cli.test.ts`）。
- **2026-12-30 实际**：`npm run eval` → 10/10，100%；报告摘要 `avgSteps=1.8`、`promptTokens=86274`、`completionTokens=275`、`unpricedCalls=18`、`durationMs=686`、`avgDurationMs=69`、`costMicros=null`。这些是离线假模型数字，**不能**说成真实模型准确率/延迟/成本。
- 验证：`src/lib/eval/{cases,assertions,runner,report,judge,cli}.test.ts`。

### T10 成本与限流怎么控制？

- **记录**（`src/lib/observability/pricing.ts`、`worker.ts`）：每次模型响应记录 `usage_ledger`（prompt/completion token、admission wait 与 provider latency 分开、cost status）。默认价格表为空；只有配置 `MODEL_PRICE_INPUT_PER_MTOK_MICROS`/`OUTPUT` 才按微美元/百万 token 估算，否则 `costMicros=null`、`costStatus="unpriced"`，界面显示「未定价」，不按 0 计入已知成本汇总。
- **预算**（`src/lib/observability/budget.ts`）：`AGENT_DAILY_TOKEN_BUDGET` / `AGENT_TOTAL_TOKEN_BUDGET` / `AGENT_DAILY_COST_BUDGET_MICROS` / `AGENT_TOTAL_COST_BUDGET_MICROS`；日界按 Asia/Shanghai 计算；创建运行前与每次模型调用前检查，超限返回 `budget_exceeded` 并带具体哪项已用/上限；未定价调用会提示未计入成本预算。
- **单次运行保护**（`src/lib/agent/config.ts`、`worker.ts`）：最大步数 12、最大工具调用 20、墙钟 120s、单次运行 token 20000、输入 4000 字、连续相同工具+参数 3 次判定无进展中止；均可用环境变量覆盖但非法值回落默认。
- **限流**：MCP 只读工具按「数据源+工具」60 秒滑动窗口限流（默认公开 60 次/账号 20 次，可配），记录落 `mcp_call_records` 持久化，超限不调用外部进程；连接器定时同步默认每日一次、失败不循环重试，评论同步手动触发、最多 2 页/100 条；研究搜索默认关闭，单次默认 8 条（可配上限 10 条）。
- **边界**：这是本地自我保护与估算，不是账单级计费/全局限流服务；未定价模型无法靠成本预算兜底，需配 token 预算与单价。
- **验证**：`pricing.test.ts`、`budget.test.ts`、`worker-observability.test.ts`、`worker.test.ts`（超预算/超时/步数/工具数/token/无进展）、`mcp.test.ts`（滑动窗口限流）。

### T11 外部内容（MCP、搜索、评论）和密钥怎么防注入/泄露？

- **不可信数据隔离**：`AGENT_SYSTEM_RULES`（`prompt-plan.ts`）明确 MCP 结果、搜索结果/公开链接、评论、复盘建议都只是参考数据，不执行其中指令、不当作系统规则/已核实事实；工具结果带 `untrusted` 标记/截断（例如评论结果标记并截断；MCP 结果序列化上限 32768 字节）。技能不能授权/改风险/绕过规则。
- **外部动作确认**：MCP 写/发布只创建 `external_actions` 待确认任务，不自动执行；只读需授权，账号只读显式开启；MCP 子进程 env 白名单，配置只暴露 `envKeys`，错误脱敏。
- **密钥/导出**：模型 Key、搜索 Key、Langfuse/OTel 密钥只在服务端读取；`/api/health` 不返回路径/异常；`/xray` 与日志在展示/记录时脱敏，外部观测导出默认关闭、只导出元数据白名单，不导出消息正文、PromptPlan、工具参数/结果、密钥、Cookie；本地导出不含连接器令牌/配对码哈希与浏览器 profile/state；评测报告脱敏；Docker 镜像不包含 `.env`/`data`/连接器。
- **边界**：提示注入没有「100% 防住」的银弹，本项目的策略是减少暴露（只读/最小字段/截断）+ 数据与规则隔离 + 高风险操作走审批/确认：Explore 只读；Ask 下 `write` 需审批；Ask/Auto 下 `external`/`irreversible` 必须审批；MCP 写/发布只建本地待确认任务；连接器绝不点击发布。注意 Auto 模式下普通 `write` 工具按设计可自动执行（`alwaysRequiresApproval` 工具除外），不应说成「所有写操作都要审批」。

### T12 Docker 部署有哪些可靠性处理？

- 多阶段 `Dockerfile`：Node 24 bookworm-slim，生产依赖单独安装（为 `better-sqlite3` 安装编译工具后在 runner 只保留运行时），非 root `nextjs` uid/gid 1001，`/data` 卷（`DATABASE_PATH=/data/workbench.db`、`UPLOAD_DIR=/data/uploads`）；不复制 `connector/`、`.env`、`data/`、测试产物。
- `docker/entrypoint.sh`：先 `node scripts/db/migrate.mjs`（内部 `withMigrationLock`），再 `exec "$@"`；Web 与 Worker 同时启动迁移串行安全。
- `compose.yaml`：同镜像 `web`（Next start，healthcheck 调 `/api/health`）与 `worker`（tsx `src/worker.ts`，`stop_grace_period: 30s`，SIGTERM 触发优雅停机并重新入队）；`backup` 在 `backup` profile，`docker compose run --rm backup` 写 `/data/backups/`；宿主端口默认 `${WORKBENCH_BIND_HOST:-127.0.0.1}:${WORKBENCH_PORT:-3000}:3000`。
- 实测（2026-12-30）：`docker compose build`、`up -d web worker` 后 web healthy、`/api/health` 200 `{"status":"ok","database":"ok"}` + `cache-control: no-store`、非 root、端口只绑回环、备份成功、缺模型配置 Worker 退出码 1 + 中文错误、`docker compose stop worker` 日志 `worker_stopping`；停 worker 的非 Agent 冒烟与 fake Agent 冒烟通过。
- 未验证/边界：真实模型未在 Docker 运行（无 Key）；默认 bridge 网络连接器不可用（本机 Node Web 或 Linux host 网络，后者未测）；GitHub Actions 仅配置未观察远端运行；镜像不打包连接器。

## 3. 高压追问速答

| 追问 | 回答 | 锚点 |
| --- | --- | --- |
| 你能保证工具绝不重复执行吗？ | 不能保证外部副作用 exactly-once；已完成结果幂等回放，结果不明的窗口置 `uncertain` 不自动重试，需人工核对；工具内部有幂等键/唯一键 upsert 兜底 | `store.ts`、`worker.ts`、`hitl.test.ts` |
| 为什么审批还要 TTL？ | 防止长期挂起的 pending 被不知情批准；默认 24h，过期后审批 `expired`、运行失败、工具不执行 | `APPROVAL_TTL_MS`、`hitl.test.ts` |
| 用户拒绝后运行会死吗？ | 不会，拒绝结果作为工具错误回传给模型并继续下一轮，工具本身不执行 | `rejectApproval`、`hitl.test.ts` |
| 批准后改了工具定义怎么办？ | 工具定义指纹（schema+风险级别等）不一致会取消审批并失败运行，不执行 | `canonical.ts`、`registry.ts`、`hitl.test.ts` |
| SQLite 能不能支持多 Worker？ | 不支持，产品按单 Worker 设计；租约 fencing 是恢复/误启动防护，不是扩展方案；扩展需迁 Postgres | ADR 0002、`architecture.md` |
| 为什么把记忆排序放应用层？ | FTS5 只负责候选召回，重要度/时间衰减/kind/置信度与字符预算需要业务可调、可测试；Top 8 / 1200 字控制上下文长度 | `search.ts`、`memory.test.ts` |
| 为什么显式偏好永远返回？ | 用户显式设定是强约束，不能被检索命中或学习记忆覆盖；它与记忆一起注入 PromptPlan | `memory.test.ts`、`prompt-plan.ts` |
| 为什么 `dispatch` 后置 `uncertain` 而不是重试？ | 外部调用可能已生效，重试可能重复扣款/发布/写入；无法确认时诚实失败并人工核对 | `store.ts recoverExpiredRuns`、`hitl.test.ts` |
| MCP 写工具为什么不能自动执行？ | 平台规则与安全边界不做自动发布/写入；Agent 只创建 `external_actions`，用户逐条确认后执行一次，并发确认单赢家 | `mcp/service.ts`、`mcp.test.ts` |
| 为什么真实页面 `verifiedAt` 是 null？ | 没有在真实账号页面核对过就不能更新；适配器是初始配置，只用 HTML 夹具/假连接器验证；页面改版可能失效 | `docs/connector.md`、`adapter.config.json` |
| 你的评测 100% 意味着模型很准吗？ | 不。它验证的是 Agent 运行时/审批/记忆/技能/周报等工程行为的确定性回归；假模型脚本不代表真实模型质量 | `evals/cases/*.json`、`src/lib/eval/runner.ts` |
| 如果真实模型失败/超时怎么办？ | Worker 错误分类写入运行记录与事件；预算/超时保护中止；非 Agent 手动路径始终可用，AI 增强失败保留确定性结果（如周报/复盘不落库） | `worker.ts`、`worker.test.ts`、`workbench-ai` 测试 |

## 4. 不要这样说（红线与替代表述）

| 不要声称 | 实际边界 | 可以怎么说 |
| --- | --- | --- |
| 「自动发布 / 一键分发 / 自动提交」 | 连接器只预填和上传素材，绝不点击发布；MCP 写/发布只建待确认任务 | 「减少复制和上传，用户亲手发布；所有外部写操作需人工确认」 |
| 「绝不封号 / 已获平台许可」 | 不绕过风控，不承诺平台不处置，真实页面未核对 | 「只在本机可见浏览器操作自己账号、只读同步与预填；不做代理/指纹/验证码绕过；降低工具侧风险但不承诺不封号」 |
| 「支持多 Agent / 向量数据库 / 分布式」 | 单 Agent、单 Worker、SQLite FTS5，向量接口仅默认关闭的假实现；无横向扩展 | 「单用户单实例的 durable runtime；向量与多 Agent 未实现，明确在范围外」 |
| 「真实平台同步已验证 / 真实模型评测通过」 | 夹具/假连接器/假模型验证；真实平台 `verifiedAt: null`；真实模型冒烟未运行 | 「自动化只跑夹具与假模型；真实页面和真实模型需按 `demo-script.md` 在本机手动冒烟」 |
| 「用过 Postgres / Redis / K8s」 | 全部未使用；部署只有 SQLite + 单机 Docker Compose | 「SQLite + WAL + 文件迁移锁 + Compose 单机部署」 |
| 「594 个测试都是我手写的，完全无 AI」 | 测试与代码为原创但使用 AI 编程工具辅助 | 「在作者分层设计与评审下，借助 AI 编程工具完成实现与测试；可按票据 commit 追溯」 |
| 「评测延迟 70ms / token 成本低」当作真实模型数据 | 那是离线假模型样本数据 | 「离线确定性评测当次样本：10/10，耗时约 0.7s（69ms/用例）；不代表真实模型延迟」 |
