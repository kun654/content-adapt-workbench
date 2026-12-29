# Claim–Evidence 证据账本

> 原则：每条简历/面试声明都必须能落到本仓库的真实代码、测试或命令输出；无法验证的数字与能力不写。
> 核验日期：2026-12-30。环境：Windows 11 Home China 10.0.22631、Node v24.21.0；依赖版本见 `package.json`（Next 16.5.3、React 19.3.1、`better-sqlite3` 13.2.0、Drizzle ORM 0.45.4、`@earendil-works/pi-ai`/`pi-agent-core` 1.12.0、Vitest 5.1.2、Playwright 1.66.1）。测试/评测数字以本机当次实际输出为准，代码或测试增减后需重跑更新。

## 1. 验证门禁数字（可复现）

| 命令 | 2026-12-30 实际结果 | 说明 |
| --- | --- | --- |
| `npm run typecheck` | 通过 | `tsc --noEmit` |
| `npm run lint` | 通过（0 error / 0 warning） | ESLint |
| `npx vitest run` | **97 个测试文件、594 个测试全部通过** | 临时 SQLite/夹具/假实现，不联网 |
| `npm run build` | 通过 | Next 生产构建；仅既有 Turbopack `skills` 目录追踪 warning |
| `npm run eval` | **10/10 通过（失败 0，通过率 100.0%）** | 报告写入 `.tmp/eval-report.json`、`.tmp/eval-report.md`（运行后清理） |
| `npx playwright test` | **35 个 E2E 通过（2.5m）** | Windows 默认系统 Edge；假连接器 + 离线 fake 模型，不访问真实平台 |
| Docker Compose（2026-12-30 实测，Docker 29.10.2 / Compose v5.8.1） | `docker compose build`、`up -d web worker`、`/api/health` 200、备份、缺配置 Worker 退出码 1、优雅停机、仅 Web 非 Agent 冒烟、fake 模型 Agent 冒烟均通过 | 容器/卷/镜像已清理；真实模型未运行 |
| `npm run eval` 报告摘要（当次样本） | `total=10, passed=10, failed=0, passRate=1, avgSteps=1.8, promptTokens=86274, completionTokens=275, costMicros=null, unpricedCalls=18, durationMs=686, avgDurationMs=69` | **离线确定性假提供方**数据，18 次假模型调用未配置单价；不是真实模型效果/延迟/成本基准 |

**不要写进简历的数字**：真实模型准确率、封号率/降风险百分比、节省时间百分比、真实用户数/营收、生产 QPS/并发、真实平台同步成功率、真实 OTel/Langfuse 链路延迟——本仓库均未实测。

## 2. 声明与证据逐条对应

### C1 非 Agent 功能独立可用，不依赖模型 Key / Worker / 真实连接器

- **声明**：Web 端内容项目、平台版本、素材/发布包、规格与合规检查、日历/回执、流量 CSV、仪表盘、确定性周报、发布辅助 A 在未配置模型、未启动 Worker 时可完整使用；Agent 是可选外层。
- **代码**：`src/lib/{projects,content,assets,publish,traffic,report,connector,research,comments,review,data}` 领域服务；`src/app/**` 页面/Server Actions/Route Handlers；`src/lib/agent/tools/*` 仅薄封装调同一套领域服务。
- **测试/命令**：`src/lib/ai/boundary.test.ts`（静态检查非 Agent 模块与 `lib/memory` 不 import `lib/agent`/`lib/ai`/`lib/workbench-ai`/pi/模型 SDK；客户端组件不直接 import）；`src/lib/publish/boundary.test.ts`、`src/lib/traffic/boundary.test.ts`、`src/lib/connector/boundary.test.ts`；非 Agent E2E：`e2e/projects.spec.ts`、`e2e/content.spec.ts`、`e2e/checks.spec.ts`、`e2e/calendar.spec.ts`、`e2e/dashboard-report.spec.ts`、`e2e/publish-assist.spec.ts` 等（不启动 Worker）；Docker 实测停掉 worker 后仅用 Web 完成新建项目、版本保存/检查、发布包、排期/回执、日历、数据大屏、周报、CSV 导入 777 条（2026-12-30）。
- **口径/边界**：Playwright 全局 `webServer` 设 `MODEL_PROVIDER=fake`（默认 fake）以支持页面内 AI 按钮，非 Agent 用例本身不调用模型、不启动 Worker、不访问真实模型或平台；不要把「无 Worker E2E」说成「所有 E2E 都完全不配置模型环境变量」。

### C2 SQLite + WAL + FTS5 + 并发安全迁移

- **声明**：全量 SQLite（`better-sqlite3` + Drizzle），WAL、busy_timeout 5000、外键开启、`synchronous=NORMAL`；中文记忆用 FTS5 trigram，短查询回退 LIKE；Web/Worker 并发启动用跨进程迁移锁避免 `SQLITE_BUSY`；在线备份用 `VACUUM INTO`。
- **代码**：`src/lib/db/index.ts`、`src/lib/db/schema.ts`、`src/lib/db/migrations.ts`、`scripts/db/migrate.mjs`、`scripts/db/backup.mjs`、`src/lib/memory/search.ts`、`drizzle/*.sql`（17 个迁移）、`src/lib/data/clear.ts`（37 张应用表清单）、`src/lib/data/export.ts`（33 组导出数据）。
- **测试/命令**：`src/lib/db/database.test.ts`（断言 WAL/busy_timeout/foreign_keys/synchronous 与重开持久化）；`src/lib/db/deploy-scripts.test.ts`（4 个并发子进程执行 `scripts/db/migrate.mjs` 共用临时库：全部退出 0、迁移记录数等于迁移文件数、无残留锁文件；`backup.mjs` 默认目录级备份可读）；`src/lib/memory/memory.test.ts`「中文三字以上短语命中 FTS；短查询回退子串 LIKE」；`src/lib/data/data.test.ts` 清空表清单覆盖断言。
- **口径/边界**：单实例、写串行化；不支持多实例水平扩展，不支持网络文件系统卷；未使用 Postgres/Redis。

### C3 Durable Agent Runtime：队列、租约 fencing、检查点、预算与崩溃恢复

- **声明**：运行账本（`agent_runs`/`agent_jobs`/`agent_run_events`/`tool_calls`/`approvals`/`usage_ledger`）+ `BEGIN IMMEDIATE` 认领 + `owner`/`attempts` 租约 fencing + 心跳 + 检查点 + 已完成工具幂等回放；优雅停机与租约过期可恢复且不重复执行已完成工具；执行中有 `dispatching` 工具/审批时崩溃置 `uncertain` 不自动重试。
- **代码**：`src/lib/agent/store.ts`（`createAgentRun`/`claimNextJob`/`recoverExpiredRuns`/`markToolCallDispatchingFenced`/`finishToolCallFenced`/`saveCheckpointFenced`）、`src/lib/agent/fencing.ts`（`assertLeaseTx`/`fencedWrite`/`heartbeatLease`/`LeaseLostError`）、`src/lib/agent/state.ts`（运行/工具/审批转移表）、`src/lib/agent/worker.ts`（`runWorkerOnce`/`beforeExecute`/预算与无进展保护）、`src/lib/agent/config.ts`（默认：`maxSteps=12`、`maxToolCalls=20`、`wallTimeoutMs=120000`、`maxRunTokens=20000`、`maxInputChars=4000`、`noProgressThreshold=3`、`leaseMs=30000`、`heartbeatMs=10000`、`pollMs=1000`）、`src/lib/agent/events.ts`、`src/app/api/runs/**`（创建/查询/审批/取消/SSE）、`src/worker.ts`。
- **测试/命令**：`src/lib/agent/worker.test.ts`（「运行中租约被接管后旧 Worker 立即停止写入并返回 lease_lost」「优雅停机把运行重新入队，重启后从检查点续跑且不重复执行已完成工具」「回收过期租约后由新 Worker 从检查点恢复并跳过已完成工具调用」、预算/超时/最大步数/最大工具数/token/重复无进展各用例）；`src/lib/agent/fencing.test.ts`（心跳更新 job+run 到期时间、旧租约的检查点/事件/用量/工具/心跳写入全部被拒且数据库无变化、错误 owner/attempts 校验失败）；`src/lib/agent/state.test.ts`；`src/lib/agent/worker-cli.test.ts`（缺模型配置中文错误并以非零退出、不创建数据库）；`src/lib/agent/worker-heartbeat.test.ts`；`src/lib/agent/worker-observability.test.ts`。
- **口径/边界**：外部副作用在「已发出但结果尚未落库」时崩溃仍属至少一次，系统用 `dispatching → uncertain`、审批快照、幂等键与人工核对兜底，不宣称 exactly-once 外部调用；不支持多 Worker 横向扩展。

### C4 人工审批（HITL）：权限模式、不可变快照、单赢家 dispatch、过期与不确定

- **声明**：Explore/Ask/Auto × `read/draft/external_read/write/external/irreversible` 权限矩阵；`beforeToolCall` 拦截写/外部工具；批准/拒绝/取消/过期/不确定状态机；24h TTL；审批快照与工具定义指纹校验；批准后只按快照执行一次；取消、过期、指纹变化、旧 Worker 写入均被拒。
- **代码**：`src/lib/agent/permissions.ts`（`decideToolPermission`）、`src/lib/agent/approvals.ts`（`APPROVAL_TTL_MS=24h`、`requestApprovalFenced`、`approveApproval`、`rejectApproval`、`cancelRun`、`getRunStatusView`、`claimApprovalDispatchFenced`、`completeApprovalFenced`、`executeSnapshotTool`）、`src/lib/agent/canonical.ts`、`src/lib/agent/tools/registry.ts`、`src/lib/agent/worker.ts`、`src/app/api/runs/[id]/approvals/**`、`src/lib/agent/state.ts`。
- **测试/命令**：`src/lib/agent/permissions.test.ts`（模式矩阵/proposalOnly/alwaysRequiresApproval/工具定义指纹）；`src/lib/agent/hitl.test.ts`（Ask 暂停不执行；批准后按快照只执行一次；恢复忽略检查点篡改参数；拒绝后回传拒绝结果且不执行；Explore 直接拦截；Auto 仍拦截 external/irreversible；过期后不能批准/取消；取消与批准单赢家；指纹变化拒绝 dispatch；dispatch 前租约过期恢复执行一次；dispatch 后崩溃置 uncertain 不重试；旧 Worker 写 dispatch/结果/检查点/审批/事件均被 fencing 拒绝）；`src/lib/agent/approvals-api.test.ts`；`src/lib/agent/approval-trace.test.ts`。
- **口径/边界**：`uncertain` 后不支持修改参数复用旧审批，需核对后重新发起；`paused` 在状态表中保留转移，当前没有独立的暂停按钮入口；审批卡片位于项目页/Agent 页侧边栏，非独立工作流引擎。

### C5 分层长期记忆：显式偏好、CAS、幂等、来源、软删除、排序与注入

- **声明**：显式风格偏好 + 记忆条目（`fact/decision/lesson/open_loop`，全局/项目）；revision 乐观并发（CAS）冲突保留用户草稿；`idempotency_key` 幂等重放与冲突检测；来源字段由服务端封装，拒绝伪造；版本历史与 tombstone 软删除并移出 FTS；检索按重要度、时间衰减（30 天半衰期）、kind 权重、置信度打分，Top 8 与 1200 字符预算，显式偏好始终注入；自动抽取/编辑学习可关闭且不覆盖显式偏好。
- **代码**：`src/lib/memory/{entries,preferences,search,prompt-injection,edit-learning,auto-extract,embeddings}.ts`、`src/lib/db/schema.ts`（`style_preferences`、`memory_entries`、`memory_versions`、FTS5 `memory_fts`）、`src/app/actions/memory.ts`、`src/app/(main)/settings/memory/page.tsx`、`src/lib/agent/tools/memory.ts`、`src/worker.ts`（run 完成后自动抽取，失败只写事件不改运行状态）。
- **测试/命令**：`src/lib/memory/memory.test.ts`（偏好 revision 递增/伪造字段拒绝/CAS 冲突返回草稿与最新版本；创建/更新 CAS/幂等/软删除 tombstone；FTS 中文短语与短查询 LIKE；排除软删除与过期；Top K 8 与字符预算；重要度/时间衰减/kind 排序；显式偏好总是返回；向量确定性假实现与默认关闭；PromptPlan 注入；编辑学习默认关闭与幂等）；`src/lib/memory/auto-extract.test.ts`（未启用/模型不可用/非 done 零模型调用；成功写入 `auto_extracted` 与事件且不改显式偏好；失败只写 `memory.extraction_failed`；敏感信息/证据不在原文/重复冲突跳过；同一 run 重放幂等）；`src/lib/agent/memory-agent.test.ts`。
- **口径/边界**：向量接口默认关闭，只实现确定性假 embedder，不声称接入了真实向量数据库/语义检索；自动抽取与编辑学习依赖模型/规则，失败降级不破坏主流程。

### C6 PromptPlan 快照、声明式技能与 MCP 外部数据源

- **声明**：每次运行在创建时组装 PromptPlan（系统规则、项目摘要、工具及风险、启用技能正文/元数据、显式偏好、已检索记忆 id 与来源、最近 10 条消息、MCP 工具名）并作为 JSON 快照存入运行；Worker 按快照与当前有效授权注册 MCP 工具；5 个内置技能可解析/幂等同步/启停/版本化；MCP 只接 stdio，区分公开只读/账号只读/写/发布，公开只读默认放行、账号只读需显式开启并持久化限流（默认每 60 秒公开 60 次/账号 20 次），写/发布只创建本地待确认任务，确认后只执行一次，异常/超时置 uncertain 不重试。
- **代码**：`src/lib/agent/prompt-plan.ts`（`AGENT_SYSTEM_RULES`、`buildPromptPlan`）、`src/lib/agent/store.ts`（`promptPlanJson` 落库）、`src/lib/agent/worker.ts`（按 `promptPlan.dataSourceTools` 重建动态注册表）、`src/lib/skills/{parse,service,labels}.ts`、`skills/*.md`（5 个内置技能）、`src/lib/mcp/{config,client,policy,service,labels}.ts`、`src/lib/agent/tools/mcp.ts`、`src/lib/agent/tools/index.ts`（`createDefaultToolRegistry` 共 28 个内置工具）、`src/lib/agent/tools/registry.ts`（工具定义指纹/统一结果）、`scripts/mcp-fixture-server.mjs`。
- **测试/命令**：`src/lib/agent/store.test.ts`、`src/lib/memory/auto-extract.test.ts`（假模型断言注入的显式偏好/记忆与固定规则）、`src/lib/skills/skills.test.ts`（解析校验、幂等同步 5 个内置技能且不覆盖修改、自定义版本历史、按场景/平台注入与停用）、`src/lib/mcp/mcp.test.ts`（配置只暴露 env 键名；测试连接与脱敏；公开只读默认放行/账号只读需显式开启；持久化滑动窗口限流；isError/截断/超时/抛错脱敏并审计；写入/发布提议只创建本地任务；确认只执行一次、并发只执行一次、拒绝/过期不可确认、撤销授权不可执行、异常/超时置 uncertain 不重试）、`src/lib/mcp/mcp-agent.test.ts`、`src/lib/agent/tools/tools.test.ts`（工具注册与参数校验、越权项目拒绝）、`e2e/skills-data-sources.spec.ts`。
- **口径/边界**：MCP 仅支持 stdio，未接 HTTP/SSE；真实外部 MCP 服务器的兼容性需用户自行配置验证；自动化只用仓库夹具服务器。技能只作建议，不能授予权限/改风险级别/绕过系统规则。

### C7 本地创作浏览器连接器：只读同步、预填绝不提交、令牌可撤销、保守失败与降级

- **声明**：连接器是独立本机进程（Playwright，系统 Edge/Chrome 持久 profile，可见窗口非 headless）；本地 API 只监听 `127.0.0.1:17890` 并拒绝非回环 Host/Origin；配对码 10 分钟一次性且只存哈希，访问令牌可撤销；只读同步自己账号 4 平台的流量与评论；发布页预填只 `fill` + `setInputFiles`，绝不点击提交/发布、不触发回车、不调用发布接口；页面已有陌生内容/选择器缺失/上传超时/登录过期/风控时保守失败并回退 A 路径；回执唯一命中才写；浏览器 profile 与连接器状态不进数据库/导出/备份/Docker 镜像。
- **代码**：`connector/{index,server,browser,state,sync,sync-comments,runtime,lock,workbench-client}.ts`、`connector/adapters/common/{adapter,prefill,comments,receipt-match,config,normalize,extract,page,errors}.ts`、`connector/adapters/<platform>/adapter.config.json` 与夹具、`src/lib/connector/{pairing,ingest,receipt,client,validation}.ts`、`src/lib/publish/prefill.ts`、`src/lib/publish/assist.ts`、`src/app/api/connector/{pair,ingest,comments,receipt}/route.ts`、`src/app/(main)/settings/connections/page.tsx`、`src/components/publish/*`、`docs/connector.md`、`e2e/fake-connector.mjs`。
- **测试/命令**：`connector/adapters/common/prefill.test.ts`（4 平台夹具：逐字段预填、只填白名单、等待上传、重复预填不重复写入；**断言 `clicks: 0, submits: 0, formSubmits: 0, enterKeys: 0`**；陌生内容写入前停止；选择器缺失/结构不匹配报错；上传超时；素材路径穿越/绝对路径/符号链接拒绝）；`connector/adapters/common/adapter.test.ts`（提取/登录/风控/改版/空列表保守失败/配置驱动）；`connector/sync.test.ts`、`connector/sync-comments.test.ts`（确认空列表才写成功空批次、无法确认不写、失败不带记录、回传失败中文错误）；`connector/server.test.ts`（只监听 127.0.0.1、拒绝非回环 Host/Origin、未确认风险拒绝配对/登录/同步/预填、白名单平台）；`connector/state.test.ts`；`connector/browser.test.ts`；`src/lib/connector/pairing.test.ts`（配对码只存哈希/10 分钟/一次性；令牌撤销立即失效）；`src/lib/connector/api.test.ts`（回环 Host、配对码一次性、ingest 401/400、批次幂等、失败批次夹带记录拒绝、评论批次校验）；`src/lib/publish/prefill.test.ts`、`src/lib/connector/receipt.test.ts`、`src/lib/connector/boundary.test.ts`；E2E `e2e/connector.spec.ts`、`e2e/publish-assist.spec.ts`、`e2e/data-comments.spec.ts`（假连接器 + 离线夹具）。
- **口径/边界**：4 平台适配器为初始配置，`adapterVersion` 1.1.0、`verifiedAt` 全部 `null`，**未在真实平台页面核对**；自动化不访问真实平台。只支持单账号、4 平台；不承诺页面结构长期不变/不封号；不使用扩展；默认 bridge 网络的 Compose 无法访问宿主回环连接器，需本机 Node Web 或 Linux `network_mode: host`（后者未实测）。

### C8 可观测 `/xray`、成本账本、预算与脱敏导出

- **声明**：`/xray` 列表与 `/xray/[runId]` 详情展示运行时间线、PromptPlan 快照、工具参数/结果、审批、模型用量、延迟拆分与预算；结构化 JSON 日志；可选 OTel/Langfuse 导出默认关闭（`OBSERVABILITY_EXPORT=off`），仅显式配置齐全时启用，元数据白名单、密钥隔离；未定价模型成本为 `null`/「未定价」，不按 0 计入；预算分每日（Asia/Shanghai）/总 token/成本，创建运行与每次模型调用前检查。
- **代码**：`src/lib/observability/{xray,pricing,budget,display,logger,redact,trace-exporter}.ts`、`src/app/xray/page.tsx`、`src/app/xray/[runId]/page.tsx`、`src/components/xray/*`、`src/lib/agent/approval-trace.ts`、`src/worker.ts`、`src/lib/agent/worker.ts`。
- **测试/命令**：`src/lib/observability/xray.test.ts`、`pricing.test.ts`（默认价格表为空/未定价 null/配置单价换算）、`budget.test.ts`（上海日界、四类预算超限、未定价提醒）、`redact-logger.test.ts`（脱敏/白名单）、`trace-exporter.test.ts`（假导出器与本地 mock HTTP、零网络/失败不阻塞）、`src/lib/agent/worker-observability.test.ts`、`src/lib/agent/approval-trace.test.ts`、`e2e/xray.spec.ts`（自启 fake Worker 验证审批后 `/xray` 详情与列表筛选，含 390px）。
- **口径/边界**：真实 OTel/Langfuse 后端未联网冒烟；成本为估算展示，不承诺账单精度；未配置价格时所有调用未定价，成本预算无法替代 token 预算。

### C9 评测框架与 Golden Cases（确定性、隔离、报告）

- **声明**：10 个 JSON Golden Cases 覆盖审批保存母稿、四平台版本生成、拒绝写工具不执行、Explore 拦截写、Auto 写工具仍需审批、记忆注入、技能启用/停用注入、周报流量数据、Agent 保存记忆工具；每个用例临时 SQLite、固定时间、离线假模型脚本，真实走 `runWorkerOnce` 与断言；失败退出码非零；报告 JSON/Markdown 脱敏；可选 LLM Judge 默认关闭。
- **代码**：`evals/cases/01-ask-save-master-draft.json` … `10-agent-save-memory-tool.json`、`src/lib/eval/{cases,assertions,runner,report,judge,cli,suite}.ts`、`scripts/run-eval.ts`、`src/lib/ai/runtime.ts`（faux provider）。
- **测试/命令**：`src/lib/eval/{cases,assertions,runner,report,judge,cli}.test.ts`；`npm run eval` 实际输出「评测完成：10/10 通过（失败 0，通过率 100.0%）」（2026-12-30）；报告摘要见第 1 节。
- **口径/边界**：验证的是工程行为与回归（确定性），不衡量真实模型写作质量；`EVAL_JUDGE=1` 才会调用当前模型 Judge，失败只记报告、不改变确定性用例退出码；未运行真实模型评测。

### C10 本地数据导出与清空、项目删除

- **声明**：设置页导出 JSON 覆盖 33 组业务/运行/记忆/技能/研究/评论数据；`data_sources` 仅导出 `transport/command/args/envKeys` 且错误脱敏；不含 `connector_tokens`/`connector_pairing_codes`/`agent_workers`/`accounts`、连接器 profile/state 或环境密钥；清空需同源校验（`Host` 头为准）与严格二次确认文本，单事务清 37 张应用表（含连接器令牌/配对码）与 `memory_fts`，再清上传目录；文件清理失败不回滚数据库并提示；删除单项目级联清理项目级记忆 FTS 与上传目录。
- **代码**：`src/lib/data/{export,clear,projects,request,validation}.ts`、`src/app/actions/data.ts`、`src/app/api/data/export/route.ts`、`src/components/data/data-management-panel.tsx`、`src/app/(main)/settings/data/page.tsx`、`src/lib/assets/storage.ts`、`src/lib/projects/service.ts`。
- **测试/命令**：`src/lib/data/data.test.ts`（7 测试：同源来源校验/清空确认参数/表清单覆盖/导出含项目偏好记忆运行且不含密钥与令牌哈希/导出路由下载/单事务清空并删除上传与令牌后重开为空/单项目删除级联）；`e2e/zz-data-export-reset.spec.ts`（3 E2E，文件名 `zz-` 排最后避免清空共享 E2E 库影响其他 spec）。
- **口径/边界**：清空不删除连接器浏览器 profile 与 `data/connector/state.json`，需连接器侧单独处理；清空后规则种子/内置技能下次访问幂等补种。

### C11 Docker Compose 一键部署、健康检查与 CI

- **声明**：多阶段 `Dockerfile`（Node 24、非 root `nextjs` uid 1001、`/data` 卷，不复制连接器/`.env`/`data`/测试产物）；`compose.yaml` 以同一镜像运行 `web`、`worker`、可选 `backup`（profile），默认只绑定宿主 `127.0.0.1`；入口脚本先以跨进程文件锁运行迁移；`/api/health` 以 `SELECT 1` 探测并返回 `no-store`，失败 503 不泄露细节；Worker 优雅停机（SIGTERM 等待 30s）与缺配置退出；`VACUUM INTO` 备份；GitHub Actions CI 配置 typecheck/lint/Vitest/build/Playwright/eval。
- **代码**：`Dockerfile`、`.dockerignore`、`docker/entrypoint.sh`、`compose.yaml`、`src/app/api/health/route.ts`、`src/lib/db/migrations.ts`、`scripts/db/{migrate,backup}.mjs`、`.github/workflows/ci.yml`、`playwright.config.ts`（`PLAYWRIGHT_CHANNEL` 覆盖，Windows 默认 msedge，CI 用 Chromium）。
- **测试/命令**：`src/app/api/health/route.test.ts`（200/503/`no-store`）；`src/lib/db/deploy-scripts.test.ts`（4 进程并发迁移与备份）；`src/lib/agent/worker-cli.test.ts`；2026-12-30 Docker 实测（见第 1 节与 `docs/status.md`）：构建成功、`web` healthy、worker `worker_started`、两容器入口均输出「数据库迁移完成」、`id` 为 `uid=1001(nextjs)`、仅 `127.0.0.1:3000`、`docker compose run --rm backup` 生成 `/data/backups/workbench-<UTC>.db`、`docker compose stop worker` 日志含 `SIGTERM` 触发的 `worker_stopping`、停 worker 时非 Agent 冒烟通过、默认 fake worker Agent 冒烟通过。
- **口径/边界**：真实模型冒烟未运行（环境无 Key）；Linux 宿主 `network_mode: host` 连接器未实测；GitHub Actions 工作流已写入仓库，但本次未观察远端 Actions 运行结果；本地已按相同命令验证。

### C12 创作者闭环扩展（选题研究 / 评论只读同步 / 单篇复盘）

- **声明**：选题研究默认离线（`RESEARCH_SEARCH_PROVIDER=off`），可配置公开搜索 Provider（`fake`/`tavily`/`brave`），公开链接解析只接受 http/https 公网 HTML（SSRF/重定向逐跳校验、512KB、超时），结果作为不可信外部数据；评论只读同步自己账号 4 平台创作后台可见评论，确定性规则 `rules-v1` 分类、人工转灵感，不做自动回复/点赞/私信/删除；单篇复盘只读本地数据，确定性规则 `review-rules-v1`，无数据不调用模型、不编造未同步流量，AI 建议可选且失败/畸形/编造数字降级不落库。
- **代码**：`src/lib/research/{config,provider,public-work,service}.ts`、`src/lib/comments/{ingest,insights,service,validation}.ts`、`src/lib/review/{build,service}.ts`、`src/lib/workbench-ai/review.ts`、`src/lib/agent/tools/{research,comments,review}.ts`、对应页面 `/research`、`/comments`、项目页复盘区、迁移 `0013`–`0015`。
- **测试/命令**：`src/lib/research/research.test.ts`、`e2e/research-inspiration.spec.ts`、`src/lib/comments/comments.test.ts`、`connector/sync-comments.test.ts`、`e2e/data-comments.spec.ts`、`src/lib/review/review.test.ts`、`e2e/project-review.spec.ts`、`src/lib/agent/tools/{research-agent,comments-agent,review-agent}.test.ts`。
- **口径/边界**：真实 Tavily/Brave 搜索未验证；公开作品解析仅支持公开静态 HTML；4 平台评论页选择器 `verifiedAt: null`；AI 复盘/增强周报/平台版本的真实模型效果未验证。

## 3. 参考项目设计 vs 本项目原创实现

**总原则**：参考项目仅借鉴设计思路、状态机与公开产品形态；**未复制第三方代码、选择器或页面脚本**，不 fork、不使用对方名称/商标。自动化测试与文档为原创。开发过程使用 AI 编程工具（Claude Code）辅助，由作者主导设计、定稿与验证；公开投递时的措辞由用户最终确认。

| 主题 | 参考来源（许可）与借鉴点 | 本项目原创实现（落盘证据） |
| --- | --- | --- |
| Durable Runtime | OpenDot（MIT）：审批状态机、单赢家 dispatch、`uncertain` 不自动重试、元数据白名单观测；pi-coding-agent 设计清单：事件日志、幂等重放、无进展保护、预算/错误分类、确认门 | `src/lib/agent/{store,fencing,state,approvals,worker,events,permissions,canonical,prompt-plan}.ts`、`src/worker.ts`、迁移 0008/0009/0010、对应测试（`worker.test.ts`、`hitl.test.ts`、`fencing.test.ts` 等） |
| SQLite 运行时与记忆 | miniclaw（MIT）：SQLite 兼容层、WAL/busy_timeout/`VACUUM INTO`、FTS5 trigram、记忆 revision/CAS/provenance/versions/tombstones/幂等、PromptPlan 与技能解析 | `src/lib/db/*`、`src/lib/memory/*`、`src/lib/skills/*`、迁移 0001–0017、`src/lib/db/migrations.ts` 文件迁移锁、对应测试（`memory.test.ts`、`auto-extract.test.ts`、`deploy-scripts.test.ts`） |
| 权限模式 | craft-agents-oss（Apache-2.0）：Explore/Ask/Auto 权限模式、`beforeToolCall` 拦截、会话/事件持久化 | `src/lib/agent/permissions.ts`、`src/lib/agent/worker.ts` 的 `beforeToolCall` 集成、权限矩阵测试；仅保留本项目的工具面白名单（无 bash/任意 HTTP） |
| 架构与可观测/评测 | AiNativeDianping（本地参考副本无根 LICENSE，仅架构参考）：Run Ledger、HITL、`uncertain` 对账、`/xray`、评测脚本 | `src/lib/observability/*`、`src/lib/eval/*`、`src/app/xray/*`、`evals/cases/*.json`；未照搬其五策略/多 Agent/加密审批基础设施 |
| 产品形态与预填思路 | 麦田（主仓库 MIT；发布助手仓库 Apache-2.0，仅公开设计借鉴）：首页仪表盘 + Agent 侧边栏、适配器分层、预填前校验、上传等待、保守失败、状态展示 | 完整自研 `src/lib/content`/`publish`/`traffic`/`report`、`connector/` 独立进程与 4 平台夹具/配置、`docs/design-system.md`；未复制代码/选择器/页面脚本 |
| Agent 框架 | `@earendil-works/pi-ai` 与 `pi-agent-core`（MIT，直接依赖）：模型/事件/工具协议与 Agent 循环 | 依赖包本身非本项目代码；本项目自研 durable layer、审批、记忆、工具集（28 个内置工具）、连接器、评测与部署 |

**未实现、不得作为卖点**：多 Agent 编排、向量数据库/真实语义检索、横向扩展/多实例、Postgres/Redis、扩展/写型 MCP 自动发布、自动提交/发布、跳过验证码/风控、无头或云端浏览器、真实平台页面已核对、真实模型基准分数、真实用户增长/营收、不封号保证。

## 4. 使用方式

- 面试/简历引用某条声明前，先看对应「口径/边界」；被追问实现细节时直接打开代码证据与测试名。
- 代码变化后重跑 `npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npm run eval`、`npx playwright test`，更新第 1 节数字与日期；不要保留过期数字。
- 简历三版见 [`resume.md`](resume.md)，面试问答见 [`interview-qa.md`](interview-qa.md)，演示脚本见 [`demo-script.md`](demo-script.md)，架构讲解见 [`architecture.md`](architecture.md)。
