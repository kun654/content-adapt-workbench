# 15: Agent 业务工具与 AI 增强（适配、检查、排期、周报）

**What to build:** 把已有非 Agent 领域服务（04 版本/素材/发布包、05 规格合规、06 日历回执库存、07 连接器只读同步、08 流量仪表盘/确定性周报、09 发布辅助/预填）包装成 Agent 工具，并补上 AI 能力：用模型结构化输出生成/重生成平台版本、可选的 AI 合规建议、AI 周报叙述与建议。所有工具复用原服务层，不复制业务逻辑；模型未配置或 Worker 未启动时，04–09 的手动功能保持可用。

**Blocked by:** 14 分层长期记忆与风格偏好

**Status:** 可交给AI

## 验收标准

- [ ] 工具注册（均入运行时注册表、参数 Zod 校验、project/run 来自运行上下文、只操作真实存在的项目、风险级别显式）：
  - `generate_platform_variants`：输入项目/母稿与目标平台列表（默认 4 平台），调用票 10 的模型能力按平台调性 + 显式风格偏好 + 相关记忆轻度改编，输出结构化结果并经 Zod 校验；每平台 3 个标题（默认选定第 1 个）、正文/口播稿、标签、简介、封面文案；生成新批次，失败不破坏旧版本；风险 `write`（Ask 需审批）
  - `regenerate_platform_variant`：仅重生成单个平台（新批次），风险 `write`
  - `update_variant` / `select_title`：编辑字段与切换选定标题，复用票 04 服务并校验合法性；风险 `write`
  - `build_publish_pack`：由选定版本与图片素材生成发布包快照，风险 `write`；`list_project_assets`：只读素材清单，风险 `read`
  - `check_platform_spec`（read）与 `check_compliance`（read，规则结果 + 可选 AI 辅助）：AI 辅助调用模型做结构化风险建议（Zod 校验），失败时降级为仅规则结果并在结果中提示；明确声明「不是法律意见、不承诺不被处置」
  - `schedule_publish`、`update_publish_receipt`、`update_project_status`（风险 `write`）、`list_schedule`（`read`）
  - `get_traffic_summary`（`read`）与 `generate_weekly_report`（`write`）：复用票 08 的确定性汇总，再由模型生成叙述与下周建议；无流量数据时说明缺失而不编造数字；保存到 `weekly_reports` 并标记生成方式 `agent`；模型失败时保留规则/确定性结果并给出明确错误
- [ ] 工具 handler 只做参数适配、运行上下文/审批接入和服务调用；不复制 CSV 解析、规则匹配、发布包构建、汇总或 CRUD 逻辑；服务层不反向依赖 `lib/agent`
- [ ] 假模型脚本化结构化输出下，生成/重生成/校验失败（畸形输出）有明确错误且旧版本保留；真实模型只做可选冒烟
- [ ] 权限交互：`write` 工具在 Ask 模式进入审批、Auto 自动执行、Explore 直接拒绝；`read` 自动放行（复用票 12 矩阵与测试）
- [ ] 项目页 AI 入口：生成/重生成平台版本、AI 合规建议有加载/失败状态，失败不破坏已有版本与手动编辑；模型未配置或 Worker 不可用时按钮禁用或隐藏并给出中文提示，页面其余非 Agent 功能不受影响
- [ ] 周报页可手动触发生成（现有基础周报入口保留），也可由 Agent 生成增强版并展示/导出；刷新后仍在
- [ ] 测试（假模型脚本）：4 平台生成与重生成、畸形输出与旧版本保留、所有工具参数校验与不存在项目拒绝、风险级别/审批矩阵、AI 合规失败降级、周报无数据不编造与 AI 失败降级、工具复用服务（不重复实现）
- [ ] Playwright E2E（假模型脚本）：侧边栏或 AI 入口触发适配 4 平台（Ask 审批通过）→ 编辑/切换选定/单平台重生成 → 规格与合规检查 → 加入日历并更新回执 → 生成增强周报；刷新后仍在；并在不配置模型/不启动 Worker 时跑通 04–09 的非 Agent E2E
- [ ] 解耦约束：`src/lib/content`、`src/lib/assets`、`src/lib/publish`、`src/lib/traffic`、`src/lib/report` 不 import `src/lib/agent`、`src/lib/ai`、pi 包；工具封装放 `src/lib/agent/tools/`
- [ ] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 工具 handler 放 `src/lib/agent/tools/`（按业务分组或单文件按规模拆分），调用已有 `lib/content`、`lib/publish`、`lib/traffic`、`lib/report` 服务；PromptPlan 偏好/记忆注入复用票 14。
- 结构化输出 schema（Zod）放领域模块（如 `src/lib/content/ai-schemas.ts`），不 import `lib/agent`；实际模型调用与解析经票 10 的 `lib/ai` 小函数。
- 编辑学习 hook（票 14）在版本保存的编排处调用，不放进票 04 的纯 CRUD 领域函数。
- 本票不修改票 04–09 的独立使用路径；所有 AI 入口都调用同一领域服务，确保手动与 Agent 操作读写同一份数据。

## Comments

- 2026-12-26：路线调整新增，承接旧票 09/10/11/12 的 Agent 工具与 AI 增强部分；依赖 04–09 已落地的服务。
