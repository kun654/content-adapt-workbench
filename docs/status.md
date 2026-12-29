# 功能状态清单（票据 01–28）

最后更新：2026-12-30

- 项目定位：开源 MIT、完全免费、单用户免登录本地部署的自媒体内容运营工作台，同时是后端/Agent 应用开发求职作品集。
- 路线：**非 Agent 功能优先、Agent 可插拔**（ADR 0004）。M0（票 01–09）已完成；M1 票 10（模型提供方与设置）、票 11（Durable Agent Runtime 与 Worker）、票 12（权限模式与人工审批，后端/API）与票 13（项目页 Agent 侧边栏与流式对话写作）已完成；M2 票 14（分层长期记忆与风格偏好）与票 15（Agent 业务工具与 AI 增强）已完成；M3 票 16（声明式技能与外部数据源）、票 17（可观测性 `/xray` 与成本账本）与票 18（评测框架与 Golden Cases）已完成；M5 创作者闭环扩展（票 22–24）中票 22（选题研究与灵感池）、票 23（评论只读同步与评论洞察）与票 24（单篇内容复盘闭环）均已完成；票 19（本地数据导出与清空）、票 20（开源发布、Docker 一键部署与 CI）与票 21（求职材料 `docs/career/`）已完成；另完成票 25（代码审查与目录结构优化）、票 26（UI 信息架构重构：四主菜单 + 设置中心 + 演示数据大屏/热榜/行业新闻，仅 UI 不改业务，等待用户界面反馈迭代）与票 27（演示区仅开发模式展示，生产构建显示「待接入」占位）、票 28（按 Apple Design Skill 统一全站视觉样式，保持现有布局）。
- 票据文件：`.scratch/content-adapt-workbench/issues/NN-*.md`；总规格：`.scratch/content-adapt-workbench/spec.md`。

## 里程碑

| 里程碑 | 范围 | 状态 |
|---|---|---|
| M0 非 Agent 独立可用 | 票 04–09（含前置 01–03） | 已完成（真实平台页面核对暂停，见下方待办） |
| M1 Agent 接入与对话 | 票 10–13 | 已完成 |
| M2 记忆与业务 AI 增强 | 票 14–15 | 已完成 |
| M3 工程亮点 | 票 16–18 | 已完成 |
| M4 交付与求职 | 票 19–21 | 已完成（票 21 对外投递措辞与仓库公开待用户确认） |
| M5 创作者闭环扩展 | 票 22–24 | 已完成 |

## 票据状态

| 票 | 内容 | 状态 | 说明 |
|---|---|---|---|
| 01 | 应用骨架（单用户免登录） | 已完成 | ADR 0003 单用户免登录；已提交 `5efa9e6` 之前的提交 |
| 02 | 内容项目基础流程 | 已完成 | 项目新建/列表/详情/删除；已提交 |
| 03 | 全量切换 SQLite（better-sqlite3 + Drizzle） | 已完成 | WAL、迁移脚本、`VACUUM INTO` 备份；已提交 `f04c7f2` |
| 04 | 多平台版本编辑、素材与发布包 | 已完成 | 4 平台版本、素材上传/排序、发布包复制/导出；已提交 `5efa9e6` |
| 05 | 平台规格检查与合规预检（规则版） | 已完成 | 硬上限/软建议、合规词表、规则种子；已提交 `5efa9e6` |
| 06 | 发布日历、站内提醒、回执与内容库存 | 已完成 | 月/周视图、提醒、回执（manual）、项目状态；已提交 `5efa9e6` |
| 07 | 本地创作浏览器连接器（只读同步） | 已完成 | 已实现并审查修复；**工作区未提交**；真实页面核对暂停，四平台 `verifiedAt: null` |
| 08 | 首页仪表盘、连接器流量同步与确定性周报（CSV 兜底） | 已完成 | 已实现并审查修复；**工作区未提交**；迁移 `0004`/`0005` |
| 09 | 发布辅助 A 与 B（连接器预填 + 回执识别） | 已完成 | 2026-12-27 完成并验证；**工作区未提交**；迁移 `0007`；`adapterVersion` 1.1.0、`verifiedAt: null` |
| 10 | 模型提供方与模型设置（复用 pi-ai） | 已完成 | 2026-12-28 完成并验证；**工作区未提交**；`@earendil-works/pi-ai@1.12.0`；`/settings/model`；默认 `fake` |
| 11 | Durable Agent Runtime 与 Worker | 已完成 | 2026-12-28 完成并验证；**工作区未提交**；迁移 `0008`；`@earendil-works/pi-agent-core@1.12.0`、`tsx@4.23.16`；`npm run worker`、`POST /api/runs`、`GET /api/runs/[id]/events` SSE、`get_project_summary`；无对话/审批 UI（票 12–13） |
| 12 | 权限模式与人工审批（HITL） | 已完成 | 2026-12-28 完成并验证；**工作区未提交**；迁移 `0009`；`approvals` 表、权限矩阵、审批暂停/批准/拒绝/取消/过期/不确定恢复与 fencing 测试；`GET /api/runs/[id]`、approve/reject/cancel API；无审批侧边栏 UI（票 13） |
| 13 | 项目页 Agent 侧边栏与流式对话写作 | 已完成 | 2026-12-28 完成并验证；**工作区未提交**；迁移 `0010`；对话由 `agent_runs`/`agent_run_events` 投影（无 `writing_messages`）；`agent_workers` 心跳、`GET /api/projects/[projectId]/chat`、`save_master_draft`、项目页右侧/手机可折叠侧边栏（SSE 续传/重连、审批卡片、Explore/Ask/Auto、停止/重试/降级）；`e2e/agent-sidebar.spec.ts` 自启 Worker 假脚本；显式「采用」按钮未单独做（由 Agent 工具调用 + 审批触发） |
| 14 | 分层长期记忆与风格偏好 | 已完成 | 2026-12-29 完成并验证；**工作区未提交**；迁移 `0011`；`style_preferences`/`memory_entries`/`memory_versions`/`memory_fts`；记忆管理页 `/settings/memory`、项目页「已记住」撤销；5 个 Agent 记忆工具与 `update_style_preferences` 始终审批；Worker 在 run done 后自动抽取；编辑学习开关；`e2e/memory-settings.spec.ts` |
| 15 | Agent 业务工具与 AI 增强 | 已完成 | 2026-12-29 完成并验证；**工作区未提交**；无新迁移；`lib/workbench-ai`、`content/ai-schemas.ts`、14 个业务工具（共 21 个）、AI 版本/合规/增强周报与降级、版本页/周报页/项目页入口、`e2e-workbench` 假模型脚本、`e2e/e2e-workbench.spec.ts` |
| 16 | 声明式技能与外部数据源（MCP 只读工具） | 已完成 | 2026-12-29 完成并验证；**工作区未提交**；迁移 `0012`（`skills`/`skill_versions`/`data_sources`/`mcp_tool_grants`/`mcp_call_records`/`external_actions`）；`@modelcontextprotocol/sdk@1.32.3`；`src/lib/skills`、`skills/*.md` 5 内置技能、`/settings/skills`；`src/lib/mcp`、`/settings/data-sources`、动态 MCP 工具注册（公开/账号只读 `external_read` + 持久化限流 + 审计；写/发布 `proposalOnly` 仅创建待执行任务、人工逐条确认执行一次）；夹具 `scripts/mcp-fixture-server.mjs`；`e2e/skills-data-sources.spec.ts` |
| 17 | 可观测性 `/xray` 与成本账本 | 已完成 | 2026-12-30 完成并验证；迁移 `0016_safe_starfox.sql`（`usage_ledger` 增 `cost_status`/`admission_wait_ms`/`provider_latency_ms`、`cost_micros` 可空，旧记录按未定价）；`src/lib/observability/`（脱敏、JSON 日志、微美元成本、预算、可选 OTel/Langfuse 白名单导出器、`/xray` 查询）；`/xray` 与 `/xray/[runId]` 页面、`/agent` 与侧边栏入口；Worker 延迟拆分/预算准入复查/日志/span 与审批决定 span；`e2e/xray.spec.ts` |
| 18 | 评测框架与 Golden Cases | 已完成 | 2026-12-30 完成并验证；`src/lib/eval/`（Zod 用例 schema、加载/去重、纯函数断言、真实运行时 runner 逐用例临时 SQLite 隔离、JSON/Markdown 报告、可选 LLM Judge、CLI 参数与退出码）；`scripts/run-eval.ts`（`npm run eval`，`scripts/package.json` ESM）；`evals/cases/` 10 个虚构 Golden Cases；`src/lib/eval/{cases,assertions,report,runner,judge,cli}.test.ts`；无 schema/迁移/页面变化 |
| 19 | 本地数据导出与清空 | 已完成 | 2026-12-30 完成并验证；`/settings/data` 导出 JSON、二次确认清空、删除项目级联清理；`src/lib/data/` + 无新迁移 |
| 20 | 开源发布、Docker 一键部署与 CI | 已完成 | 2026-12-30 完成并验证；`Dockerfile`/`compose.yaml`/`docker/entrypoint.sh`/`.dockerignore`、`/api/health`、迁移文件锁、`backup` 服务、`.env.example` 上传限制说明、GitHub Actions CI；Docker build/up/health/非 Agent/fake Agent 冒烟通过（详见最近验证） |
| 21 | 简历与面试材料（求职包装） | 已完成 | 2026-12-30 完成并验证：`docs/career/`（架构讲解、Claim–Evidence、面试问答、演示脚本、三版简历）；对外投递措辞与仓库公开待用户确认 |
| 22 | 选题研究与灵感池（热点/同赛道线索/公开链接解析） | 已完成 | 2026-12-29 完成并验证；**工作区未提交**；迁移 `0013`（`research_tracks`/`inspiration_items`）；`src/lib/research`、`/research`、`src/components/research`、Agent 4 个研究工具（共 25 个）；`e2e/research-inspiration.spec.ts` |
| 23 | 评论只读同步与评论洞察 | 已完成 | 2026-12-30 完成并验证；迁移 `0014_comments_readonly_sync.sql`（`connector_comment_batches`/`connector_comments`/`comment_insights`）；4 平台 `adapter.config.json` 增加 `comments` 段 + 16 个评论夹具 + `fetchOwnComments` 只读分页/保守失败 + `POST /sync-comments`；`src/lib/comments`（规则 `rules-v1` 分类与聚合、批次/评论幂等 upsert、失败不覆盖、转灵感 `sourceType=comment_insight` 并拒绝重复转换）、`POST /api/connector/comments`、`/comments` 数据页签与 `components/comments`、2 个 Agent 只读评论工具（共 27 个）与 PromptPlan 不可信评论规则；`e2e/data-comments.spec.ts`；只读同步自己账号创作后台可见评论，不回复/点赞/私信/删除、不抓取他人/公开页面；`verifiedAt` 保持 `null` |
| 24 | 单篇内容复盘闭环 | 已完成 | 2026-12-30 完成并验证；迁移 `0015_melted_thena.sql` 新增 `project_review_advice`；`src/lib/review/`（规则 `review-rules-v1` 聚合版本检查/排期/回执/关联流量/评论洞察/灵感，未同步流量不按 0、无数据不生成建议）、`src/lib/workbench-ai/review.ts`（AI 建议成功落库、失败/畸形/无数据/无流量编造数字降级不落库）、项目页「内容复盘」区块与 AI 按钮禁用提示、Agent 只读工具 `get_project_review`（共 28 个工具）与 PromptPlan 参考规则；`e2e/project-review.spec.ts` |
| 25 | 代码审查与目录结构优化（路由组布局/组件拆分/测试与工具去重） | 已完成 | 2026-12-29 完成并验证；`src/app/(main)/` 路由组 + 共享 `layout.tsx`；顶栏迁至 `components/layout/`（`usePathname` + `resolveActiveNav`）；测试库辅助迁至 `src/test/database.ts`；`isHttpUrl`/SQLite 唯一约束判断去重；`components/research/` 按职责拆分；无 schema/权限/安全边界变化 |
| 26 | UI 信息架构重构（四主菜单 + 设置中心 + 演示数据大屏/热榜/行业新闻） | 已完成 | 2026-12-29 完成并验证；仅 UI，无 schema/迁移/Server Action/API/业务变更；`AppShell`（桌面左侧栏/手机底部导航）、`SectionTabs`、`PageHeader`、`DemoBadge`；四主菜单发布 `/workspace`（含日历/项目）、数据 `/data`（含周报，`/` 重定向）、Agent 对话 `/agent`、热点 `/hot`（含行业新闻、选题研究）；`/settings` 总览 + 6 设置子页统一子导航；数据大屏/热榜/行业新闻为确定性演示数据并逐块标注，真实流量汇总保留旧 testid；`e2e/ui-shell.spec.ts` 等 |
| 27 | 演示区仅开发模式展示，生产构建显示待接入 | 已完成 | 2026-12-30 完成并验证；新增 `lib/shared/demo-mode.ts`（`isDemoSectionsEnabled`，`NODE_ENV !== "production"`）与 `components/layout/pending-panel.tsx`（`PendingPanel`/`PendingBadge`）；`/data` 演示概览、`/hot`、`/hot/news` 开发模式保留演示数据，生产 build/start 渲染待接入占位且不渲染模拟条目；真实流量汇总与票 08 `/settings/data` 演示流量兜底不变；无 schema/API/业务改动；`demo-mode.test.ts`、`pending-panel.test.ts` 与生产冒烟 |
| 28 | 按 Apple Design Skill 统一全站视觉样式（保持现有布局） | 已完成 | 2026-12-30 完成并验证；仅样式层：`globals.css` 对齐 Apple Web tokens（浅色画布 `#f2f2f7`、`--color-brand-fill` 主按钮、状态/品牌文字按 tinted 底重算）、CSS 原生 `prefers-color-scheme` 深色模式、`prefers-reduced-transparency`/`prefers-contrast`/`prefers-reduced-motion`、玻璃 24px blur + 0.5px 边框 + 1px 高光且仅功能层、按钮/输入/卡片/分段控件/侧栏/移动底栏按 web-build 规格；全站圆角 10/14/22/pill、3px 焦点环、文字对比度全部 ≥4.5:1；不改布局/路由/schema/API/业务；`docs/design-system.md` 同步 |

> 票据文件内 `Status:` 仅使用 `docs/agents/triage-labels.md` 的五种状态字符串；未完成的票保持 `可交给AI`，完成并验证后才改为 `已完成`（与 01–08 的既有写法一致）。

## 已实现功能与主要入口（M0 + 票 10–20、22、23、24）

| 功能 | 页面 / 入口 | 核心代码 | 状态 / 测试 |
|---|---|---|---|
| 内容项目 CRUD | `/workspace`、`/projects/new`、`/projects/[id]` | `src/lib/projects`、`src/app/actions/projects.ts` | `e2e/projects.spec.ts`、`src/lib/projects/*.test.ts` |
| 平台版本与素材 | `/projects/[id]/variants` | `src/lib/content`、`src/lib/assets` | `e2e/content.spec.ts`、`src/lib/content/*.test.ts`、`src/lib/assets/*.test.ts` |
| 发布包导出 | `/projects/[id]/publish-pack`、`/api/projects/.../publish-pack` | `src/lib/content/publish-pack.ts` | `e2e/content.spec.ts` |
| 规格与合规检查 | 项目版本页检查面板 | `src/lib/content/rules/` | `e2e/checks.spec.ts`、规则单测 |
| 发布日历与回执 | `/calendar`、`/workspace`、项目页「发布排期」「发布回执」 | `src/lib/publish/{schedule,receipts,inventory}` | `e2e/calendar.spec.ts`、`src/lib/publish/*.test.ts` |
| 连接器配对/同步/设置 | `/settings/connections`、`/api/connector/{pair,ingest}` | `src/lib/connector/`、`connector/` | `e2e/connector.spec.ts`、`connector/*.test.ts` |
| 演示区环境切换（票 27） | 开发模式演示区 / 生产待接入占位 | `src/lib/shared/demo-mode.ts`、`src/components/layout/pending-panel.tsx`、`data/page.tsx`、`hot/page.tsx`、`hot/news/page.tsx` | `src/lib/shared/demo-mode.test.ts`、`src/components/layout/pending-panel.test.ts`、生产构建冒烟 |
| 工作台壳与四主菜单（票 26） | 全局 `AppShell`、`/workspace`、`/calendar`、`/projects/*`、`/agent`、`/settings` 总览 | `src/components/layout/{app-shell,section-tabs,page-header,demo-badge,nav}.tsx|ts`、`src/app/(main)/layout.tsx`、`src/app/projects/layout.tsx` | `src/components/layout/nav.test.ts`、`e2e/ui-shell.spec.ts`、既有页面 E2E |
| 界面样式校准（票 28，仅样式） | 全站浅/深色、组件与焦点/触控样式 | `src/app/globals.css`、`src/components/ui/{button,card,input,textarea,alert}.tsx`、`src/components/layout/{app-shell,section-tabs,page-header,pending-panel,demo-badge}.tsx` 及全站类名归一化 | 对比度脚本复核、`e2e/ui-shell.spec.ts`、全量 Playwright 回归、浅/深色 1440px 与 390px 目检 |
| 数据大屏与演示分析（票 26） | `/data`（演示粉丝/画像/Top 内容 + 真实流量汇总/平台/队列） | `src/components/dashboard/{demo-data,demo-overview,demo-fan-chart,sparkline}.tsx|ts`、`src/app/(main)/data/page.tsx` | `src/components/dashboard/demo-data.test.ts`、`e2e/dashboard-report.spec.ts`、`e2e/ui-shell.spec.ts` |
| 热榜聚合与行业新闻（票 26，演示数据） | `/hot`、`/hot/news` | `src/components/hot/{demo-hot-data,hot-board,news-board}.tsx|ts`、`src/app/(main)/hot/**` | `e2e/ui-shell.spec.ts` |
| 仪表盘、数据源、CSV/演示数据 | `/data`、`/settings/data` | `src/lib/traffic`、`src/components/dashboard`、`src/components/data` | `e2e/dashboard-report.spec.ts`、`src/lib/traffic/*.test.ts` |
| 确定性周报 | `/reports`、`/api/reports/[reportId]/markdown` | `src/lib/report/` | `e2e/dashboard-report.spec.ts`、`src/lib/report/*.test.ts` |
| Agent 对话页（票 26，复用既有侧边栏） | `/agent`、项目页 `/projects/[id]` 侧边栏 | `src/app/(main)/agent/page.tsx`、`src/components/agent/agent-sidebar.tsx`（`variant` 参数） | `e2e/ui-shell.spec.ts`、`e2e/agent-sidebar.spec.ts`、`e2e/e2e-workbench.spec.ts` |
| 发布辅助 A（跳转/复制/核对清单） | 项目页「发布辅助」 | `src/lib/publish/{platform-config,assist}.ts`、`src/components/publish/publish-assist-section.tsx` | `src/lib/publish/assist.test.ts`、`e2e/publish-assist.spec.ts` |
| 发布辅助 B 预填（连接器） | 项目页「发布辅助」→「打开发布页并预填」 | `src/lib/publish/prefill.ts`、`src/lib/connector/client.ts`、`connector/adapters/common/prefill.ts`、`POST /prefill` | 连接器夹具测试 `prefill.test.ts`、`connector/runtime.test.ts`、`connector/server.test.ts`、`e2e/publish-assist.spec.ts` |
| 回执自动识别 | 项目页「发布辅助」→「检测发布结果」 | `connector/adapters/common/receipt-match.ts`、`POST /detect-receipt`、`POST /api/connector/receipt`、`src/lib/connector/receipt.ts` | `receipt-match.test.ts`、`src/lib/connector/receipt.test.ts`、`connector/runtime.test.ts`、`e2e/publish-assist.spec.ts` |
| 模型提供方与薄封装 | `src/lib/ai/`（`config` / `errors` / `runtime` / `structured` / `connection`） | `getModelRuntime`、`streamFn`、`complete`、`generateObject`、`testModelConnection`、假模型 `createFakeModelRuntime` | `src/lib/ai/*.test.ts`（含本机 mock OpenAI 兼容端点、边界与 HTML 不泄露 Key 测试） |
| 模型设置与测试连接 | `/settings/model`、`src/app/actions/model.ts` | `src/app/(main)/settings/model/page.tsx`、`src/components/settings/` | `e2e/model-settings.spec.ts`、`connection.test.ts`、`model-settings-html.test.ts` |
| Agent 运行账本、任务队列、租约 fencing、检查点与崩溃恢复 | `src/lib/agent/{store,fencing,state,events,prompt-plan,types,config}.ts`、迁移 `drizzle/0008_grey_gamma_corps.sql` | 五张运行时表、`recoverExpiredRuns`、`claimNextJob`、`fencedWrite` | `src/lib/agent/{store,fencing,state,config}.test.ts` |
| Agent Worker 与工具循环 | `npm run worker`、`src/worker.ts`、`src/lib/agent/worker.ts`、`src/lib/agent/tools/` | pi-agent-core `Agent` 循环、预算/超时/无进展保护、工具注册表与 `get_project_summary` | `src/lib/agent/worker.test.ts`、`worker-cli.test.ts`、`tools/tools.test.ts` |
| Agent 运行创建与 SSE 事件流 | `POST /api/runs`、`GET /api/runs/[id]/events` | `src/app/api/runs/**`、`listRunEvents` | `src/lib/agent/api.test.ts` |
| 权限矩阵与工具定义指纹 | `src/lib/agent/permissions.ts`、`canonical.ts`、`tools/registry.ts` | Explore/Ask/Auto × 风险级别；`alwaysRequiresApproval`；sha256 指纹与 `executeRegistered` | `permissions.test.ts`、`tools/tools.test.ts` |
| 审批快照、状态机、取消/过期/不确定与 fencing | `src/lib/agent/approvals.ts`、迁移 `drizzle/0009_omniscient_the_santerians.sql` | `approvals` 表、`requestApprovalFenced`、`approveApproval`、`rejectApproval`、`cancelRun`、`getRunStatusView`、`claimApprovalDispatchFenced`、`completeApprovalFenced` | `hitl.test.ts`、`state.test.ts`、`store.test.ts` |
| 审批/运行状态 API | `GET /api/runs/[id]`、`POST /api/runs/[id]/approvals/[approvalId]/{approve,reject}`、`POST /api/runs/[id]/cancel` | `src/app/api/runs/**`、`approvals.ts` | `approvals-api.test.ts` |
| 项目页 Agent 侧边栏与对话写作 | `/projects/[id]` 右侧「Agent 助手」 | `src/components/agent/agent-sidebar.tsx`、`src/lib/projects/chat-view.ts`、`src/lib/agent/chat.ts`、`GET /api/projects/[projectId]/chat`、`src/lib/ai/fake-scripts.ts` | `chat-view.test.ts`、`chat.test.ts`、`runtime.test.ts`、`e2e/agent-sidebar.spec.ts` |
| 母稿采用工具 `save_master_draft` | Worker 工具循环 / 审批卡片 | `src/lib/agent/tools/save-master-draft.ts`、`updateProjectMasterDraft` | `tools.test.ts`、`chat.test.ts`、`e2e/agent-sidebar.spec.ts` |
| Worker 心跳与可用性 | Worker 进程 / 侧边栏降级提示 | `src/lib/agent/worker-heartbeat.ts`、`src/worker.ts`、迁移 `drizzle/0010_nebulous_rocket_raccoon.sql` | `worker-heartbeat.test.ts`、`chat.test.ts` |
| 风格偏好与长期记忆存储/检索 | `/settings/memory` | `src/lib/memory/{preferences,entries,search,prompt-injection,embeddings,edit-learning,auto-extract}.ts`、迁移 `drizzle/0011_green_scalphunter.sql` | `src/lib/memory/memory.test.ts`、`src/lib/memory/auto-extract.test.ts` |
| 显式偏好/记忆注入 PromptPlan | Agent 每次运行组装 | `src/lib/agent/prompt-plan.ts`、`src/lib/agent/store.ts` | `store.test.ts`、`auto-extract.test.ts`（假模型断言注入文本） |
| Agent 记忆工具与偏好提议 | Worker 工具循环 / 侧边栏审批 | `src/lib/agent/tools/memory.ts`、`src/lib/agent/permissions.ts`、`src/lib/agent/tools/registry.ts` | `memory-agent.test.ts`、`tools.test.ts` |
| Run 结束自动抽取与编辑学习 | Worker 进程 / 平台版本保存 | `src/worker.ts`、`src/lib/memory/auto-extract.ts`、`src/lib/memory/edit-learning.ts`、`src/app/actions/content.ts` | `auto-extract.test.ts`、`memory.test.ts` |
| 记忆管理与已记住撤销 | `/settings/memory`、项目页「已记住」 | `src/app/(main)/settings/memory/page.tsx`、`src/components/memory/`、`src/app/actions/memory.ts`、`src/app/projects/[id]/page.tsx` | `e2e/memory-settings.spec.ts`、`memory.test.ts` |
| 业务工具注册（14 个）与薄封装 | Worker 工具循环 / 审批卡片 | `src/lib/agent/tools/{helpers,content,publish,report}.ts`、`src/lib/agent/tools/index.ts` | `tools/business-tools.test.ts`、`tools.test.ts`、`memory-agent.test.ts`、`store.test.ts` |
| AI 平台版本生成/重生成与编辑学习 | 平台版本页「AI 适配与合规建议」、Agent 工具 | `src/lib/workbench-ai/variants.ts`、`src/lib/content/ai-schemas.ts`、`saveGeneratedVariantWithSpecCheck`、`src/components/content/ai-variant-actions.tsx` | `workbench-ai.test.ts`、`business-tools.test.ts`、`e2e/e2e-workbench.spec.ts` |
| AI 合规建议（规则为主、AI 可选） | 平台版本页、工具 `check_compliance` | `src/lib/workbench-ai/compliance.ts`、`src/app/actions/content.ts` | `workbench-ai.test.ts`、`business-tools.test.ts` |
| AI 增强周报与降级 | `/reports`「AI 增强周报」、工具 `generate_weekly_report` | `src/lib/workbench-ai/weekly-report.ts`、`src/lib/report/service.ts`、`src/components/reports/enhanced-report-button.tsx` | `workbench-ai.test.ts`、`business-tools.test.ts`、`e2e/e2e-workbench.spec.ts` |
| AI 可用性检查与中文降级提示 | 平台版本页/项目页/周报页 | `src/lib/workbench-ai/availability.ts`、`src/app/actions/reports.ts`、页面组件 | `e2e/agent-sidebar.spec.ts`、`e2e/e2e-workbench.spec.ts` |
| 声明式技能管理与注入 PromptPlan | `/settings/skills`、Agent 运行 | `src/lib/skills/`、`skills/*.md`、`src/app/actions/skills.ts`、`src/app/(main)/settings/skills/page.tsx`、`src/components/skills/` | `src/lib/skills/skills.test.ts`、`src/lib/mcp/mcp-agent.test.ts`、`e2e/skills-data-sources.spec.ts` |
| MCP 数据源配置、测试连接、分级授权、限流与审计 | `/settings/data-sources`、Agent 工具循环 | `src/lib/mcp/`、`src/lib/agent/tools/mcp.ts`、`src/app/actions/data-sources.ts`、`src/app/(main)/settings/data-sources/page.tsx`、`src/components/data-sources/`、迁移 `0012` | `src/lib/mcp/mcp.test.ts`、`src/lib/agent/permissions.test.ts`、`e2e/skills-data-sources.spec.ts` |
| 写入/发布待执行任务人工逐条确认 | `/settings/data-sources` 待执行任务区 | `src/lib/mcp/service.ts`（`external_actions` 状态机）、`src/app/actions/data-sources.ts` | `src/lib/mcp/mcp.test.ts`、`e2e/skills-data-sources.spec.ts` |
| MCP 测试夹具服务器 | `scripts/mcp-fixture-server.mjs` | 2 个只读工具（公开/账号）+ 写入/发布工具及慢/大结果/错误/崩溃/日志模式 | `src/lib/mcp/mcp.test.ts`、`src/lib/mcp/mcp-agent.test.ts`、`e2e/skills-data-sources.spec.ts` |
| 选题赛道与同赛道线索 | `/research` | `src/lib/research/{config,provider,service}.ts`、`src/app/actions/research.ts` | `src/lib/research/research.test.ts`、`e2e/research-inspiration.spec.ts` |
| 公开作品链接解析（SSRF 防护） | `/research`「解析公开作品链接」 | `src/lib/research/public-work.ts` | `src/lib/research/research.test.ts`、`e2e/research-inspiration.spec.ts` |
| 灵感池与一键转内容项目 | `/research`「灵感池」 | `src/lib/research/service.ts`、`src/app/(main)/research/page.tsx`、`src/components/research/`（票 25 拆分表单/发现面板/灵感卡片）、迁移 `0013` | `src/lib/research/research.test.ts`、`e2e/research-inspiration.spec.ts` |
| Agent 选题研究工具（4 个） | Worker 工具循环 / 审批卡片 | `src/lib/agent/tools/research.ts`、`src/lib/agent/tools/index.ts`、`src/lib/agent/prompt-plan.ts` | `src/lib/agent/tools/research-agent.test.ts`、`tools.test.ts`、`memory-agent.test.ts`、`store.test.ts` |
| 连接器评论只读同步（票 23） | `/comments` 同步按钮、`POST /sync-comments`、`POST /api/connector/comments` | `connector/adapters/common/comments.ts`、`connector/sync-comments.ts`、`connector/adapters/*/adapter.config.json` + `fixtures/comments*.html`、`src/app/api/connector/comments/route.ts` | `connector/adapters/common/{config,adapter}.test.ts`、`connector/sync-comments.test.ts`、`connector/{runtime,server,workbench-client}.test.ts`、`src/lib/connector/api.test.ts`、`e2e/data-comments.spec.ts` |
| 评论洞察、转灵感与评论管理（票 23） | `/comments`（数据菜单） | `src/lib/comments/`（`service`/`insights`/`ingest`/`validation`）、`src/app/(main)/comments/page.tsx`、`src/components/comments/comments-sync-panel.tsx`、`src/app/actions/comments.ts`、迁移 `0014` | `src/lib/comments/comments.test.ts`、`e2e/data-comments.spec.ts` |
| Agent 评论只读工具（2 个，票 23） | Worker 工具循环 / 审批卡片 | `src/lib/agent/tools/comments.ts`（`list_recent_comments`、`summarize_comments`）、`src/lib/agent/tools/index.ts`、`src/lib/agent/prompt-plan.ts` | `src/lib/agent/tools/comments-agent.test.ts`、`tools.test.ts`、`memory-agent.test.ts`、`store.test.ts` |
| 单篇内容复盘与确定性建议（票 24） | 项目页「内容复盘」区块 | `src/lib/review/`（`build.ts` 规则 `review-rules-v1`、`service.ts`）、迁移 `0015`、`src/lib/traffic/service.ts`（`getProjectTrafficSummary`） | `src/lib/review/review.test.ts`、`e2e/project-review.spec.ts` |
| AI 复盘建议与降级（票 24） | 项目页「AI 复盘建议」按钮 | `src/lib/workbench-ai/review.ts`、`src/lib/content/ai-schemas.ts`（`projectReviewAdviceSchema`）、`src/app/actions/review.ts`、`src/components/review/` | `src/lib/workbench-ai/review.test.ts`、`e2e/project-review.spec.ts` |
| Agent 内容复盘只读工具（票 24） | Worker 工具循环 / 审批卡片 | `src/lib/agent/tools/review.ts`（`get_project_review`）、`src/lib/agent/tools/index.ts`、`src/lib/agent/prompt-plan.ts` | `src/lib/agent/tools/review-agent.test.ts`、`tools.test.ts`、`memory-agent.test.ts`、`store.test.ts` |
| 运行可观测 `/xray`、时间线与 PromptPlan 快照（票 17） | `/xray`、`/xray/[runId]`、`/agent` 页头与项目页侧边栏「运行观测」 | `src/lib/observability/xray.ts`、`src/app/xray/`、`src/components/xray/{timeline,payload-preview,prompt-plan-panel}.tsx` | `src/lib/observability/xray.test.ts`、`e2e/xray.spec.ts` |
| 成本账本、预算与延迟拆分（票 17） | `/xray` 预算面板与详情头部/用量列表 | `src/lib/observability/{pricing,budget,display}.ts`、迁移 `0016`、`src/lib/agent/{store,worker}.ts`、`POST /api/runs` | `pricing.test.ts`、`budget.test.ts`、`worker-observability.test.ts` |
| 结构化 JSON 日志、脱敏与可选 OTel/Langfuse 导出（票 17） | Worker/审批 API/`/xray` | `src/lib/observability/{redact,logger,trace-exporter}.ts`、`src/worker.ts`、`src/lib/agent/approval-trace.ts` | `redact-logger.test.ts`、`trace-exporter.test.ts`、`approval-trace.test.ts`、`worker-observability.test.ts` |
| 评测框架与 Golden Cases（票 18） | `npm run eval`（`--case`/`--tag`/`--out-dir`；默认报告 `.tmp/eval-report.{json,md}`） | `src/lib/eval/`、`scripts/run-eval.ts`、`evals/cases/*.json` | `src/lib/eval/{cases,assertions,report,runner,judge,cli}.test.ts`、`npm run eval` 10/10 |
| 本地数据导出与清空（票 19） | `/settings/data`「本地数据导出与清空」、`GET /api/data/export`、项目删除 `?cleanup=files_failed` | `src/lib/data/{export,clear,projects,request,validation}.ts`、`src/components/data/data-management-panel.tsx`、`src/app/actions/data.ts`、`src/lib/assets/storage.ts` | `src/lib/data/data.test.ts`（7 测试）、`e2e/zz-data-export-reset.spec.ts`（3 E2E） |
| 开源部署、健康检查与 CI（票 20） | `/api/health`、`docker compose up --build -d`、`docker compose run --rm backup`、`.github/workflows/ci.yml` | `Dockerfile`、`compose.yaml`、`.dockerignore`、`docker/entrypoint.sh`、`src/lib/db/migrations.ts`、`src/app/api/health/route.ts`、`scripts/db/{migrate,backup}.mjs`、`playwright.config.ts` | `src/app/api/health/route.test.ts`、`src/lib/db/deploy-scripts.test.ts`、本地 Docker Compose 冒烟 |
| 求职材料（票 21） | `docs/career/`（无业务代码改动） | `docs/career/{README,architecture,claims-evidence,interview-qa,demo-script,resume}.md` | 文档与代码/测试/门禁交叉核对；门禁复跑见下 |

## 最近一次验证（2026-12-30，票 21）

- `npm run typecheck`：通过
- `npm run lint`：通过（0 error / 0 warning）
- `npx vitest run`：97 个测试文件、594 个测试全部通过（票 21 未改业务代码，门禁复跑）
- `npm run build`：通过（票 21 仅文档变更；仅既有 Turbopack `skills` 目录追踪 warning）
- `npm run eval`：10/10 Golden Cases 通过（通过率 100%；当次摘要 `avgSteps=1.8`、`promptTokens=86274`、`completionTokens=275`、`unpricedCalls=18`、`durationMs=686`、`avgDurationMs=69`、`costMicros=null`；离线假提供方，报告写入 `.tmp/eval-report.{json,md}` 后清理）
- `npx playwright test`：35 个 E2E 通过（2.5m；Windows 默认 `msedge`；系统 Edge + 假连接器 + 离线 fake 模型，不联网、不访问真实平台）
- Docker Compose 实测（2026-12-30 票 20 完成时执行，Docker 29.10.2 / Compose v5.8.1；票 21 未重跑）：`docker compose build` 成功；`docker compose up -d web worker` 后 web 为 healthy、worker 输出 `worker_started`，`/api/health` 返回 200 `{"status":"ok","database":"ok"}` 且 `cache-control: no-store`，两容器入口均输出「数据库迁移完成」，`docker compose exec web id` 为 `uid=1001(nextjs)`，宿主端口仅 `127.0.0.1:3000`；`docker compose run --rm backup` 生成 `/data/backups/workbench-<UTC>.db`；`MODEL_PROVIDER=openai-compatible` 缺变量时 worker 退出码 1 并输出中文缺失变量提示；`docker compose stop worker` 日志出现 `worker_stopping`（`SIGTERM` 优雅停机）；仅启动 Web（停 worker）时用 Playwright 完成非 Agent 冒烟：新建项目、平台版本保存/检查、发布包、排期/回执、日历、数据大屏、周报、设置页；连接器状态为「连接器未运行」，CSV 导入 777 条并在 `/data` 以 CSV 来源显示 777；启动 Compose worker（默认 fake）后侧边栏发送消息收到「这是一条确定性的假模型回复。」、Worker 记录 `model_call`/`run_completed` 且 `/xray` 可访问。验证后已停止并清理容器/测试卷/本地镜像。
- 真实模型冒烟未运行（环境无模型 Key）；连接器真实平台页面核对保持暂停。

## 待办 / 已知限制

1. **真实平台页面核对（暂停）**：票 07/09 的 4 平台适配器配置为初始配置，`adapterVersion: 1.1.0`、`verifiedAt: null`；自动化测试只使用保存的 HTML 夹具与假连接器，不访问真实平台。恢复后按 `docs/connector.md` 维护流程在本机真实页面冒烟，再手工更新 `verifiedAt`。`data/connector-profile/` 保留但未登录、未采集数据。
2. **Git 提交**：票 19 已推送 `35998ce`、票 20 已推送 `5f66262`、票 21 已推送 `cd48230`（`main` 与 `origin/main` 同步；票 21 材料清单逐项复核修正已提交并推送，以 `git log -1` / `git status` 为准；不提交 `.env`、`data/`、`test-results/`、`.tmp/`）。
3. **下一步**：功能票据 01–28 与票 21 求职材料（`docs/career/`）均已完成。真实平台页面核对（票 07/09/23）保持暂停，四平台 `verifiedAt: null`；对外投递前回到用户确认简历措辞与仓库是否公开；重复的界面迭代仍可按用户反馈处理。票 13 的母稿采用路径为 Agent 调用 `save_master_draft` + 审批卡片，未另设独立「采用」按钮（验收允许二者之一）；真实模型冒烟为可选手动项（`/settings/model` 测试连接、配置真实端点后启动 Worker），未纳入自动化测试。
4. 票 22 的联网搜索默认 `off`，自动化测试只使用 `fake` 搜索与 `fake` 公开解析；真实 Tavily/Brave 需配置 `RESEARCH_SEARCH_API_KEY` 后手动验证。同赛道线索属于公开搜索结果，不是平台原生热榜，也不采集精确互动数据；公开作品解析仅支持公开静态 HTML，登录页/纯动态渲染页面会失败并提示手动录入。票 23 只读同步自己账号创作后台可见评论，不抓取他人账号/公开页面评论，不做自动回复/点赞/私信/评论删除或批量互动；评论只存最小字段、内容作为不可信外部数据隔离，`/comments` 规则 `rules-v1` 为确定性分类不做模型调用，4 平台评论页选择器为待核对初始配置（`verifiedAt: null`）。票 24 素材复盘只读聚合本地数据、不编造未同步流量（不按 0）、无数据不生成建议且不调用模型；AI 复盘建议仅作参考，失败/畸形/无流量编造数字降级且不落库，自动化测试使用离线假模型；`e2e/project-review.spec.ts` 在验证 AI 禁用提示前清理共享 E2E 库中可能残留的 Worker 心跳。票 17 可观测性默认成本冻结表为空，未配置 `MODEL_PRICE_*` 的模型记录为 `unpriced`/`cost_micros=null`（界面显示「未定价」，不显示 0），旧记录迁移后同样按未定价处理；真实 OTel/Langfuse 导出只以假导出器与本地 mock HTTP 验证，未对真实后端联网冒烟；`npm run worker` 启动/停机已改为输出 JSON 事件，模型配置错误仍为中文提示；票 18 评测默认使用确定性假提供方与临时 SQLite，不联网；LLM Judge 默认关闭，仅 `EVAL_JUDGE=1` 时调用当前模型配置，失败只记录在报告 `judge` 字段且不改变退出码；报告输出与失败信息已按环境敏感值与常见密钥格式脱敏，用例全部为虚构数据；票 19 本地数据导出/清空导出覆盖全部业务/记忆/运行/评论/研究/技能/数据源表（`data_sources` 仅导出 `transport/command/args/envKeys`，`lastError` 脱敏；不含 `connector_tokens`/`connector_pairing_codes`/浏览器 profile/环境密钥），清空单事务删除 37 张应用表与 `memory_fts`、删除 `data/uploads/` 全部文件与连接器令牌/配对码，保留 schema 与迁移记录，不删除连接器浏览器 profile 与 `data/connector/state.json`（需连接器侧单独清除）；清空后规则种子/内置技能下次访问幂等补种，偏好下次读取恢复默认；数据库提交后删文件失败只记录通用日志并提示，不回滚数据库；票 20 已实现 Docker/Compose/健康检查/迁移锁/CI 并通过本地 Docker 冒烟（真实模型未运行，需用户提供 Key 后手动冒烟；默认 bridge 网络下连接器不可用，需本机 Node Web 或 Linux host 网络）；票 21 求职材料（`docs/career/`）已完成（架构讲解、Claim–Evidence、面试问答、演示脚本、三版简历；对外措辞与仓库公开待用户确认）；`@earendil-works/pi-ai` 与 `@earendil-works/pi-agent-core` 已锁定 1.12.0。Worker 优雅停机的 `shutdownSignal` 路径与 CLI 配置缺失退出已自动化测试；2026-12-30 在 Docker 容器中执行 `docker compose stop worker` 已实测 `SIGTERM` 触发 `worker_stopping` 日志；本机 Windows 子进程信号测试仍不依赖 POSIX `SIGTERM`。票 12 的 `uncertain` 结果需人工核对后新发起调用，不支持修改参数复用旧审批。票 14 的向量接口默认关闭，只提供确定性假实现；自动抽取由 Worker 进程在 `runWorkerOnce` 返回 completed 后触发（20s 超时，失败只写事件不改 run 状态），`runWorkerOnce` 保持纯运行时语义。票 15 的 AI 生成/合规/增强周报使用离线 fake 脚本测试，真实模型仅可选冒烟；AI 周报失败或无数据编造时不落库并返回确定性结果；票 15 修正 `approvals-api.test.ts` 的固定时间 T0 改为相对当前时间（原值 2026-12-28 在 2026-12-29 后超过 24h 审批 TTL 导致测试误报过期）。票 16 的 MCP stdio 子进程使用 SDK 默认安全环境 + 配置 env，不继承工作台密钥；写入/发布工具只创建本地 `external_actions` 待执行任务，需在 `/settings/data-sources` 逐条人工确认后才经 MCP 执行一次；修改数据源配置会清空工具缓存与已有授权，需重新测试连接并授权；MCP 功能在离线测试中使用仓库夹具服务器，真实外部 MCP 服务器的兼容性由用户自行配置验证。
