# 21: 简历与面试材料（求职包装）

**What to build:** 基于已实现功能与真实代码/测试，整理面向后端 / Agent 应用开发岗位的求职材料：项目架构讲解、Claim–Evidence 证据账本、2 分钟项目介绍、演示脚本与高频追问答案、指标数据；所有声明只引用真实实现与可复现验证。

**Blocked by:** 20 开源发布、Docker 一键部署与 CI

**Status:** 可交给AI

## 验收标准

- [ ] `docs/career/` 下产出：
  - `architecture.md` 或复用架构文档并补充面试讲解版：数据流图分三层（非 Agent 独立路径：Web → 领域服务 → SQLite；本地创作浏览器连接器：`connector/` → 系统 Edge/Chrome 持久 profile → 只读同步/发布页预填 → 本机 API/ingest → SQLite，绝不提交；Agent 路径：对话 → Run Ledger → Worker → pi 循环 → 工具/审批 → 记忆/技能 → SSE → `/xray`）、状态机（queued/running/waiting_approval/done/failed + 恢复；审批 pending/approved/dispatching/completed/uncertain 等）、关键取舍（为什么 SQLite、为什么单 worker、为什么 pi-agent-core、为什么审批放 beforeToolCall、为什么先做非 Agent 功能以及如何解耦 Agent、为什么用本地专用浏览器连接器而不是扩展/MCP 自动发布/云端 AI 浏览器、为什么不承诺不封号）
  - `claims-evidence.md`：每条简历/面试声明对应代码文件与测试/命令证据（如非 Agent 独立路径 → 无模型/无 Worker 的 E2E；连接器只读同步/预填绝不提交/配对令牌撤销 → 夹具与契约测试；崩溃恢复 → 测试文件；FTS5 中文检索 → 测试；审批拦截与过期 → 测试；评测通过率 → `npm run eval` 输出）；标注哪些是参考项目设计、哪些是本人实现
  - `interview-qa.md`：业务五问（问题/用户/方案/结果/个人贡献）与技术追问（崩溃恢复如何不重复执行工具、租约并发、SQLite 并发与 WAL、审批状态机、记忆 CAS 与检索排序、PromptPlan、为何不用 LangChain/多 Agent、连接器为何独立进程/不进容器/不自动提交/如何降级、评测如何保证确定性、成本与限流）
  - `demo-script.md`：5–10 分钟演示步骤与预期输出（本地/Compose 启动、连接器真实本机可选演示与假连接器 E2E、真实模型冒烟、E2E 断言、`/xray`、`npm run eval`）
- [ ] 所有数字（测试数量、eval 通过率、延迟/token 等）以实际运行结果为准，写明运行命令与环境；无法验证的数字不写
- [ ] 简历项目描述 2–3 版（偏后端 Agent 平台 / 偏 AI 应用工程），突出 durable runtime、HITL 审批、长期记忆、可观测与评测、SQLite 单实例可靠性；不使用未实现的能力（如多 Agent 编排、向量数据库）作为卖点
- [ ] 个人贡献边界清晰：参考项目仅借鉴设计与模式，列出借鉴点与原创实现点
- [ ] 文档内容与代码一致（引用真实文件名与命令），交叉检查无过时描述
- [ ] 不修改业务代码；仅新增/更新 `docs/career/`（必要时修正 README 链接）

## 技术说明

- 可参考本地 helson-resume-skill 的六层 Agent 模型与 Claim–Evidence 方法，但最终材料以本项目真实证据为准。
- 面试材料避免堆术语与夸大；每个亮点准备「是什么 → 为什么 → 怎么做 → 出问题怎么兜底 → 如何验证」。
- 本票完成后再回到用户处确认对外发布的简历措辞与是否公开仓库。

## Comments
- 2026-12-26：路线调整，票号由 19 改为 20；面试材料补充非 Agent 解耦与独立可用路径。
- 2026-12-26：二次调整，票号由 20 改为 21；面试材料补充本地创作浏览器连接器（只读同步、发布页预填、风险与降级边界）。
