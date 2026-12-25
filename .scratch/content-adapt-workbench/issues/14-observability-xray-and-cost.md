# 14: 可观测性 `/xray` 与成本账本

**What to build:** Agent 运行可观测性：`/xray` 运行列表与详情时间线（PromptPlan 快照、消息、工具参数/结果、审批、token/成本/延迟、错误），结构化 JSON 日志，成本计算与 demo 预算，以及可选的 OTel/Langfuse 导出接口；敏感信息脱敏。

**Blocked by:** 13 声明式技能与外部数据源（MCP 只读工具）

**Status:** 可交给AI

## 验收标准

- [ ] `/xray`（登录后）：列出当前用户的运行（按时间倒序，显示状态、策略、权限模式、项目、模型、步数、token、耗时、成本、创建时间），可按状态/项目简单筛选；不能看到他人运行
- [ ] 运行详情页：时间线展示事件（消息、工具开始/完成/失败、审批请求/决定、运行完成/失败/取消），每项含时间戳与耗时；展示 PromptPlan 快照（技能、偏好、记忆 id、可用工具、系统规则摘要，敏感值脱敏）；工具调用可见参数与结果（超长截断并可展开）；审批可见决定人与时间；头部汇总 token（prompt/completion）、成本、总延迟、模型与提供方
- [ ] 成本账本：`usage_ledger` 增加成本字段与模型单价配置（环境变量或集中价格表，按每百万 token 计算，单位统一微美元/微元并明确）；记录每次模型调用与累计；支持按用户/日与全局（demo）成本/ token 预算阈值检查（超出时新运行被拒绝或报明确错误），环境变量可配
- [ ] 结构化日志：Worker 与关键服务输出 JSON 日志（`ts`、`level`、`event`、`run_id`、`user_id`、`tool`、`duration_ms`、`error_kind` 等），日志中不包含 API Key、密码、Cookie、完整记忆内容/正文；提供脱敏工具与测试
- [ ] 导出接口：定义 trace/metrics 导出器接口（no-op 默认实现 + 测试用假导出器）；可选启用 OTel 或 Langfuse（环境变量开关，未配置时无网络调用、不影响启动）；在运行/工具/审批关键节点发出 span/事件；真实导出仅做可选冒烟，不进入 CI
- [ ] 项目页侧边栏提供当前运行跳转 `/xray` 详情的入口（或显示 run id/链接）
- [ ] 测试：成本计算（已知 token 与单价）、预算超限拒绝、日志脱敏、跨用户 `/xray` 拒绝、假导出器收到关键事件；`typecheck`、`lint`、`build`、Vitest 通过
- [ ] Playwright E2E：完成一次带工具调用与审批的运行 → 打开 `/xray` 看到时间线、PromptPlan、审批与用量。

## 技术说明

- 模块放 `src/lib/observability/`（logger、trace-exporter、pricing、budget）与页面 `src/app/xray/`。
- 价格表仅用于估算展示，不承诺账单精度；未知模型单价记为 0 并提示未配置。
- 导出器失败必须被捕获，不影响 Agent 运行；导出内容同样脱敏。
- 日志写入 stdout/stderr（Docker 友好），不落业务库（运行账本已落库）。

## Comments
