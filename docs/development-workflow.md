# 开发与交接流程

本文件把 `CLAUDE.md` 的「开发流程（每个任务开始前必做）」展开为可照着执行的清单，方便不了解项目的人或新窗口接手。项目约定冲突时以 `CLAUDE.md` 与 `.scratch/content-adapt-workbench/spec.md` 为准。

## 1. 开始前先读

1. `.scratch/content-adapt-workbench/spec.md`（总规格、路线、数据模型、边界与安全约束）。
2. 对应票据 `.scratch/content-adapt-workbench/issues/<NN>-*.md`（`What to build`、`Status`、验收标准、技术说明、实现决策、Comments）。
3. `docs/architecture.md`（分层、目录、边界规则、当前落地）。
4. 相关说明：`docs/connector.md`（连接器/预填/回执）、`docs/rules.md`（规格/合规规则）、`docs/design-system.md`（界面）、`README.md`、`docs/status.md`、相关 `docs/adr/`。
5. 需要改代码时再读对应源码与既有测试（先看同领域已有写法与边界测试，保持风格一致）。

## 2. 先改文档，再改代码

动手前先把要做的事写清楚：

- **spec**（`.scratch/content-adapt-workbench/spec.md`）：涉及全局行为/数据模型/安全边界/跨票约定时，补充「实现约定」或修订对应段落。
- **ticket**（`.scratch/content-adapt-workbench/issues/<NN>-*.md`）：在 `## 实现决策（开发前先定）`（没有则新建）写范围、方案、边界/安全约束、验收与测试计划；在 `## Comments` 追加一条带日期（`YYYY-MM-DD`）的说明。
- 文档只写确定的事实与约束，不伪造联网来源、官方口径或实测日期；`verifiedAt` 只能在本机真实页面核对通过后手工更新。

## 3. 实现与测试

- 遵守全局编码准则：先思考并写明假设、不确定先提问；只写解决问题所需的最少代码，不做推测性设计；精准改动，不顺手改无关代码；发现无关死代码只提出不删除；每一行 diff 都能追溯到任务。
- 目标驱动：加校验先写非法输入测试，修 bug 先写复现测试，重构前后测试都通过；多步骤任务先列简短计划（步骤 → 验证项）。
- 常用落位（详见 `docs/architecture.md`）：
  - 接入层：`src/app/**`（页面、Server Actions、Route Handlers；主页面在 `src/app/(main)/` 共享 `layout.tsx` 顶栏）、`src/components/**`（领域组件或 `layout/`），不直接写 SQL/调模型；测试公共库辅助放 `src/test/`。
  - 应用服务/领域/基础设施：`src/lib/**`，按票号对应模块落位（如票 23 `src/lib/comments`）；不引入 `lib/agent`、`lib/ai`、pi 包到非 Agent 领域（有边界测试守护）。
  - 连接器：`connector/**` 独立进程，不进入 Next 构建；选择器/URL/白名单进 `connector/adapters/<platform>/adapter.config.json`，公共流程进 `connector/adapters/common/`，夹具进 `fixtures/`；流程/选择器变化递增 `adapterVersion`；`verifiedAt` 不随夹具/配置刷新。
  - 数据库：改 `src/lib/db/schema.ts` 后用 `npm run db:generate` 生成迁移（不要手写 `drizzle/` 迁移），新增表在 `docs/architecture.md` 记录。
  - 测试：Vitest 用临时 SQLite/夹具，不访问真实平台、不联网；E2E 用 `e2e/fake-connector.mjs` 假连接器与系统 Edge，不启动真实浏览器连接器；新增 E2E 注意既有测试共用一个 E2E 库（workers=1），必要时在用例开头重置假连接器状态。

### 票 07/09/23 相关硬约束（实现时必须保持）

- 不自动发布/提交：预填只允许 `fill` 与 `setInputFiles`，不点击发布/提交/确认按钮、不触发回车、不调用平台发布接口；不点赞/评论/关注/私信。
- 评论只读同步（票 23）：只读取自己账号创作后台可见评论，不抓取他人账号/公开页面评论，不做自动回复、点赞、私信、评论删除或批量互动；评论只存最小字段，失败批次不写不覆盖，无法确认空列表按保守失败；评论内容作为不可信外部输入隔离（PromptPlan 规则、Agent 工具结果标记 `untrusted`），不整批塞入提示词；转灵感必须人工触发且服务端重算校验、拒绝重复转换；评论页配置为待核对初始值，`verifiedAt` 保持 `null`。
- 不绕过验证码/风控；不代理/指纹伪装；真实连接器必须可见窗口非 headless；连接器与工作台接口只监听/限制 `127.0.0.1` 并校验 Host/Origin。
- Cookie/平台密码不写入工作台；风险确认状态与令牌只存连接器本地状态文件；浏览器 profile/状态不进 Git/备份/导出；工作台只存令牌哈希。
- 预填素材路径限定上传根目录（默认 `data/uploads`，`CONNECTOR_UPLOAD_DIR` 对齐 `UPLOAD_DIR`），拒绝穿越/绝对路径/符号链接/缺失/非法 MIME；大文件不读入 JS 内存；上传完成后再填依赖字段。
- 预填前复用票 05 规则阻止硬上限/高风险/站外联系方式/必填为空；未风险确认、未配对、令牌撤销、未登录/风控/页面改版/陌生内容均停止并回退辅助 A，不自动重试。
- 回执仅唯一命中才写（链接优先，其次标题 + 窗口；歧义/未命中不写）；重复检测幂等；可手动改回 `manual`。
- 产品文案不使用「自动发布 / 一键分发 / 绝不封号」；不复制第三方项目代码、选择器或页面脚本。
- `verifiedAt` 仅在本机真实页面核对通过后手工更新；当前四平台 `verifiedAt: null`（真实页面核对暂停）。

## 4. 完成后更新文档与票据

1. `docs/architecture.md`：当前已落地、新目录/表/接口/边界说明。
2. `README.md`、`docs/status.md`：功能清单、票据状态、最近验证结果、已知限制。
3. `docs/connector.md`（如涉及连接器/预填/回执）、`docs/rules.md`（如涉及规则）、`.env.example`（如新增环境变量）。
4. 票据：勾选验收项；在 `## Comments` 追加完成评论（实现摘要、验证命令与结果、未做事项/已知限制）；只有全部验证通过才把 `Status:` 按 `docs/agents/triage-labels.md` 改为 `已完成`（若未通过保持原状态并说明原因）。
5. 若过程中发现新的风险/待办，写入票据或在完成评论如实说明，不隐瞒失败或跳过项。

## 5. 验证门禁

```bash
npm run typecheck
npm run lint
npx vitest run
npm run build
npm run eval          # 评测框架改动/需要时必跑
npx playwright test   # 需要时/涉及页面或契约时必跑
```

- 全部通过后才算完成；失败要修复或如实汇报失败输出，不伪造通过。
- 结束后清理自己启动的后台进程；不要提交 `.env`、`data/`、`test-results/`、`.tmp/` 等本地产物。
- 验证通过并更新文档后向用户汇报；按项目根目录 CLAUDE.md「不要自动 commit，不要自动开始下一张票」，改动保留在工作区，待用户检查确认后再提交/推送（不提交 `.env`、`data/`、`test-results/`、`.tmp/` 等本地产物）。票 01–32 已全部完成（票 29 为数据大屏数字滚动、卡片悬浮与平台色可视化，票 30 为双趋势大组件与平台 3D 翻转卡片，票 31 为全局助手侧边栏与设置中心左右布局，票 32 为默认会话/不绑定内容项目），票 21 材料清单已按用户要求逐项复核调整；用户仍可检查或插入反馈。

## 6. 当前进度与下一步

- 最近提交：`16d586e`（票 21 求职材料审查）为当前 HEAD；票 24 已提交 `edfcdaf`；票 28 已提交 `9bd819e`、票 27 已提交 `870b039`；更早 `19c713c`（票 26）、`e73763a`（票 16/22/25）、`c87187f`（票 10–15）、`151305c`（票 07–09）；票 23 已提交 `33c179d`、票 17 已提交 `3335470`、票 18 已提交 `bda333a`；票 19 已推送 `35998ce`、票 20 已推送 `5f66262`、票 21 已推送 `cd48230`。票 29、票 30、票 31 与票 32 的改动已完成并验证，**保留在工作区未提交**，待用户确认（以 `git log -1` / `git status` 为准）。
- 票 31「全局助手侧边栏与设置中心左右布局」已完成并验证（**工作区未提交**）：`AppShell` 全局右下「助手」悬浮按钮 + 可拖拽 `AssistantSidebar`（360–760px 受视口约束、键盘方向键/Home/End、`localStorage` 键 `workbench:assistant-width`、打开时主内容预留 `--assistant-width`、手机全屏、关闭即卸载重置新会话）；侧栏顶部「已记住」自动记忆与撤销（`POST /api/projects/[projectId]/memories/forget`）、项目/会话选择（默认新会话）、新会话按钮、技能/MCP 手动选择（`skillIds`/`dataSourceIds`，显式空数组表示不注入/不注册）、只读执行模式跳转设置、进行中会话提示、底部仅输入框与发送按钮；`/agent` 重定向 `/data`，主导航收敛为发布/数据/热点三项，项目页移除内嵌侧栏与「已记住」卡片；`GET /api/projects` 与扩展的 `getProjectChatState`；设置中心 `settings/layout.tsx` + `SettingsNav` 左侧菜单（模型设置/平台/MCP 数据源/技能/记忆/数据与导入）+ 右侧平面 `SettingsSection`，`/settings` 重定向 `/settings/model`，模型设置新增本机执行模式选择（仅影响新运行）；连接器 `disabledPlatforms`（`state.json` 持久化、`/status` 返回、`POST /platform-state`、禁用拒绝打开登录/同步/评论同步、定时同步跳过）与平台卡片禁用/启用；假连接器同步；`next.config.ts` 关闭 `devIndicators` 避免开发徽标遮挡。2026-12-30 门禁：typecheck/lint 通过、Vitest 99 文件 610 测试、build 通过、Playwright 42 E2E 通过（3.0m）；未改 schema/迁移，`npm run eval` 未重跑。
- 票 30「数据大屏双趋势大组件与平台 3D 翻转卡片」已完成并验证（仅 `/data` 演示分析区 UI）：`demo-data.ts` 新增 `viewsSeries`、平台 `views` 与平台年龄/城市 `profile`；`demo-fan-chart.tsx` 泛化为 `demo-trend-chart.tsx`；新增 `demo-platform-cards.tsx`（4 张 `<button>` 3D 翻转卡，CSS `perspective` + `preserve-3d` + `rotateY(180deg)` + `backface-visibility: hidden` + 560ms transition，`aria-pressed`/`aria-hidden`，reduced-motion 瞬时切换）；`demo-overview.tsx` 改为两个合并趋势大组件 + 两个次级 KPI + 平台翻转卡 + 既有 Top 5/运营提示；`data/page.tsx` 生产占位文案同步；`demo-data.test.ts` 4 测试、`e2e/dashboard-flip-cards.spec.ts` 4 E2E。2026-12-30 门禁：typecheck/lint 通过、Vitest 98 文件 602 测试、build 通过、Playwright 41 E2E 通过（3.0m）；仅 UI 改动未重跑 eval。
- 票 29「数据大屏数字滚动与卡片动效优化」已完成并验证（仅 `/data` UI，**工作区未提交**）：新增 `src/components/dashboard/{count-up-format.ts,count-up-number.tsx,platform-accent.ts}`，`globals.css` 新增数据大屏阴影/平台色/位移 Token、`.dashboard-card`（hover -8px + 加深阴影，CSS transition，触控不位移，reduced-motion 归零）与 `.count-up-number`；演示概览/真实流量/平台排期/发布队列接入数字滚动（2000ms、进入视口触发一次、SSR/无 JS/reduced-motion 显示目标值）与平台色圆点/顶部细条/轻量光晕/堆叠占比条；`count-up-format.test.ts` 6 测试、`e2e/dashboard-motion.spec.ts` 2 E2E。2026-12-30 门禁：typecheck/lint 通过、Vitest 98 文件 600 测试、build 通过、Playwright 37 E2E 通过（2.7m）；仅 UI 改动未重跑 eval。
- 票 20「开源发布、Docker 一键部署与 CI」已完成并验证：`Dockerfile`（Node 24 多阶段、非 root `nextjs`、`/data` 卷）、`compose.yaml`（`web`/`worker` 共享卷、可选 `.env`、默认宿主 `127.0.0.1`、healthcheck、worker `stop_grace_period: 30s`、`backup` 一次性服务）、`docker/entrypoint.sh`、`.dockerignore`、`src/lib/db/migrations.ts`（`withMigrationLock` 文件锁，Web/Worker 并发迁移安全）、`GET /api/health`（200/503、`no-store`）、`scripts/db/backup.mjs` 默认备份到数据库同目录 `backups/`、`.env.example` 上传限制固定约束说明、`.github/workflows/ci.yml`（typecheck/lint/Vitest/build/Playwright/eval，无真实密钥）、`playwright.config.ts` 的 `PLAYWRIGHT_CHANNEL`。2026-12-30 门禁：typecheck/lint 通过、Vitest 97 文件 594 测试、build 通过、`npm run eval` 10/10、Playwright 35 E2E 通过；本地 Docker 实测 build/up/health/backup/缺配置 worker 退出/停 worker 后非 Agent 冒烟/fake 模型 Agent 冒烟均通过，真实模型未运行（无 Key）；已清理容器/卷/镜像。
- 票 19「本地数据导出与清空」已完成并验证：`src/lib/data/{export,clear,projects,request,validation}.ts`、`src/components/data/data-management-panel.tsx`、`GET /api/data/export`、`src/app/actions/data.ts`；`/settings/data` 导出 JSON（MCP `data_sources` 仅 `transport/command/args/envKeys`、错误脱敏；不含令牌/配对码哈希/浏览器 profile/环境密钥）；清空全部数据单事务删除 37 张应用表 + `memory_fts`、保留 schema/迁移、删除 `data/uploads/` 文件与连接器令牌/配对码，二次确认（确认文本「清空全部数据」+ `secondConfirm`）且仅 POST/Server Action，来源校验；删除单项目清理项目级记忆 FTS、版本/素材文件/发布包/排期/回执/复盘/运行与对话检查点，保留全局记忆/偏好；`clearUploadRoot` 清理上传根。2026-12-30 门禁：typecheck/lint 通过、Vitest 95 文件 590 测试、build 通过、`npm run eval` 10/10 通过、Playwright 35 E2E 通过。已知限制：连接器浏览器 profile/本地 state 不纳入导出/清空，需连接器侧单独清除；清空后规则/内置技能下次访问幂等补种，偏好下次读取恢复默认；文件清理失败只记录通用日志并提示，不回滚数据库删除。
- 票 18「评测框架与 Golden Cases」已完成并验证：`src/lib/eval/`（Zod 用例 schema、`evals/cases/*.json` 加载与重复 id 校验、纯函数断言、复用真实 `createAgentRun`/`runWorkerOnce`/审批 API 的隔离运行器、JSON/Markdown 报告、`EVAL_JUDGE=1` 可选 Judge、`--case`/`--tag`/`--out-dir` CLI 与退出码）；`scripts/run-eval.ts`（`npm run eval`，`scripts/package.json` ESM）；`evals/cases/` 10 个虚构 Golden Cases，覆盖审批通过/拒绝、Explore 拦截、Auto 写工具自动执行但显式偏好仍需审批、记忆短语检索注入与显式偏好优先、技能启停注入、周报流量汇总、Agent `save_memory`。2026-12-30 门禁：typecheck/lint 通过、Vitest 94 文件 583 测试、build 通过、`npm run eval` 10/10 通过、Playwright 32 E2E 通过。
- 票 17「可观测性 `/xray` 与成本账本」已完成并验证：迁移 `0016_safe_starfox.sql`（`usage_ledger` 增 `cost_status`/`admission_wait_ms`/`provider_latency_ms`，`cost_micros` 可空）；`src/lib/observability/`（脱敏、结构化 JSON 日志、微美元成本与日/总预算、可选 OTel/Langfuse 白名单导出器/确定性采样/失败隔离、`/xray` 查询与时间线）；`/xray` 与 `/xray/[runId]` 页面、`/agent` 与侧边栏入口；Worker 准入预算复查、准入等待/提供方延迟拆分、日志/span，审批 API 决定 span；`/xray` 列表筛选、PromptPlan 快照、工具参数/结果 300 字截断展开；`e2e/xray.spec.ts` 与 3 个 worker E2E 就绪条件改为 JSON `worker_started`。2026-12-30 门禁：typecheck/lint 通过、Vitest 88 文件 558 测试、build 通过、Playwright 32 E2E 通过。
- 票 24「单篇内容复盘闭环」已完成并验证：迁移 `0015_melted_thena.sql`（`project_review_advice`）；`src/lib/review`（规则 `review-rules-v1` 聚合版本检查/排期/回执/关联流量/评论洞察/灵感，未同步流量不按 0、无数据不生成建议）、`src/lib/workbench-ai/review.ts`（AI 建议成功落库、失败/畸形/无数据/无流量编造数字降级不落库）、项目页「内容复盘」区块与 AI 按钮禁用提示、Agent 只读工具 `get_project_review`（共 28 个）与 PromptPlan 参考规则、`e2e/project-review.spec.ts`。2026-12-30 门禁：typecheck/lint 通过、Vitest 81 文件 516 测试、build 通过、Playwright 30 E2E 通过。
- 更早：票 23「评论只读同步与评论洞察」、票 26「UI 信息架构重构」、票 27「演示区仅开发模式展示、生产构建显示待接入」与票 28「按 Apple Design Skill 统一全站视觉样式（保持现有布局）」已完成。
- 票 21「求职材料」已完成并验证：`docs/career/{README,architecture,claims-evidence,interview-qa,demo-script,resume}.md`；仅文档不改业务代码，门禁复跑通过；对外投递措辞与仓库公开待用户确认。
- 票 32「默认会话（不绑定内容项目）」已完成并验证（**工作区未提交**）：迁移 `drizzle/0017_default_session_runs.sql` 重建 `agent_runs` 使 `project_id` 可空（保留外键 cascade 与 3 个索引）；`createAgentRun` 接受缺省/`null` `projectId`，默认会话使用 `createConversationRuntimeToolRegistry`（仅记忆/风格偏好 5 工具 + 已授权 MCP 工具），Worker 对无项目运行动态重建该注册表并以空字符串作为工具上下文项目哨兵；记忆工具拒绝默认会话的项目级保存/检索，跨项目更新/删除被拒，`search_memories` 默认仅 `scope=global`，`buildMemoryPromptContext` 无项目时仅检索全局；`resolveSkillsForRun` 项目可选；`buildPromptPlan` 输出默认会话摘要与系统规则；`proposeExternalAction.projectId` 可为 `null`；自动抽取跳过无项目运行的项目级候选；`GET /api/chat` + `getDefaultChatState`（`projectId: null`、`runs` 仅 `project_id IS NULL`、`memories: []`），`ProjectChatState`/`RunStatusView`/xray 摘要支持空项目且 `/xray` 不渲染 `/projects/null`；助手侧栏项目/会话面板新增「默认会话（不绑定任何项目）」选项，顶部「新会话」可选项目或默认，默认会话可发送/审批/停止并按日期分组查看历史；`e2e-writing` 假脚本无项目 ID 时返回默认会话文本或按「请记住」调用全局 `save_memory`。2026-12-30 门禁：typecheck/lint 通过、Vitest 100 文件 617 测试、build 通过、Playwright 43 E2E 通过（3.3m）；`npm run eval` 未重跑。
- 下一步：功能票 01–32 与票 21 求职材料（`docs/career/`）均已完成；票 29/30/31/32 改动待用户确认后提交；对外投递前待用户确认简历措辞与仓库是否公开；真实平台页面核对暂停。后续若继续工作，每票仍先按本流程读 spec/对应票据/architecture/ADR 并先更新文档。
- 真实平台页面核对暂停：四平台 `adapterVersion: 1.1.0`、`verifiedAt: null`（评论页配置同为待核对初始配置），恢复后按 `docs/connector.md` 维护流程执行。
