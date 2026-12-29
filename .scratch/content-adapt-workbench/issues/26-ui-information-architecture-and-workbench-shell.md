# 26: UI 信息架构重构（四主菜单 + 设置中心 + 演示数据大屏）

**What to build:** 只改界面与信息架构，不改数据库 schema、Server Actions、API 与核心业务逻辑。把主导航收敛为四项：发布（含发布日历）、数据（数据大屏、流量、粉丝与周报）、Agent 对话、热点（聚合热榜、行业新闻、选题研究）；MCP、平台连接、模型、数据导入、技能与记忆等配置统一收进「设置中心」。参考 Easel、麦田、Postiz 等同赛道产品的信息组织与视觉层级（只借鉴设计，不复制代码/素材）。粉丝、热榜与行业新闻等需要联网或真实账号数据的展示先用确定性模拟数据，并在界面上明确标注「演示数据」。

**Blocked by:** 无（界面层工作，不依赖未完成的 17/23/24）

**Status:** 已完成

## 验收标准

- [x] 全局壳替换原顶栏：桌面左侧玻璃侧边栏、手机顶部栏 + 底部胶囊主导航；主菜单仅「发布 / 数据 / Agent 对话 / 热点」四项，侧栏底部固定「设置中心」入口；`aria-current="page"` 与当前路径一致，手机宽度无横向溢出。
- [x] 发布区：`/workspace` 与 `/calendar` 共用「内容项目 / 发布日历」子导航，工作台增加真实统计与更清晰的提醒/项目卡片；`/projects/*` 也使用同一全局壳并保留既有返回链接与全部业务操作；`/calendar` 保持既有月/周视图、排期/回执功能与 testid。
- [x] 数据区：新增 `/data` 数据大屏并作为 `/` 的默认落地页（重定向保留 `range` 参数）；包含演示用的粉丝增长、粉丝分布、画像、Top 内容与真实流量汇总（复用既有 `DashboardTraffic` 与全部 `traffic-*` / `dashboard-*` testid）、平台排期与发布队列；`/reports` 归入数据区子导航并保持既有周报生成/AI 增强/导出功能与 testid。演示区块逐块标注「演示数据」，不冒充真实平台数据。
- [x] Agent 区：新增 `/agent` 页面，提供内容项目选择与对话入口，复用既有 `AgentSidebar` 与聊天/审批/SSE 接口（不新增或修改 API）；无 Worker/模型时保留既有降级提示；无项目时给出明确空状态与新建入口。
- [x] 热点区：新增 `/hot` 热榜聚合页与 `/hot/news` 行业新闻页，均为确定性模拟数据并明确标注「演示数据 / 非实时」；支持平台/分类筛选与响应式布局；`/research` 归入热点区子导航并保持既有全部表单、testid 与业务流程。
- [x] 设置中心：新增 `/settings` 总览页与统一设置子导航，覆盖连接设置、模型设置、数据与导入、MCP 数据源、运营技能、记忆；既有 `/settings/{connections,model,data,data-sources,skills,memory}` 页面与 E2E 断言的链接名称及 `aria-current="page"` 保持通过。
- [x] 文档更新：spec、`docs/design-system.md`、`docs/architecture.md`、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md` 同步新导航、新路由、演示数据边界与验证结果；本票勾选验收、追加完成评论并更新 `Status:`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **UI only**：不新增/修改数据库表、迁移、Server Action、Route Handler、领域服务、权限矩阵、连接器预填或公开链接解析逻辑；不改 `.env`。页面仍需读取既有真实数据（项目、排期、提醒、流量、周报、研究赛道/灵感池、连接器/模型/技能/MCP 状态）。
- **演示数据**：新增的粉丝大屏、热榜与行业新闻为纯前端确定性 fixture（不写数据库、不联网、不调用模型），每个演示区块带「演示数据」标识，页头说明模拟口径；既有真实流量汇总继续使用 `getDashboardTraffic` 并标注真实来源，保持所有旧 `traffic-*`、`dashboard-*` testid。
- **兼容性**：保留既有 URL（`/workspace`、`/calendar`、`/reports`、`/research`、`/settings/*`、`/projects/*`）和表单交互；更新明确受导航调整影响的 E2E（根路径重定向、导航路径），其余 E2E 不改断言。
- **视觉规范**：沿用 `docs/design-system.md` 的 Liquid Glass token 与无障碍约束；图表使用系统蓝单色系与文字/数值直标，不新增图表/UI 依赖。
- **不复制竞品代码或素材**：只参考 Postiz/Easel/麦田的信息架构（侧边栏、日历/队列/分析分区、设置中心）。

## 实现决策（2026-12-29 开发前确定）

- **主菜单与路由**：`发布` → `/workspace`、`/calendar`、`/projects/*`；`数据` → `/data`、`/reports`、`/`（重定向 `/data`）；`Agent 对话` → `/agent`；`热点` → `/hot`、`/hot/news`、`/research`。`设置中心` 独立于主菜单之外，位于侧栏底部与手机顶栏，路径 `/settings` 及既有子页。
- **路由组与全局壳**：`src/components/layout/app-shell.tsx` 替换 `site-header.tsx`；`(main)/layout.tsx` 与新增 `projects/layout.tsx` 统一使用 `<AppShell>`，URL 不变。`nav.ts` 保留纯函数 `resolveActiveNav` 与子导航配置；新增 `section-tabs.tsx` 客户端子导航组件。
- **项目页响应式**：`AgentSidebar` 增加 `variant` 参数（默认 `sidebar` 保持项目详情既有行为，`page` 用于 `/agent` 全宽布局）；项目详情左右分栏断点由 `lg` 调整为 `xl`，避免桌面左侧栏加入后中等宽度过窄。
- **数据大屏**：新增 `components/dashboard/demo-data.ts`（确定性 fixture 与汇总函数）、`demo-fan-chart.tsx`（单序列折线，支持指针/键盘悬停提示与数据表）与 `sparkline.tsx`；`/data` 复用 `DashboardTraffic`（区间链接改为 `/data?range=`，保留 testid）、`DashboardPlatforms`、`DashboardQueue`；`/data` 现有流量汇总仍是唯一真实数据区块。
- **热点**：新增 `components/hot/demo-hot-data.ts`、`hot-board.tsx`（平台筛选）、`news-board.tsx`（分类筛选）；`/hot` 与 `/hot/news` 明确展示演示数据横幅与模拟时间。
- **设置中心**：新增 `/settings` 总览页（真实读取连接器/模型/技能/MCP 等已有状态摘要与入口，不改业务）；不新增嵌套 layout，在每个设置页头部下方渲染同一 `SectionTabs`（`SETTINGS_TABS`），保持既有 `<main>` 结构与断言；标签自动换行保证 390px 不溢出。
- **测试计划**：更新 `nav.test.ts`（四主菜单 + 设置激活映射）；新增 fixture/图表纯函数测试（如导出汇总函数）；新增 `e2e/ui-shell.spec.ts` 覆盖四主菜单、设置中心、发布/数据/热点子导航、`/agent`、模拟数据标识与手机无横向溢出；按新路径调整 `projects.spec.ts`、`dashboard-report.spec.ts`、`research-inspiration.spec.ts` 的导航/标题断言。

## Comments
- 2026-12-29：用户要求菜单只分「发布（含日历）/ 数据（周报、流量、粉丝等大屏与分析）/ Agent 对话 / 热点（聚合热榜、行业新闻等）」，MCP/平台/模型统一进设置中心，参考 Easel/麦田/Postiz UI，目前只改 UI 不改内部业务，数据大屏/联网搜索类先用模拟真实数据，迭代到满意后再改业务。先确定范围、路由与模拟数据边界并记录实现决策，开始界面改造。
- 2026-12-29：完成第一阶段 UI 信息架构改造（仅 UI，不改 schema/迁移/Server Actions/API/核心业务）。新增 `AppShell`（桌面左侧玻璃侧栏、手机顶栏+底部胶囊导航）、`SectionTabs`、`PageHeader`、`DemoBadge`，四主菜单为发布 `/workspace`（含 `/calendar`、`/projects/*`）、数据 `/data`（含 `/reports`、`/` 重定向并保留 `range`）、Agent 对话 `/agent`、热点 `/hot`（含 `/hot/news`、`/research`），设置中心 `/settings` 总览与统一子导航覆盖 6 个既有设置页；新增数据大屏（确定性演示粉丝/画像/Top 内容 + 真实 `DashboardTraffic`/`DashboardPlatforms`/`DashboardQueue`，旧 testid 保留）、热榜/行业新闻（确定性演示数据、平台/分类筛选、逐块演示标识）、`/agent` 复用 `AgentSidebar`（新增 `variant` 参数，项目详情分栏断点调整为 `xl`）。更新 `nav.test.ts`、新增 `demo-data.test.ts` 与 `e2e/ui-shell.spec.ts`，调整受根路径/导航影响的既有 E2E 断言。门禁（2026-12-29）：`npm run typecheck` 通过、`npm run lint` 通过、`npx vitest run` 73 文件 464 测试通过、`npm run build` 通过、`npx playwright test` 27 项通过。后续：等待用户查看界面并反馈迭代（在用户满意前不改内部业务），不自动开始票 17/23/24。
