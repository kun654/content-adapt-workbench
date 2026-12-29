# 新窗口接手提示词

把下面整段粘贴给新窗口即可快速理解项目与开发流程。工作目录：`D:\myviewer\mattpocock`。

```text
你在 D:\myviewer\mattpocock 接手「自媒体内容运营 Agent 工作台」项目。开始任何改动前，先读项目根目录 CLAUDE.md（开发流程与全局约定）、docs/development-workflow.md、docs/status.md、docs/architecture.md、.scratch/content-adapt-workbench/spec.md 和你要做的票（.scratch/content-adapt-workbench/issues/NN-*.md）。

一、项目定位
- 开源 MIT、完全免费、单用户本地部署、免登录/注册/会话；同时是后端/Agent 应用开发简历与求职作品集。
- 技术栈：Next.js 16.5.3（App Router/Server Actions）、React 19.3.1、TypeScript、Tailwind 4.3.3 + shadcn/ui、Zod 4.6.7、Drizzle ORM 0.45.4 + drizzle-kit 0.31.11、better-sqlite3 13.2.0（SQLite WAL）、Vitest 5.1.2、Playwright 1.66.1（E2E 用系统 Edge；连接器用可见窗口系统 Edge/Chrome）、Node 24.21.0、Windows Git Bash。
- 路线：非 Agent 功能优先，Agent 可插拔（ADR 0004）。M0 票 01–09、M1 票 10–13、M2 票 14–15、M3 票 16、17、18 已完成；M5 票 22（选题研究与灵感池）、票 23（评论只读同步与评论洞察）、票 24（单篇内容复盘闭环）已完成；票 19（本地数据导出与清空）、票 20（开源发布、Docker 一键部署与 CI）与票 21（求职材料 `docs/career/`）已完成；另完成票 25（代码审查与目录结构优化）、票 26（UI 信息架构重构：四主菜单 + 设置中心 + 演示数据大屏/热榜/行业新闻，仅 UI 不改业务）、票 27（演示区仅开发模式展示、生产构建显示待接入）与票 28（按 Apple Design Skill 统一全站视觉样式，保持现有布局）。

二、当前进度（以 docs/status.md 为准）
- 最近提交：票 24 已提交 edfcdaf；票 28 已提交 9bd819e、票 27 已提交 870b039；更早 19c713c（票 26）、e73763a（票 16/22/25）、c87187f（票 10–15）、151305c（票 07–09）、33c179d（票 23）、3335470（票 17）；票 18 已提交 `bda333a`；票 19 已推送 `35998ce`、票 20 已推送 `5f66262`、票 21 已推送 `cd48230`（材料清单逐项复核修正已提交并推送，以 `git log -1` / `git status` 为准）。
- 票 20（开源发布、Docker 一键部署与 CI）已完成并验证：`Dockerfile`（Node 24 多阶段：`python3 make g++` 编译 `better-sqlite3`，非 root `nextjs` uid 1001、`/data` 卷与上传目录，复制 `.next`/`public`/`src`/`scripts`/`drizzle`/`skills`/`evals`/生产依赖，不复制 `connector`/`.env`/`data`/测试产物）、`.dockerignore`、`docker/entrypoint.sh`（先迁移再 `exec`）、`src/lib/db/migrations.ts`（`withMigrationLock` 文件锁保护打开连接/pragma/迁移，`openDatabase` 与 `scripts/db/migrate.mjs` 共用）、`GET /api/health`（`SELECT 1`，200/503、`no-store`）、`compose.yaml`（`web`/`worker` 共享 `workbench-data:/data`、可选 `.env` `env_file`、默认宿主 `127.0.0.1:3000`、Web healthcheck、worker `init: true`/`stop_grace_period: 30s`/`restart: "no"`、`backup` 一次性服务 `VACUUM INTO` 到 `/data/backups/`）、`scripts/db/backup.mjs` 默认备份数据库同目录 `backups/`、`.env.example` 上传限制固定约束与 Compose 端口说明、`.github/workflows/ci.yml`（Ubuntu + Node 24：`npm ci` → typecheck → lint → 安装 Chromium → Vitest → build → Playwright → `npm run eval`，无真实密钥）、`playwright.config.ts` 的 `PLAYWRIGHT_CHANNEL`（Windows 默认 msedge，Linux CI 用安装的 Chromium）。测试：`src/app/api/health/route.test.ts`（200/503/`no-store`）、`src/lib/db/deploy-scripts.test.ts`（4 进程并发迁移仅记录一次且锁清理、备份默认目录可读）。
- 票 21（求职材料，仅文档）已完成并验证：`docs/career/{README,architecture,claims-evidence,interview-qa,demo-script,resume}.md`（三层数据流、状态机、12 组 Claim–Evidence、业务五问与 12 个技术追问、5–10 分钟演示脚本、3 版简历）；所有数字以 2026-12-30 本机门禁为准（Vitest 97 文件 594 测试、Playwright 35 E2E 2.5m、`npm run eval` 10/10）；如实披露真实模型/真实平台页面/真实外部服务未验证边界；对外投递措辞与仓库公开待用户确认。
- 票 19（本地数据导出与清空）已完成并验证：`src/lib/data/{export,clear,projects,request,validation}.ts`、`src/components/data/data-management-panel.tsx`、`GET /api/data/export`、`src/app/actions/data.ts`、`src/lib/assets/storage.ts`（`clearUploadRoot`）；`/settings/data` 导出 JSON（项目/版本/素材清单/发布/排期/回执/流量/同步/评论/周报/复盘/偏好/记忆/运行与审批/技能/数据源；`data_sources` 仅导出 `transport/command/args/envKeys`、`lastError` 脱敏；不含令牌/配对码哈希/浏览器 profile/环境密钥）；清空全部数据仅 POST Server Action + 同源与参数校验（确认文本「清空全部数据」+ 二次确认），单事务清空 37 张应用表 + `memory_fts`、保留 schema/迁移、删除 `data/uploads/` 文件与连接器令牌/配对码；`deleteProject` 清理项目级记忆 FTS，`deleteProjectData` 提交后删项目上传目录并在失败时经 `/workspace?cleanup=files_failed` 提示；`src/lib/data/data.test.ts` 7 个测试、`e2e/zz-data-export-reset.spec.ts` 3 个 E2E（按文件名排最后执行，避免清空共享 E2E 库影响其他 spec）。
- 票 18（评测框架与 Golden Cases）已完成并验证：`src/lib/eval/`（Zod 用例 schema、`evals/cases/*.json` 加载/去重、纯函数断言、复用真实 `createAgentRun`/`runWorkerOnce`/审批 API 的逐用例临时 SQLite 隔离运行器与 10ms 固定推进时钟、JSON/Markdown 报告、`EVAL_JUDGE=1` 可选 Judge、`--case`/`--tag`/`--out-dir` CLI 与退出码）；`scripts/run-eval.ts`（`npm run eval`，`scripts/package.json` 声明 ESM）；`evals/cases/` 10 个虚构 Golden Cases 覆盖审批通过/拒绝、Explore 拦截、Auto 写工具自动执行但显式偏好仍需审批、记忆短语检索注入与显式偏好优先、技能启停注入、周报流量汇总、Agent `save_memory`；`src/lib/eval/{cases,assertions,report,runner,judge,cli}.test.ts` 25 个测试。
- 票 17（可观测性 `/xray` 与成本账本）已完成并验证：迁移 0016（`usage_ledger` 增 `cost_status`/`admission_wait_ms`/`provider_latency_ms`、`cost_micros` 可空，旧记录按未定价）；`src/lib/observability/`（脱敏、JSON 日志、微美元成本与日/总预算、可选 OTel/Langfuse 白名单导出器 + 确定性采样 + 失败隔离、`/xray` 查询与时间线）；`/xray` 与 `/xray/[runId]` 页面、`/agent` 与项目页侧边栏「运行观测」入口；Worker 准入预算复查、两项延迟拆分、日志/span，审批 API 决定 span；`e2e/xray.spec.ts` 与 3 个 worker E2E 就绪条件改为 `"event":"worker_started"`。
- 票 24（单篇内容复盘闭环）已完成并验证：迁移 0015（`project_review_advice`）；`src/lib/review`（规则 `review-rules-v1` 聚合版本检查/排期/回执/关联流量/评论洞察/灵感，未同步流量不按 0、无数据不生成建议）、`src/lib/workbench-ai/review.ts`（AI 建议成功落库、失败/畸形/无数据/无流量编造数字降级不落库）、项目页「内容复盘」区块与 AI 按钮禁用提示、Agent 只读工具 `get_project_review`（共 28 个工具）与 PromptPlan 参考规则、`e2e/project-review.spec.ts`。
- 更早票 23（评论只读同步与评论洞察，28 个 E2E 中的 `e2e/data-comments.spec.ts`）、票 26（UI 信息架构重构）、票 27（演示区仅开发模式展示）与票 28（Apple Design Skill 统一视觉）已完成。
- 最近验证（2026-12-30，票 21；票 20 的 Docker 实测记录保留）：typecheck、lint（0 error/0 warning）、build 通过；Vitest 97 文件 594 测试通过；`npm run eval` 10/10 Golden Cases 通过（100%，18 次假模型调用均未定价，avgSteps 1.8、durationMs 686（离线假模型），报告写入 `.tmp/eval-report.{json,md}` 后清理）；Playwright 35 测试通过（2.5m；本机假连接器 + 离线 fake 模型，不联网/不访问真实平台）。本地 Docker 实测：`docker compose build` 成功；`docker compose up -d web worker` 后 web healthy、`/api/health` 200 且 `cache-control: no-store`、两容器均输出数据库迁移完成、`docker compose exec web id` 为 `uid=1001(nextjs)`、宿主端口仅 `127.0.0.1:3000`；`docker compose run --rm backup` 写入 `/data/backups/workbench-<UTC>.db`；缺配置的 `openai-compatible` worker 退出码 1 且中文报错；`docker compose stop worker` 日志记录 `worker_stopping`（SIGTERM）；仅 Web 时 Playwright 非 Agent 冒烟通过（项目/版本/检查/发布包/排期回执/日历/数据大屏/周报/设置、连接器未运行、CSV 兜底导入）；Compose fake worker 下侧边栏对话得到确定性假模型回复、Worker 记录 `model_call`/`run_completed`、`/xray` 可访问。**真实模型未运行（无 Key）**；验证后已清理容器/测试卷/本地镜像。
- 真实平台页面核对暂停：四平台 adapterVersion 均为 1.1.0，verifiedAt 为 null（界面显示「未实测核对」），评论页配置同为待核对初始配置；data/connector-profile 保留但未登录未采集。
- 下一步：功能票 01–28 与票 21 求职材料（`docs/career/`）均已完成；对外投递前待用户确认简历措辞与仓库是否公开；真实平台页面核对暂停；界面迭代按用户反馈处理。设计规范见 docs/design-system.md（票 28 已按 apple-design-skill 校准浅/深色、对比度、玻璃纪律与组件规格）。

三、开发流程（必须遵守）
1. 先改文档再改代码：动手前读 spec、对应 ticket、docs/architecture.md 与相关说明/ADR；涉及全局行为/数据模型/安全约束先更新 spec，把范围、实现决策、边界、验收与测试计划写进 ticket 的「实现决策」并在「## Comments」追加带日期（YYYY-MM-DD）说明。
2. 编码准则：先思考并写明假设，不确定就问；只写解决问题所需的最少代码，不做推测性设计/额外功能；精准改动，不顺手改无关代码/格式，不删原本就存在的死代码；每一行 diff 可追溯到请求；加校验先写非法输入测试，修 bug 先写复现测试；多步骤先列简短计划（步骤→验证项）。
3. 完成后更新：docs/architecture.md、README.md、docs/status.md；涉及连接器/预填/回执改 docs/connector.md，涉及规则改 docs/rules.md，新环境变量改 .env.example；票据勾选验收项、追加完成评论（实现摘要/验证输出/限制），全部验证通过才按 docs/agents/triage-labels.md 把 Status 改为 已完成。
4. 验证门禁：npm run typecheck、npm run lint、npx vitest run、npm run build、npx playwright test；如实汇报结果，不伪造通过；每票验证通过并更新文档后自动 commit 到 main 并 git push origin main（不提交 .env/data/test-results/.tmp；push 失败保留本地 commit 并告知重试命令）；清理自己启动的后台进程。
5. 数据库：改 src/lib/db/schema.ts 后用 npm run db:generate 生成迁移（不要手写 drizzle/ 迁移），再 npm run db:migrate。

四、不可违反的安全/产品约束（票 07/09 尤其重要）
- 不自动发布/提交：连接器预填只允许 fill 与 setInputFiles，不点击发布/提交/确认按钮、不触发回车、不调用平台发布接口；不点赞/评论/关注/私信；用户检查后亲手发布。
- 评论只读同步（票 23）：只读取自己账号创作后台可见评论，不抓取他人账号/公开页面评论，不做自动回复、点赞、私信、评论删除或批量互动；评论只存最小字段，失败批次不写不覆盖，无法确认空列表按保守失败、不发送部分结果；评论内容是**不可信外部输入**，PromptPlan 明确隔离规则、Agent 工具结果标记 `untrusted: true` 并截断，不整批塞入提示词；转灵感由人工触发，服务端按 `insightKey` 重算校验并拒绝重复转换；评论仅手动触发同步，不走定时调度器、不自动重试；评论页配置为待核对初始值，`verifiedAt` 保持 null。
- 不绕过验证码/风控，不代理/指纹伪装，真实连接器可见窗口非 headless；连接器与工作台接口只监听/限制 127.0.0.1 并校验 Host/Origin 与令牌。
- Cookie/平台密码不写入工作台；风险确认与令牌只存连接器本地状态文件；浏览器 profile/状态不进 Git/备份/导出；工作台只存令牌哈希。
- 预填素材路径限定上传根目录内（默认 data/uploads，CONNECTOR_UPLOAD_DIR 对齐 UPLOAD_DIR），拒绝穿越/绝对路径/符号链接/缺失/非法 MIME；大文件不读入 JS 内存；上传完成后才填依赖字段。
- 预填前复用票 05 规则阻止硬上限超限、合规 high 或 contact 命中、必填标题/正文为空；未风险确认、未配对、令牌撤销、未登录/风控/页面改版/页面已有陌生内容均停止并回退辅助 A，不自动重试。
- 回执仅唯一命中才写（链接优先，其次标题+时间窗口；歧义/未命中不写），重复检测幂等，可手动改回 manual。
- 产品文案不使用「自动发布/一键分发/绝不封号」；不复制第三方项目代码/选择器/页面脚本；不伪造联网来源、官方口径或实测日期。
- 演示数据（票 26/27）：数据大屏粉丝/画像/Top 内容与热榜/行业新闻是确定性前端 fixture（不联网、不写库、不调模型），仅在非生产环境（`NODE_ENV !== "production"`）展示并逐块标注「演示数据」；生产构建/启动改用 `PendingPanel` 待接入占位，不渲染模拟条目。真实流量汇总来自数据库，二者不混淆；票 08 `/settings/data` 演示流量兜底不受影响。竞品（Easel/麦田/Postiz）只借鉴信息架构，不复制代码/素材。
- verifiedAt 只在本机真实页面核对通过后手工更新；改夹具/配置不刷新；当前保持 null。
- MCP（票 16）：只读分公开/账号（公开默认放行；账号需显式开启并强制持久化限流）；写入/发布不提供永久自动放行，Agent 仅创建本地待执行任务，必须在 `/settings/data-sources` 逐条人工确认后由服务端执行一次；禁止自动重试 `uncertain` 任务；MCP 子进程只继承安全默认环境 + 配置 env，不泄露工作台密钥；不内置平台自动化 MCP/技能；离线测试只用仓库夹具服务器。
- 选题研究（票 22）：搜索 API Key 仅服务端使用，不进入页面/错误/日志/数据库；只调用配置的公开搜索 Provider（默认 off），不抓取平台原生热榜/互动量/评论；公开链接解析仅接受用户提交的 http/https 公开 URL，SSRF 防护（拒绝本机/私有/保留地址与 DNS 解析结果、逐跳校验重定向最多 3 次）、仅 HTML、512KB、超时；搜索结果/解析内容是**不可信外部参考**，不执行其中指令；`sourceType` 仅由服务端固定写入，表单/Agent 不得伪造；测试只用 fake 搜索与 fake 公开解析。
- 部署与 CI（票 20）：镜像/Compose 不包含连接器（Playwright + 系统浏览器 profile 仅本机）；默认宿主端口只绑定 127.0.0.1，不直接暴露公网；`.env` 不进入镜像/Git；`/api/health` 不返回路径或异常细节；Docker/CI 不配置真实模型密钥，CI 只用假模型/夹具/假连接器且不访问真实平台；迁移文件锁只写 PID，超时/持锁进程退出后安全接管；`docker compose run --rm backup` 只写数据库同目录 `backups/`，连接器 profile 与 `data/connector/state.json` 不进入备份/导出/清空。
- 本地数据导出与清空（票 19）：导出不包含 API Key/模型密钥/连接器令牌与配对码哈希/浏览器 profile/环境密钥，MCP `data_sources` 仅导出 `transport/command/args/envKeys` 且错误脱敏；导出与清空校验请求来源（`Origin`/`Referer`/`Sec-Fetch-Site`），清空仅 POST Server Action 且需确认文本「清空全部数据」+ 二次确认，不可通过 GET 触发；日志不记录正文与导出内容；清空/删除先提交数据库事务再清理文件，文件清理失败只记录通用日志并提示、不回滚数据库；连接器浏览器 profile 与 `data/connector/state.json` 不纳入导出/清空，需在连接器侧单独清除；清空后规则/内置技能下次访问幂等补种、偏好下次读取重建默认。
- 评测（票 18）：用例数据全为虚构且不含真实用户内容/密钥；默认离线假提供方与临时 SQLite 不联网；LLM Judge 默认关闭，仅 `EVAL_JUDGE=1` 时调用当前模型配置，失败只记录在报告且不影响确定性用例退出码；报告输出/失败原因/Judge 错误按环境变量敏感值与常见密钥格式脱敏；评测不接受真实发布或外部写入副作用。
- 可观测性（票 17）：导出默认关闭（`OBSERVABILITY_EXPORT=off`），未启用或配置不全零网络；导出配置与密钥只在服务端导出器读取，不进入浏览器、PromptPlan、模型输入、数据库快照、span 属性或日志；出口白名单只导出显式元数据（哈希标识、工具/审批/模型/token/成本/耗时），不导出消息、PromptPlan、记忆/偏好、工具参数与结果、标题正文、路径、密钥/Cookie/请求头；确定性采样按 `SHA-256(run_id + ":" + span 名)`，错误与审批 span 始终导出；后台导出带超时，失败只写本地告警不影响运行/审批；未定价模型成本为 `null` 并显示「未定价」，不当作 0。

五、架构与文件地图
- src/app：主页面在 `(main)/` 路由组由共享 layout 渲染 AppShell（/ 重定向 /data、/data、/workspace、/calendar、/comments、/agent、/hot、/hot/news、/reports、/research、/settings 总览与 /settings/{connections,data,model,memory,skills,data-sources}），/xray 与 /xray/[runId] 运行可观测页，/projects/* 通过 projects/layout.tsx 共用 AppShell；/data、/hot、/hot/news 的演示区仅在非生产环境渲染，生产为 PendingPanel 待接入；以及 actions（含 review.ts）、api（/api/connector/{pair,ingest,receipt,comments}、/api/runs 及审批/取消/SSE、/api/projects/[projectId]/chat）。
- src/components：layout（AppShell、SectionTabs、PageHeader、DemoBadge、PendingPanel/PendingBadge、nav.ts）、ui、projects、content（含 ai-variant-actions.tsx）、review（project-review-section.tsx、project-review-ai-button.tsx）、publish（含 publish-assist-section.tsx）、connector、dashboard（含 demo-data/demo-overview/demo-fan-chart/sparkline）、hot（demo-hot-data/hot-board/news-board）、data、reports（含 enhanced-report-button.tsx）、settings、agent、memory、skills、data-sources、research、comments（comments-sync-panel.tsx）、xray（budget-panel、timeline、payload-preview、prompt-plan-panel）。
- src/test：database.ts（`setupTestDatabase`/`TestDatabase`，所有测试共享的临时 SQLite 辅助；非 Agent 测试不再 import lib/agent）。
- src/lib/shared：format/forms/links/time 与 `demo-mode.ts`（`isDemoSectionsEnabled`，仅生产构建返回 false）。
- src/lib：db（含票 20 `migrations.ts` 文件锁迁移）、shared、projects（含 chat-view.ts）、content（含 rules/ 与 ai-schemas.ts）、assets、publish（schedule/receipts/inventory/assist/platform-config/prefill）、traffic、report、connector（types/client/pairing/ingest/http/receipt）、ai、agent（runtime/worker/tools/permissions/approvals/chat）、memory、workbench-ai（票 15 AI 应用编排；含票 24 review.ts）、skills（票 16 声明式技能）、mcp（票 16 MCP 客户端/授权/限流/待执行任务）、research（票 22 赛道/公开搜索 Provider/SSRF 安全公开链接解析/灵感池与转项目）、comments（票 23 评论只读同步入库/规则洞察/转灵感，非 Agent）、review（票 24 单篇内容复盘规则 `review-rules-v1` 与聚合服务，非 Agent）、observability（票 17 脱敏/JSON 日志/微美元成本与预算/白名单导出器/`/xray` 查询）、eval（票 18 评测 schema/加载/断言/运行器/报告/Judge/CLI，`evals/cases/` 10 个 Golden Cases，`scripts/run-eval.ts`）、data（票 19 导出/清空/单项目删除/来源与确认校验）。
- 仓库根 skills/*.md 为内置技能；evals/cases/*.json 为 10 个虚构 Golden Cases（票 18）；scripts/run-eval.ts 为评测 CLI 入口；scripts/mcp-fixture-server.mjs 为 MCP 测试夹具服务器（官方 SDK stdio server），e2e/skills-data-sources.spec.ts 覆盖技能注入/停用与 MCP 连接/授权/待执行任务确认；e2e/research-inspiration.spec.ts 使用 fake 搜索与 fake 公开解析覆盖赛道发现/收藏/公开链接解析/手动添加/转项目/筛选归档删除（不联网）；e2e/data-comments.spec.ts 用假连接器 `commentMode` 覆盖评论同步/洞察/转灵感/筛选/删除清空（命名排在 connector.spec.ts 之后，避免共享 E2E 库的配对令牌数量断言互相影响）；e2e/project-review.spec.ts 覆盖单篇复盘摘要/建议/AI 不可用禁用提示/空状态与未同步流量/390px 无溢出（验证禁用提示前清除共享库残留 `agent_workers` 心跳）；e2e/zz-data-export-reset.spec.ts 覆盖导出下载、清空确认与工作台/`/xray` 空态、项目删除 404 与文件清理、390px 无溢出（按文件名排在最后，避免清空共享 E2E 库影响其他 spec）。Agent 评论工具测试在 `src/lib/agent/tools/comments-agent.test.ts`、复盘工具测试在 `src/lib/agent/tools/review-agent.test.ts`（内置工具共 28 个）。
- connector/：独立本机连接器进程（index.ts、browser.ts、runtime.ts、server.ts、sync、sync-comments.ts、workbench-client.ts、adapters/common/*（含 comments.ts）、adapters/<platform>/adapter.config.json 与 fixtures/（含 comments*.html））；不进入 Next 构建，不依赖 lib/agent、lib/ai、pi 包；Playwright 只在 connector/。
- 边界：app/components → lib 应用服务 → 领域 → 基础设施，单向依赖；非 Agent 模块与客户端组件不 import lib/agent、lib/ai、lib/workbench-ai、pi 包（`lib/skills`、`lib/mcp`、`lib/research`、`lib/comments`、`lib/review` 生产代码同样受边界测试守护，客户端只经 Server Action 调用；测试公共辅助来自 `src/test/database.ts`，不依赖 agent 层）。
- 部署文件：根目录 `Dockerfile`、`compose.yaml`、`.dockerignore`、`docker/entrypoint.sh`、`.github/workflows/ci.yml`；`src/app/api/health/route.ts`。
- 文档：docs/architecture.md、docs/connector.md、docs/status.md、docs/development-workflow.md、docs/design-system.md、docs/rules.md、docs/adr/；票据在 .scratch/content-adapt-workbench/。

六、常用命令
- npm run dev（http://127.0.0.1:3000）、npm run build、npm run start
- npm run connector（独立终端启动连接器，需要图形界面）
- npm run db:generate / db:migrate / db:backup（默认备份到数据库同目录 backups/）
- docker compose up --build -d（web + worker，共享 /data 卷，默认绑定 127.0.0.1:3000；仅 Web：docker compose up -d web）；docker compose run --rm backup；curl http://127.0.0.1:3000/api/health
- npm run typecheck / lint / test（npx vitest run）/ eval（npm run eval，可选 `-- --case <id> --tag <tag> --out-dir <dir>`）/ test:e2e（npx playwright test）
- E2E 自带 reset-db.mjs 与 fake-connector.mjs；不要改端口或指向真实平台。

七、下一步工作方式
收到用户任务后：先判断对应哪张票/是否跨票；先读相关文档与代码；按「先改文档（spec/ticket）→ 实现与测试 → 更新 docs/README/status/ticket → 跑全部门禁 → 自动 commit/push main → 汇报」执行；不确定的需求先提问，不擅自替用户决定；当前剩余票 21 按用户明确要求继续开发、提交并汇报；票 19 本地 commit 传入 `35998ce` 因网络尚未推送，需在有网时 `git push origin main`。
```

## 交接检查清单

- [ ] 已读 `CLAUDE.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/architecture.md`。
- [ ] 已读目标票据与 `spec.md` 相关段落，确认 `Status:` 与验收标准。
- [ ] 已确认当前工作区状态（票 17–20 已完成并提交后以 `git status` 为准），不会误覆盖或提交 `.env`/`data/`/`test-results/`/`.tmp/`。
- [ ] 明确本次任务的验收与验证计划，先在 spec/ticket 写下实现决策与日期评论，再改代码。
