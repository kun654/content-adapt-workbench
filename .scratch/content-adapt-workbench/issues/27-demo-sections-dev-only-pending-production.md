# 27: 演示区仅开发模式展示，生产构建显示待接入

**What to build:** 票 26 新增的模拟展示区（`/data` 顶部的粉丝与内容分析、`/hot` 聚合热榜、`/hot/news` 行业新闻）在开发环境保留当前确定性演示数据与「演示数据」标识；在生产构建/启动（`NODE_ENV=production`，即 `npm run build` 后 `npm run start`）时不再渲染模拟条目与演示数据，改为统一的「待接入」占位说明。只调整展示环境边界，不新增真实数据源、不改数据库 schema/Server Action/API/业务逻辑。

**Blocked by:** 无（依赖票 26 已落地的演示区组件）

**Status:** 已完成

## 验收标准

- [x] 开发模式（`npm run dev`）下保持票 26 现状：`/data` 展示演示概览（`demo-overview`）、`/hot` 展示 16 条演示热榜与平台筛选、`/hot/news` 展示 8 条演示资讯与分类筛选。
- [x] 生产模式（`NODE_ENV=production` / `npm run start`）下：`/data` 不展示演示概览，显示「待接入」面板说明待接入项，页头徽标与说明改为待接入；真实「流量汇总」、平台排期、发布队列及全部 `traffic-*` / `dashboard-*` testid 保持不变。
- [x] 生产模式下 `/hot` 与 `/hot/news` 不渲染模拟热榜/新闻、演示统计与模拟快照时间，改为「待接入」面板，保留页面标题、热点二级导航与既有选题研究入口。
- [x] 既有票 08 的演示流量兜底（`/settings/data` 写入数据库的演示流量与连接器/CSV 逻辑）不受影响。
- [x] 环境判断函数有单元测试；`PendingPanel` 渲染有单元测试；开发模式 Playwright 回归通过；生产构建后实际访问 `/data`、`/hot`、`/hot/news` 验证为待接入且不出现模拟数据。
- [x] 文档同步：spec、`docs/design-system.md`、`docs/architecture.md`、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md`；本票勾选验收、追加完成评论并更新 `Status:`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **环境判定**：使用 Next.js 标准 `process.env.NODE_ENV !== "production"` 判断是否展示演示区；`next dev` 为 development，`next build`/`next start` 为 production，Vitest 为 test（视为开发/测试态，便于复用 fixture）。不新增环境变量、不改 `.env.example`。
- **仅服务端页面调用**：`data/page.tsx`、`hot/page.tsx`、`hot/news/page.tsx` 为服务端组件，在服务端决定渲染演示区块还是待接入区块，不把模拟数据传给客户端组件以外的生产路径。
- **待接入组件**：新增 `src/components/layout/pending-panel.tsx`（`PendingPanel` + `PendingBadge`），延续 Liquid Glass 设计 token 与中性虚线占位样式，包含 `data-testid="pending-panel"`，文案明确「待接入真实数据源」，不冒充真实数据。
- **不改既有真实数据与测试断言**：`DashboardTraffic`、`DashboardPlatforms`、`DashboardQueue`、`getDashboardTraffic` 及旧 testid 不变；`e2e/ui-shell.spec.ts` 继续在 `next dev` 下验证开发模式演示区；生产模式通过 `npm run build` 后的静态页面输出与 `npm run start` 冒烟验证。
- **不涉及**：不接真实热榜/新闻/粉丝数据源，不改 schema/迁移、Server Actions、API、Agent、连接器、权限与安全边界；不改变现有 `/settings/data` 的演示流量兜底功能。

## 实现决策（2026-12-30 开发前确定）

- **判断函数**：`src/lib/shared/demo-mode.ts` 导出 `isDemoSectionsEnabled(nodeEnv = process.env.NODE_ENV): boolean`，返回 `nodeEnv !== "production"`；配套 `demo-mode.test.ts` 覆盖 `production` 返回 false、`development`/`test`/`undefined` 返回 true。
- **待接入组件**：`PendingPanel` 接收 `title`、`description`、`items?: string[]`、`action?: ReactNode`；`PendingBadge` 接收 `label`（默认「待接入」）；样式使用虚线边框卡片 + 中性图标/徽标，`data-testid="pending-panel"`，不新增依赖。
- **`/data` 改造**：`showDemo = isDemoSectionsEnabled()`；仅 `showDemo` 时调用 `getDemoDashboardData(days)` 并渲染 `<DemoOverview />`，否则渲染 `<PendingPanel title="粉丝与内容分析待接入" ... items=... />`；页头 `badge` 与 `description` 按 `showDemo` 切换；`DemoOverview` 下方真实流量区块保持原样。
- **`/hot` 与 `/hot/news` 改造**：`showDemo` 为 true 时保留现有演示横幅、统计卡、`HotBoard`/`NewsBoard` 与侧栏；否则只渲染页头、`SectionTabs` 与一个 `<PendingPanel />`（附「去选题研究」按钮指向 `/research`），不计算/渲染演示条目。
- **构建行为**：`/hot` 与 `/hot/news` 在 `next build` 时静态预渲染为生产待接入版本；`/data` 动态渲染但运行时同样走待接入分支。

## Comments
- 2026-12-30：用户要求「模拟区在项目开发时保留，开发后打包时变成待接入的那种」。先明确范围：票 26 新增的 `/data` 演示概览、`/hot`、`/hot/news` 按运行环境切换展示，开发模式保留演示数据，生产构建/启动显示待接入占位；不改真实流量汇总、不改既有 `/settings/data` 演示流量兜底、不新增数据源与业务逻辑。记录实现决策与测试计划后开始实现。
- 2026-12-30：完成演示区环境边界。新增 `src/lib/shared/demo-mode.ts`（`isDemoSectionsEnabled(nodeEnv = process.env.NODE_ENV)`，仅 `production` 返回 false）与单元测试；新增 `src/components/layout/pending-panel.tsx`（`PendingPanel`、`PendingBadge`，`data-testid="pending-panel"`，虚线占位卡 + 待接入项列表）与渲染测试。`/data`、`/hot`、`/hot/news` 服务端页面按环境切换：开发模式保留票 26 演示数据与标识；生产构建/启动时不调用/不渲染演示条目，改为「待接入」面板，页头徽标与说明同步切换；真实流量汇总、平台排期、发布队列及旧 testid 不变，票 08 `/settings/data` 演示流量兜底未改动。验证：`npm run typecheck`、`npm run lint`、`npm run build` 通过（既有 skills 动态文件系统警告）；`npx vitest run` 75 文件 468 测试通过；`npx playwright test` 27 项通过（dev 模式演示区回归）；另用 `npm run start` 冒烟访问生产 `/data`、`/hot`、`/hot/news`，均渲染 `pending-panel` 且无 `demo-overview`/`hot-item`/`news-item`/模拟数值。
