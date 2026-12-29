# 21: 简历与面试材料（求职包装）

**What to build:** 基于已实现功能与真实代码/测试，整理面向后端 / Agent 应用开发岗位的求职材料：项目架构讲解、Claim–Evidence 证据账本、2 分钟项目介绍、演示脚本与高频追问答案、指标数据；所有声明只引用真实实现与可复现验证。

**Blocked by:** 20 开源发布、Docker 一键部署与 CI

**Status:** 已完成

## 实现决策（开发前先定）

- **只做文档，不改业务代码**：新增 `docs/career/` 下 `README.md`（索引）、`architecture.md`（面试讲解版三层数据流、状态机、关键取舍）、`claims-evidence.md`（声明 → 代码/测试/命令证据 + 借鉴与原创边界）、`interview-qa.md`（业务五问 + 技术追问）、`demo-script.md`（5–10 分钟演示脚本）、`resume.md`（3 版简历项目描述）；仅同步 README 链接与票/status/交接文档中的过时“票 21 未开始”表述。
- **数字口径**：以 2026-12-30 本机（Windows 11、Node 24.21.0）实际门禁输出为准：Vitest 97 文件 594 测试、Playwright 35 E2E、`npm run eval` 10/10。评测的 token/耗时来自离线确定性假提供方（18 次调用均未定价），不能当作真实模型延迟或成本；不写未实测的延迟/省时/封号率等数字。
- **验证边界如实披露**：四平台真实页面 `verifiedAt: null`（`adapterVersion 1.1.0`）；真实模型冒烟未在本环境运行；真实 OTel/Langfuse、真实 Tavily/Brave、外部 MCP 服务器仅用假实现/本地 mock/夹具验证；多 Agent 编排、向量数据库、横向扩展未实现；不承诺不封号。
- **贡献边界**：参考项目仅借鉴设计与模式（OpenDot、miniclaw、craft-agents-oss、pi-coding-agent 等，详见 `docs/research/oss-references-and-pain-points.md`）；本项目业务实现、测试、脚本与文档为原创（开发过程使用 AI 辅助，最终公开措辞与仓库可见性待用户确认）。不复制第三方代码/选择器/页面脚本。
- **验收与测试计划**：逐条核对每个亮点的「是什么 → 为什么 → 怎么做 → 出问题怎么兜底 → 如何验证」；文档中引用的文件名、函数名与命令用 grep/实际运行核对；不改业务代码，仍执行完整门禁（typecheck、lint、vitest、build、eval、playwright）并记录结果。
- **待用户确认**：对外投递的简历措辞（`resume.md` 三版取舍）与仓库是否公开。

## 验收标准

- [x] `docs/career/` 下产出：
  - `architecture.md` 或复用架构文档并补充面试讲解版：数据流图分三层（非 Agent 独立路径：Web → 领域服务 → SQLite；本地创作浏览器连接器：`connector/` → 系统 Edge/Chrome 持久 profile → 只读同步/发布页预填 → 本机 API/ingest → SQLite，绝不提交；Agent 路径：对话 → Run Ledger → Worker → pi 循环 → 工具/审批 → 记忆/技能 → SSE → `/xray`）、状态机（queued/running/waiting_approval/done/failed + 恢复；审批 pending/approved/dispatching/completed/uncertain 等）、关键取舍（为什么 SQLite、为什么单 worker、为什么 pi-agent-core、为什么审批放 beforeToolCall、为什么先做非 Agent 功能以及如何解耦 Agent、为什么用本地专用浏览器连接器而不是扩展/MCP 自动发布/云端 AI 浏览器、为什么不承诺不封号）
  - `claims-evidence.md`：每条简历/面试声明对应代码文件与测试/命令证据（如非 Agent 独立路径 → 无模型/无 Worker 的 E2E；连接器只读同步/预填绝不提交/配对令牌撤销 → 夹具与契约测试；崩溃恢复 → 测试文件；FTS5 中文检索 → 测试；审批拦截与过期 → 测试；评测通过率 → `npm run eval` 输出）；标注哪些是参考项目设计、哪些是本人实现
  - `interview-qa.md`：业务五问（问题/用户/方案/结果/个人贡献）与技术追问（崩溃恢复如何不重复执行工具、租约并发、SQLite 并发与 WAL、审批状态机、记忆 CAS 与检索排序、PromptPlan、为何不用 LangChain/多 Agent、连接器为何独立进程/不进容器/不自动提交/如何降级、评测如何保证确定性、成本与限流）
  - `demo-script.md`：5–10 分钟演示步骤与预期输出（本地/Compose 启动、连接器真实本机可选演示与假连接器 E2E、真实模型冒烟、E2E 断言、`/xray`、`npm run eval`）
- [x] 所有数字（测试数量、eval 通过率、延迟/token 等）以实际运行结果为准，写明运行命令与环境；无法验证的数字不写
- [x] 简历项目描述 2–3 版（偏后端 Agent 平台 / 偏 AI 应用工程），突出 durable runtime、HITL 审批、长期记忆、可观测与评测、SQLite 单实例可靠性；不使用未实现的能力（如多 Agent 编排、向量数据库）作为卖点
- [x] 个人贡献边界清晰：参考项目仅借鉴设计与模式，列出借鉴点与原创实现点
- [x] 文档内容与代码一致（引用真实文件名与命令），交叉检查无过时描述
- [x] 不修改业务代码；仅新增/更新 `docs/career/`（必要时修正 README 链接）

## 技术说明

- 可参考本地 helson-resume-skill 的六层 Agent 模型与 Claim–Evidence 方法，但最终材料以本项目真实证据为准。
- 面试材料避免堆术语与夸大；每个亮点准备「是什么 → 为什么 → 怎么做 → 出问题怎么兜底 → 如何验证」。
- 本票完成后再回到用户处确认对外发布的简历措辞与是否公开仓库。

## Comments
- 2026-12-26：路线调整，票号由 19 改为 20；面试材料补充非 Agent 解耦与独立可用路径。
- 2026-12-26：二次调整，票号由 20 改为 21；面试材料补充本地创作浏览器连接器（只读同步、发布页预填、风险与降级边界）。
- 2026-12-30：开始票 21。按「先改文档再实现」补充实现决策：仅新增 `docs/career/` 求职材料并同步索引/状态文档，不改业务代码；数字以本机实际门禁/eval 输出为准，如实披露未验证边界与参考项目借鉴边界；对外简历措辞与仓库是否公开留待用户确认。
- 2026-12-30：完成票 21（仅文档，不改业务代码）。新增 `docs/career/`：`README.md`（索引与待确认项）、`architecture.md`（2 分钟介绍、三层数据流、运行/审批/外部任务状态机、7 项取舍）、`claims-evidence.md`（12 组声明 → 代码/测试/命令证据、验证门禁数字、参考项目借鉴 vs 原创实现、不得作为卖点的未实现项）、`interview-qa.md`（业务五问、12 个技术追问、高压速答、红线替代表述）、`demo-script.md`（5–10 分钟演示脚本与预期输出，含本地/Compose/假连接器 E2E/真实模型手动冒烟）、`resume.md`（偏后端 Agent 平台 / 偏 AI 应用工程 / 精简版 3 版简历 + 30 秒电梯陈述 + 技能关键词）。同步 README 链接、spec、status/handoff/workflow/architecture 中的过时「票 21 未开始」表述。门禁（2026-12-30）：`npm run typecheck` 通过；`npm run lint` 0 error/0 warning；`npx vitest run` 97 文件 594 测试全部通过；`npm run build` 通过；`npm run eval` 10/10（100%，avgSteps=1.8、promptTokens=86274、completionTokens=275、unpricedCalls=18、durationMs=686、costMicros=null）；`npx playwright test` 35 passed（2.5m）。对外投递的简历措辞与仓库是否公开仍待用户确认；真实模型冒烟与四平台真实页面核对保持未验证边界。
- 2026-12-30：按用户要求对 `docs/career/` 材料清单逐项复核并调整（仅文档，无业务代码改动，未重跑全部门禁）：① `architecture.md` 的 `external_actions` 状态与 `src/lib/mcp/service.ts` 对齐（`pending → executing → executed/failed/uncertain`，`confirmed` 仅保留在类型/标签中）；② `claims-evidence.md` C7 移除不存在的 `src/lib/connector/api.ts`、补充 `pair` 路由；C10 明确令牌/配对码在 37 表事务内清理；③ `interview-qa.md` 区分 Docker 实测与 4 进程并发迁移单测、明确 T11 权限边界（Auto 下普通 write 可自动执行，不能写成所有写操作都审批）与 `/xray`/日志脱敏 vs 外部观测导出边界、研究默认 8 条可配上限 10 条；④ `resume.md` 避免「避免重复执行外部副作用」「所有外部内容标记」的过度表述，D 版「单测」改「Vitest 测试」；⑤ `demo-script.md` 按 `src/lib/ai/fake-scripts.ts` 校准拒绝与 Explore 回复；⑥ `README.md`/`handoff-prompt.md` 修正 7 个关键取舍与 5–10 分钟演示脚本，并同步票 21 推送状态 `cd48230`。已通过引用路径、Markdown 相对链接与关键代码常量复核。
