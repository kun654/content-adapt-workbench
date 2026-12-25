# 19: 简历与面试材料（求职包装）

**What to build:** 基于已实现功能与真实代码/测试，整理面向后端 / Agent 应用开发岗位的求职材料：项目架构讲解、Claim–Evidence 证据账本、2 分钟项目介绍、演示脚本与高频追问答案、指标数据；所有声明只引用真实实现与可复现验证。

**Blocked by:** 18 账号数据导出与删除（隐私）

**Status:** 可交给AI

## 验收标准

- [ ] `docs/career/` 下产出：
  - `architecture.md` 或复用架构文档并补充面试讲解版：一张端到端数据流图（对话 → Run Ledger → Worker → pi 循环 → 工具/审批 → 记忆/技能 → SSE → `/xray`）、状态机（queued/running/waiting_approval/done/failed + 恢复）、关键取舍（为什么 SQLite、为什么单 worker、为什么 pi-agent-core、为什么审批放 beforeToolCall）
  - `claims-evidence.md`：每条简历/面试声明对应代码文件与测试/命令证据（如崩溃恢复 → 测试文件；FTS5 中文检索 → 测试；审批跨用户拒绝 → 测试；评测通过率 → `npm run eval` 输出）；标注哪些是参考项目设计、哪些是本人实现
  - `interview-qa.md`：业务五问（问题/用户/方案/结果/个人贡献）与技术追问（崩溃恢复如何不重复执行工具、租约并发、SQLite 并发与 WAL、审批状态机、记忆 CAS 与检索排序、PromptPlan、为何不用 LangChain/多 Agent、评测如何保证确定性、成本与限流）
  - `demo-script.md`：5–10 分钟演示步骤与预期输出（本地/Compose 启动、真实模型冒烟、E2E 断言、`/xray`、`npm run eval`）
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
