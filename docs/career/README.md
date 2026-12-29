# 求职材料（后端 / Agent 应用开发）

本目录把项目的真实实现、测试与命令行结果整理成可直接准备面试和投递的材料。**所有声明都对应本仓库真实文件与可复现验证**；未验证内容明确标注为边界，不写成卖点。

> 核验基线：2026-12-30，Windows 11 / Node v24.21.0 本机门禁。具体数字与命令见 [`claims-evidence.md`](claims-evidence.md) 第 1 节；代码变化后请重跑门禁并更新数字。

## 文件导航

| 文件 | 内容 | 用法 |
| --- | --- | --- |
| [`architecture.md`](architecture.md) | 2 分钟项目介绍、三层数据流图、运行/审批/待执行任务状态机、7 个关键取舍 | 面试前梳理系统全局；讲「是什么 → 为什么 → 怎么做 → 怎么兜底 → 怎么验证」 |
| [`claims-evidence.md`](claims-evidence.md) | 逐条声明的代码证据、测试/命令证据、边界；参考项目借鉴 vs 本项目原创；验证门禁数字 | 写简历/答追问前核对，避免说过头 |
| [`interview-qa.md`](interview-qa.md) | 业务五问、12 个技术追问、高压速答、红线与替代表述 | 模拟面试与口述练习 |
| [`demo-script.md`](demo-script.md) | 5–10 分钟演示脚本：非 Agent、Agent 审批、连接器、评测、Docker、可选真实模型冒烟 | 现场/录屏演示；含预期输出与降级方案 |
| [`resume.md`](resume.md) | 简历项目描述 3 版（偏后端平台 / 偏 AI 应用工程 / 精简版）+ 30 秒电梯陈述 + 技能关键词 | 按岗位 JD 选用；**对外投递前待用户确认措辞与仓库是否公开** |

## 一分钟速览（可复现事实）

- **架构**：单用户本地部署的开源 MIT 自媒体内容运营 Agent 工作台；非 Agent 路径（Web → 领域服务 → SQLite）、本地浏览器连接器（独立进程、可见系统浏览器、只读同步/预填绝不提交）、可选 Agent 路径（Web → SQLite Run Ledger → Worker → pi-agent-core 循环 → 工具/审批/记忆/技能 → SSE/`/xray`）三层解耦。
- **可靠性**：SQLite WAL + `BEGIN IMMEDIATE` 认领 + `lease_owner + attempts` 租约 fencing + 检查点/已完成工具幂等回放 + 24h 审批不可变快照/单赢家 dispatch + `uncertain` 不自动重试 + 预算/超时/步数/无进展保护。
- **验证（2026-12-30）**：`npm run typecheck`、`npm run lint`（0 error/0 warning）、`npm run build` 通过；`npx vitest run` **97 文件 594 测试**；`npm run eval` **10/10（100%，离线确定性假提供方）**；`npx playwright test` **35 E2E 通过**；Docker Compose 本地完成构建/健康检查/Web 与 Worker 同时启动迁移/备份/优雅停机/非 Agent 与 fake 模型冒烟（另有 4 进程并发迁移单测）。
- **未验证边界**：真实模型冒烟未在本环境运行；四平台真实页面 `verifiedAt: null`（`adapterVersion 1.1.0`）；真实 OTel/Langfuse、Tavily/Brave、外部 MCP、Linux host 网络连接器未实测；多 Agent、向量数据库、多实例横向扩展未实现；不承诺不封号。

## 对外发布前需用户确认

1. `resume.md` 三版中选用哪一版/如何按目标 JD 改写；数字与日期是否符合投递时点。
2. 仓库是否公开（公开后再在简历放链接）；是否需要调整项目名称/个人署名。
3. 是否需要补充个人角色说明（当前按「个人开源项目，使用 AI 编程工具辅助」如实表述）。
