# 15: Agent 业务工具与 AI 增强（适配、检查、排期、周报）

**What to build:** 把已有非 Agent 领域服务（04 版本/素材/发布包、05 规格合规、06 日历回执库存、07 连接器只读同步、08 流量仪表盘/确定性周报、09 发布辅助/预填）包装成 Agent 工具，并补上 AI 能力：用模型结构化输出生成/重生成平台版本、可选的 AI 合规建议、AI 周报叙述与建议。所有工具复用原服务层，不复制业务逻辑；模型未配置或 Worker 未启动时，04–09 的手动功能保持可用。

**Blocked by:** 14 分层长期记忆与风格偏好

**Status:** 已完成

## 验收标准

- [x] 工具注册（均入运行时注册表、参数 Zod 校验、project/run 来自运行上下文、只操作真实存在的项目、风险级别显式）：
  - `generate_platform_variants`：输入项目/母稿与目标平台列表（默认 4 平台），调用票 10 的模型能力按平台调性 + 显式风格偏好 + 相关记忆轻度改编，输出结构化结果并经 Zod 校验；每平台 3 个标题（默认选定第 1 个）、正文/口播稿、标签、简介、封面文案；生成新批次，失败不破坏旧版本；风险 `write`（Ask 需审批）
  - `regenerate_platform_variant`：仅重生成单个平台（新批次），风险 `write`
  - `update_variant` / `select_title`：编辑字段与切换选定标题，复用票 04 服务并校验合法性；风险 `write`
  - `build_publish_pack`：由选定版本与图片素材生成发布包快照，风险 `write`；`list_project_assets`：只读素材清单，风险 `read`
  - `check_platform_spec`（read）与 `check_compliance`（read，规则结果 + 可选 AI 辅助）：AI 辅助调用模型做结构化风险建议（Zod 校验），失败时降级为仅规则结果并在结果中提示；明确声明「不是法律意见、不承诺不被处置」
  - `schedule_publish`、`update_publish_receipt`、`update_project_status`（风险 `write`）、`list_schedule`（`read`）
  - `get_traffic_summary`（`read`）与 `generate_weekly_report`（`write`）：复用票 08 的确定性汇总，再由模型生成叙述与下周建议；无流量数据时说明缺失而不编造数字；保存到 `weekly_reports` 并标记生成方式 `agent`；模型失败时保留规则/确定性结果并给出明确错误
- [x] 工具 handler 只做参数适配、运行上下文/审批接入和服务调用；不复制 CSV 解析、规则匹配、发布包构建、汇总或 CRUD 逻辑；服务层不反向依赖 `lib/agent`
- [x] 假模型脚本化结构化输出下，生成/重生成/校验失败（畸形输出）有明确错误且旧版本保留；真实模型只做可选冒烟
- [x] 权限交互：`write` 工具在 Ask 模式进入审批、Auto 自动执行、Explore 直接拒绝；`read` 自动放行（复用票 12 矩阵与测试）
- [x] 项目页 AI 入口：生成/重生成平台版本、AI 合规建议有加载/失败状态，失败不破坏已有版本与手动编辑；模型未配置或 Worker 不可用时按钮禁用或隐藏并给出中文提示，页面其余非 Agent 功能不受影响
- [x] 周报页可手动触发生成（现有基础周报入口保留），也可由 Agent 生成增强版并展示/导出；刷新后仍在
- [x] 测试（假模型脚本）：4 平台生成与重生成、畸形输出与旧版本保留、所有工具参数校验与不存在项目拒绝、风险级别/审批矩阵、AI 合规失败降级、周报无数据不编造与 AI 失败降级、工具复用服务（不重复实现）
- [x] Playwright E2E（假模型脚本）：侧边栏或 AI 入口触发适配 4 平台（Ask 审批通过）→ 编辑/切换选定/单平台重生成 → 规格与合规检查 → 加入日历并更新回执 → 生成增强周报；刷新后仍在；并在不配置模型/不启动 Worker 时跑通 04–09 的非 Agent E2E
- [x] 解耦约束：`src/lib/content`、`src/lib/assets`、`src/lib/publish`、`src/lib/traffic`、`src/lib/report` 不 import `src/lib/agent`、`src/lib/ai`、pi 包；工具封装放 `src/lib/agent/tools/`
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 工具 handler 放 `src/lib/agent/tools/`（按业务分组或单文件按规模拆分），调用已有 `lib/content`、`lib/publish`、`lib/traffic`、`lib/report` 服务；PromptPlan 偏好/记忆注入复用票 14。
- 结构化输出 schema（Zod）放领域模块（如 `src/lib/content/ai-schemas.ts`），不 import `lib/agent`；实际模型调用与解析经票 10 的 `lib/ai` 小函数。
- 编辑学习 hook（票 14）在版本保存的编排处调用，不放进票 04 的纯 CRUD 领域函数。
- 本票不修改票 04–09 的独立使用路径；所有 AI 入口都调用同一领域服务，确保手动与 Agent 操作读写同一份数据。

## 实现决策（2026-12-29 开发前确定）

- **分层与解耦**：领域服务（`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`）保持不 import `lib/agent`/`lib/ai`/pi。Zod 结构化输出 schema 放 `src/lib/content/ai-schemas.ts`（仅 Zod + 平台常量/校验常量）；模型调用与降级编排放新应用层 `src/lib/workbench-ai/`（可 import `lib/ai`、领域服务、`lib/memory`，禁止被领域模块反向 import，客户端组件只经 Server Action 调用）。工具薄封装放 `src/lib/agent/tools/`，只做 `projectId === context.projectId` 校验、真实项目存在性检查、错误映射与服务调用，不复制规则/CSV/发布包/汇总/CRUD 逻辑。
- **AI 平台版本生成**：`generatePlatformVariants` / `regeneratePlatformVariant` 读取母稿、目标平台（默认 4 平台）、平台调性/已核实规格摘要、显式风格偏好（强约束）与按母稿检索到的相关记忆，经 `generateObject` 输出 `{variants:[{platform,titleCandidates(3),body,tags,intro,coverText}]}` 并由 Zod 校验；要求目标平台集合精确匹配且无重复。先用 `variantInputSchema`（selectedTitleIndex 固定 0）与票 05 硬上限规则对全部平台预校验，全部通过后才写入，任一失败不更新任何旧版本。写入使用新增领域函数 `saveGeneratedVariant`：已有平台版本则 `batch = existing.batch + 1` 覆盖内容并回到第 1 个标题，新平台插入 `batch = 1`。`update_variant` / `select_title` 读取旧版本、合并字段后走 `saveVariantWithSpecCheck`，并在编排处调用 `learnFromVariantEdit`（与手动保存一致）；不修改手动 CRUD 服务行为。
- **AI 合规建议**：`check_compliance` 先执行票 05 规则检查（命中/提醒/免责声明原样返回）；`useAi` 默认 true，调用 `generateObject` 输出最多 8 条 `{field,riskLevel,issue,suggestion}` 建议。模型未配置/调用失败/畸形输出时工具不失败，返回规则结果 + `ai: { status: "fallback", error: 脱敏后的中文错误 }`；成功返回 `ai: { status: "ok", suggestions }`。始终返回规则免责声明并追加 AI 建议参考声明（不是法律意见、不承诺不被处置）。
- **周报增强**：领域 `lib/report/service.ts` 暴露只读确定性构建（不写库）与按指定 `generationMethod` 保存（复用现有 `weekly_reports` 表，无新迁移）。`generateWeeklyReportWithAi` 复用票 08 确定性 summary/markdown，调用 `generateObject` 生成 `{narrative, nextWeekSuggestions(1–5)}`；成功时把 AI 叙述与下周建议写入 `summary.aiNarrative/aiSuggestions` 并追加到 Markdown 新章节，保存 `generationMethod='agent'`。流量 `hasData=false` 时系统提示要求不编造数字，并对包含播放/阅读/点赞/评论/分享/收藏/粉丝/互动数字的模型输出判为不合规；任何模型失败/校验失败均不写 AI 半成品，返回确定性 summary/markdown、`fallback: true` 与明确中文错误（不落库、不编造）。
- **工具清单与风险**：`read`（Explore/Ask/Auto 自动放行）：`list_project_assets`、`check_platform_spec`、`check_compliance`、`list_schedule`、`get_traffic_summary`；`write`（Ask 需审批、Auto 自动执行、Explore 拒绝）：`generate_platform_variants`、`regenerate_platform_variant`、`update_variant`、`select_title`、`build_publish_pack`、`schedule_publish`、`update_publish_receipt`、`update_project_status`、`generate_weekly_report`。项目级工具参数必须含 `projectId` 且等于运行上下文项目并校验项目存在；`update_publish_receipt` 不接受 `source`（固定 manual，避免伪造连接器回执）；`list_project_assets` 不返回 `storagePath`；`generate_weekly_report` 不依赖项目上下文。
- **服务复用映射**：`list_project_assets`→`listAssets`；`build_publish_pack`→`createPublishPackSnapshot`；`check_platform_spec`→`checkVariantSpec`；`check_compliance`→`checkVariantCompliance` + `suggestCompliance`；`schedule_publish`→`createCalendarEntry`；`update_publish_receipt`→`upsertPublishReceipt`；`update_project_status`→`updateProjectStatus`；`list_schedule`→`listProjectCalendarEntries` + `listProjectReceipts`；`get_traffic_summary`→`getDashboardTraffic`（7/30 天）；`generate_weekly_report`→`generateWeeklyReportWithAi`；版本工具→`lib/content` 服务。
- **UI 入口**：平台版本页增加 AI 操作区（生成/重生成当前平台、AI 合规建议按钮，加载与失败中文提示、失败不破坏已有版本与编辑中表单）；项目页提供可用性提示与入口；周报页保留「生成本周周报」（确定性 manual），新增「AI 增强周报」按钮，展示/导出同一记录，失败保留已有基础周报并明确提示。所有 AI 按钮由 Server Action 调用 `lib/workbench-ai`；模型配置无效或 Worker 心跳不可用时按钮禁用并显示中文提示（前往模型设置/启动 Worker），不影响 04–09 手动路径。
- **模型/测试脚本**：`FAKE_MODEL_SCRIPT` 增加 `e2e-workbench`：结构化请求按 schema/提示返回确定性 4 平台/合规/周报 JSON；对话请求识别「适配/重生成」并返回对应工具调用，用于侧边栏 Ask 审批 E2E。单元测试直接注入 `createFakeModelRuntime` 响应覆盖畸形 JSON/失败；真实模型只做可选冒烟。E2E（`e2e-workbench.spec.ts`）自行启动 Worker，覆盖侧边栏适配 4 平台审批→编辑/切换/重生成→检查→排期/回执→AI 增强周报→刷新保留；其余 04–09 E2E 不启动 Worker/模型脚本仍通过。

## Comments

- 2026-12-26：路线调整新增，承接旧票 09/10/11/12 的 Agent 工具与 AI 增强部分；依赖 04–09 已落地的服务。
- 2026-12-29：开发前确定实现决策（见上）：新增 `lib/workbench-ai` 应用编排层与 `content/ai-schemas.ts`，领域服务不反向依赖；业务工具全部薄封装并显式风险级别；失败预校验/周报降级/合规降级不破坏旧数据；新增 `e2e-workbench` 假模型脚本与版本页/周报页 AI 入口。
- 2026-12-29：完成并验证。新增 `src/lib/content/ai-schemas.ts`（结构化输出 Zod schema 与合规声明）、`src/lib/workbench-ai/`（`variants` 生成/重生成编排与预校验、`compliance` AI 建议与规则降级、`weekly-report` 增强周报与无数据防编造/失败降级、`availability` 模型+Worker 可用性、`errors` 脱敏）、领域补充 `saveGeneratedVariant`/`saveGeneratedVariantWithSpecCheck` 与周报 `prepareWeeklyReport`/`saveWeeklyReport`（无新迁移）；`src/lib/agent/tools/{helpers,content,publish,report}.ts` 注册 14 个业务工具（共 21 个，风险级别/上下文项目/来源防伪造/参数校验/服务复用，错误映射为统一结构）；`e2e-workbench` 假模型脚本（结构化 + 对话工具调用）与 `runtime.ts` 支持；平台版本页/项目页/周报页 AI 入口与禁用提示、`content.ts`/`reports.ts` Server Actions；边界测试新增 `lib/workbench-ai` 与客户端组件约束。验证：`npm run typecheck`、`npm run lint`、`npm run build` 通过；`npx vitest run` 66 个测试文件 397 项通过；`npx playwright test` 22 项通过（含 `e2e/e2e-workbench.spec.ts` 自启 fake + `e2e-workbench` Worker；04–09 等其余 E2E 无 Worker 通过）。另修正 `approvals-api.test.ts` 固定时间 T0 随真实时间过期导致的测试不稳定（改为相对当前时间），与业务代码无关。
