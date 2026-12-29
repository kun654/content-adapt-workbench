# 简历项目描述（3 版草稿）

> 状态：**草稿，待用户确认对外措辞与仓库是否公开**。不要直接投递未确认版本。
> 项目名可写「自媒体内容运营 Agent 工作台（开源 MIT，个人项目）」；时间写 `2026.12` 即可，不要编造公司/团队/用户数/营收。所有数字均来自 2026-12-30 本地门禁实测（见 [`claims-evidence.md`](claims-evidence.md)），真实模型与真实平台页面冒烟未完成，不要改写成已上线成果。仓库链接仅在确认公开后添加。

## 版本 A：偏后端 / Agent 平台工程

**自媒体内容运营 Agent 工作台**（个人开源项目，MIT；TypeScript / Next.js 16 / SQLite / Drizzle / Node.js / pi-agent-core / MCP / Docker）

- **架构与解耦**：设计并实现单用户本地部署的「Web 工作台 + 独立 Agent Worker + 独立本机浏览器连接器」三层进程架构；以领域服务 + 单向依赖边界（边界测试守护）让内容项目、四平台版本、规则检查、日历/回执、CSV 流量与周报在**无模型 Key、无 Worker** 时独立可用，Agent 工具复用同一套领域服务。
- **Durable Runtime**：基于 SQLite 运行账本、任务队列与事件日志实现 Agent 执行层：`BEGIN IMMEDIATE` 条件认领、`lease_owner + attempts` 租约 fencing 与心跳、检查点与已完成工具结果幂等回放、预算/超时/步数/无进展保护；处理优雅停机重新入队、租约过期恢复，对已开始但结果不明的外部副作用置 `uncertain` 不自动重试，避免重复执行已完成工具。
- **人工审批（HITL）**：在 `beforeToolCall` 接入 Explore/Ask/Auto × 风险级别权限矩阵；实现审批状态机（`pending → approved → dispatching → completed`，以及 `rejected/expired/cancelled/uncertain`）、24h TTL、不可变参数/工具指纹快照与单赢家 dispatch——恢复执行只使用审批快照，取消/过期/指纹变化/旧 Worker 写入均被拒。
- **记忆、Prompt 与工具**：实现显式风格偏好 + 分层记忆（revision CAS、幂等键、服务端 provenance、版本历史、tombstone、FTS5 trigram 中文检索与时间衰减排序）；以 PromptPlan 快照固化系统规则、工具、技能、偏好与记忆；集成 28 个内置业务/记忆/研究/评论/复盘工具、5 个声明式技能与 stdio MCP 数据源（只读分级授权、持久化限流、写入/发布仅创建本地待确认任务）。
- **可观测、评测与交付**：实现 `/xray` 运行时间线、PromptPlan 快照、token/成本/延迟拆分与脱敏 JSON 日志；搭建临时 SQLite + 确定性假模型的 Golden Cases 评测（10/10）、可选 LLM Judge 与 JSON/Markdown 报告；提供并发迁移文件锁、`/api/health`、非 root 多阶段 Dockerfile、`compose.yaml`（web/worker/backup）、`VACUUM INTO` 备份、本地数据导出/清空与 GitHub Actions CI。
- **工程验证**：截至 2026-12-30 本地门禁 `typecheck`、`lint`、`build` 通过，Vitest **97 个文件 594 个测试**、Playwright **35 个 E2E**（假连接器/离线模型）、`npm run eval` **10/10** 全部通过；Docker Compose 完成构建、健康检查、备份、优雅停机与 fake 模型冒烟。

**一句话定位**：能在单机 SQLite 约束下把 Agent 运行可靠性（租约/恢复/审批/幂等）和工程可验证性（可观测/评测/CI）讲清楚、落到测试的后端实现。

## 版本 B：偏 AI 应用工程 / Agent 产品工程

**自媒体内容运营 Agent 工作台**（个人开源项目，MIT；TypeScript / Next.js 16 / React 19 / SQLite / pi-ai & pi-agent-core / MCP / Playwright / Docker）

- **产品与工作流**：面向多平台自媒体创作者，实现「母稿 → 四平台原生版本 → 规格/合规检查 → 发布包 → 发布日历/回执 → 流量与周报 → 内容复盘」闭环；非 Agent 功能不依赖模型与 Worker，AI 作为可降级增强层（版本生成、合规建议、增强周报、AI 复盘建议失败不破坏确定性结果）。
- **Agent 应用工程**：基于 `pi-ai` / `pi-agent-core` 薄封装与自建 durable runtime，实现流式对话、工具调用、Ask/Explore/Auto 权限、审批卡片、运行恢复、SSE 断点续传与 `/xray` 可观测；PromptPlan 统一组装项目上下文、启用技能、显式风格偏好与检索记忆，保证每次运行可复现、可审计。
- **记忆与工具生态**：设计显式偏好（强约束、revision CAS 冲突保留草稿）与长期记忆（事实/决策/经验/待办、重要度/置信度/有效期、幂等写入、软删除与 FTS5 中文检索）；实现 28 个工具、声明式技能版本管理、MCP 只读数据源分级授权/限流与写入待确认任务；所有外部内容（MCP/搜索/评论）作为不可信外部参考隔离，不执行其中指令，防提示注入。
- **安全与真实的自动化**：实现独立本机创作浏览器连接器（可见系统 Edge/Chrome 持久 profile、回环 API + 配对码/可撤销令牌），只读同步自己账号数据并在官方发布页逐字段预填/上传素材，**只 `fill` + `setInputFiles`、绝不点击发布/提交**；任何失败（未登录、风控、改版、上传超时、页面已有陌生内容）保守失败并回退「跳转/复制/核对清单」与 CSV，明确不承诺不封号。
- **评测与交付**：离线确定性 Golden Cases 10 个覆盖审批/权限/记忆/技能/周报（`npm run eval` 10/10），可选 LLM Judge 与脱敏报告；`/xray` 做延迟拆分、未定价成本 `null` 与预算保护；本地数据导出/清空、Docker Compose 与 GitHub Actions CI 完整交付；本地 594 个 Vitest 测试与 35 个 Playwright E2E 通过（2026-12-30 实测）。

**一句话定位**：能把 AI 能力落成「用户可控、可降级、边界清楚」的完整产品链路，并用可观测与评测保证行为可回归。

## 版本 C：精简版（一屏/一段式，适合项目列表空间有限）

**自媒体内容运营 Agent 工作台**（个人开源项目，MIT；TypeScript / Next.js / SQLite / pi-agent-core / Docker）；2026.12

- 单用户本地部署的创作者工作台：非 Agent 业务（四平台版本、规则检查、日历/回执、CSV 流量、周报）在无模型/无 Worker 时独立可用，Agent 为可插拔外层。
- 自建 SQLite durable runtime：`BEGIN IMMEDIATE` 认领、租约 fencing、检查点与工具结果幂等回放、崩溃/优雅停机恢复、`uncertain` 不自动重试；`beforeToolCall` 权限矩阵 + 不可变审批快照/单赢家 dispatch（24h TTL）。
- 分层长期记忆（revision CAS、provenance、tombstone、FTS5 中文检索）、PromptPlan 快照、28 个工具、5 个声明式技能、stdio MCP 只读授权/写入待确认。
- 本地浏览器连接器只读同步/发布页预填且绝不提交，失败回退手动；`/xray` 可观测与成本账本；10 个离线 Golden Cases（10/10）与 594 个 Vitest、35 个 Playwright E2E 通过（2026-12-30 本地实测）。

## 版本 D：电梯陈述（30 秒自我介绍可用）

「我最近做了一个开源自媒体内容运营 Agent 工作台，面向多平台创作者。它先把不依赖 AI 的运营流程做完整，再加上可插拔的 Agent Worker：用 SQLite 做运行账本和任务队列，用租约 fencing、检查点和幂等回放解决崩溃恢复，用 `beforeToolCall` 拦截和不可变审批快照做人工确认；记忆用 FTS5 + revision CAS，外部数据源接 stdio MCP 并只允许写入待确认。连接器只在本机可见浏览器做只读同步和发布页预填，绝不自动提交。验证上有 594 个 Vitest 测试、35 个 E2E 和 10 个离线 Golden Cases，Docker Compose 也实测过。」

## 技能栏可如实填写的关键词

- 语言/框架：TypeScript、Node.js 24、Next.js 16（App Router / Server Actions / Route Handlers）、React 19、Tailwind CSS 4
- 数据与校验：SQLite（better-sqlite3、WAL、FTS5）、Drizzle ORM、Zod
- Agent / AI：`@earendil-works/pi-ai`、`pi-agent-core`、MCP（stdio，`@modelcontextprotocol/sdk`）、Prompt / 工具调用 / 结构化输出
- 测试与交付：Vitest、Playwright、Docker / Docker Compose、GitHub Actions
- 面试时重点展开：durable runtime、审批状态机、长期记忆、评测与可观测；**不要写**「多 Agent 编排、向量数据库、K8s、Postgres/Redis、生产级高并发」等本仓库未实现/未验证内容。

## 未使用 / 未验证（避免写进简历）

- 真实用户数、留存、营收、付费转化；真实模型效果对比或基准分数；真实平台同步成功率、封号率/降风险比例、节省时间百分比。
- 真实平台页面核对：四平台适配器 `verifiedAt: null`（初始配置，仅夹具/假连接器测试）。
- 真实 OTel/Langfuse、Tavily/Brave、外部 MCP 服务器、Linux host 网络连接器：仅假实现/mock/夹具或未实测。
- 多 Agent 编排、向量数据库/真实语义检索、多实例/横向扩展、Postgres/Redis/消息队列、Kubernetes、微服务。
