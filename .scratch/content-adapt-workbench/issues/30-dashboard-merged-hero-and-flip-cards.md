# 30: 数据大屏双趋势大组件与平台 3D 翻转卡片

**What to build:** 只调整 `/data` 数据大屏的演示分析区视觉与交互：把「全平台粉丝总量 + 粉丝增长趋势图」合并成一个大组件，把「播放/阅读总量 + 播放/阅读趋势图」合并成第二个大组件；把原来挤在一个卡片里的平台粉丝分布拆成按平台独立的卡片网格，每张卡片使用 CSS `perspective` + `transform` 做 3D 翻转，正面显示该平台粉丝与播放/阅读，点击翻到背面显示该平台粉丝画像（年龄分布、城市分布），再次点击翻回。继续沿用票 29 的数字滚动、`.dashboard-card` 悬浮、平台色与演示数据标识，不改真实流量/排期/队列与业务数据。

**Blocked by:** 无（依赖票 29 已落地的数字滚动与数据大屏卡片动效）

**Status:** 已完成

## 验收标准

- [x] 两个合并大组件：全平台粉丝总量与粉丝增长趋势合并（`demo-kpi-card-fans`、`demo-kpi-fans`），播放/阅读总量与播放/阅读趋势合并（`demo-kpi-card-views`、`demo-kpi-views`）；桌面双列、手机单列；数字保持 2 秒滚动动画；「互动率」「发布内容」仍作为次级 KPI 展示。
- [x] 演示数据补充近 7/30 天播放/阅读日序列 `viewsSeries`，折线图组件泛化后同时支持粉丝与播放/阅读趋势（悬停/方向键提示、数据表、可访问名称按指标切换）。
- [x] 四个平台分别提供确定性 `views` 与 `profile`（年龄分布、城市分布各 4 项、合计 100%）；各平台 `views` 合计等于当期 `viewsTotal`；画像数据只用于演示并保持「演示数据」标识。
- [x] 平台粉丝分布改为按平台独立的 4 张卡片网格（桌面 4 列、手机单列）；正面显示平台名、粉丝总量、播放/阅读、粉丝占比与 30 日净增；背面显示该平台年龄分布与城市 Top 4。
- [x] 点击或键盘 Enter/Space 触发翻转（再次触发翻回），使用 CSS `perspective` + `transform-style: preserve-3d` + `rotateY(180deg)` + `backface-visibility: hidden` 与 CSS transition；`prefers-reduced-motion` 下无过渡位移/翻转动画（允许状态瞬时切换）；真实 `<button>` 语义、`aria-pressed`、面层 `aria-hidden`；保留 `demo-platform-followers-*`/`demo-platform-share-*`/`demo-platform-growth-*` 并新增 `demo-platform-card-*`/`demo-platform-views-*`/`demo-platform-profile-*`。
- [x] 保持既有行为：不受真实流量汇总、平台排期、发布队列、生产待接入占位影响；既有 `demo-overview`、`demo-kpi-*`、`demo-top-content-views`、`traffic-*` 等 testid 与文案口径兼容；390px 手机无横向溢出；不新增依赖、不改数据库/Server Action/API/领域服务。
- [x] 文档同步：spec、本票、`docs/design-system.md`、`README.md`、`docs/status.md`、`docs/architecture.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md`；本票勾选验收、追加完成评论并更新 `Status: 已完成`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **仅 UI 演示区**：不新增/修改 schema、迁移、Server Action、Route Handler、领域服务、真实流量统计、连接器或 Agent 逻辑；不改生产构建待接入占位与演示模式开关。
- **数据**：`src/components/dashboard/demo-data.ts` 新增 `viewsSeries`（基于既有 `DAILY_VIEWS`，`gained` 为较前一日变化）、`DemoPlatformFans.views` 与 `DemoPlatformFans.profile`；平台 `views` 用固定权重分摊当期 `viewsTotal` 并调整尾差保证合计一致；各平台年龄/城市画像为确定性 fixture、各自合计 100%。
- **折线图**：`demo-fan-chart.tsx` 泛化为 `DemoTrendChart`（文件 `demo-trend-chart.tsx`），通过 props 传入 `title`/`metricName`/`valueLabel`/`deltaLabel`，保留指针与键盘提示、数据表、SVG 渐变与坐标轴；不引入图表库。
- **翻转卡片**：新增 `"use client"` 组件 `demo-platform-cards.tsx`；`globals.css` 新增 `.flip-card`/`.flip-card-inner`/`.flip-card-face`/`.flip-card-back` 未分层 CSS，外层按钮承担点击/键盘/焦点语义，`data-flipped` 控制 `rotateY(180deg)`，两面网格叠放保证高度稳定；`prefers-reduced-motion` 沿用全局 1ms transition 规则；不写 JS 动画。
- **布局**：`demo-overview.tsx` 移除旧的平台分布长列表与全平台画像卡，改为两个合并趋势大组件 + 两个次级 KPI + 四张平台翻转卡 + 既有 Top 5/运营提示；更新 `data/page.tsx` 生产占位文案中的分析项名称（保持「待接入」语义）。
- **测试计划**：`demo-data.test.ts` 增加 viewsSeries、平台 views 合计、画像合计断言；新增 `e2e/dashboard-flip-cards.spec.ts` 验证鼠标点击翻转/翻回、键盘 Enter 翻转、正反面 aria-hidden 与 testid 内容、390px 无横向溢出；保留并跑通既有 `dashboard-motion.spec.ts`、`dashboard-report.spec.ts`、`ui-shell.spec.ts` 与全量门禁。

## Comments
- 2026-12-30：用户要求「全平台的粉丝的总量和增长趋势图合并，播放/阅读栏也是，做成两个大屏组件；各平台粉丝分布不要多个平台挤在一起，按平台分开做成卡片排列，做成 3D 翻转卡片，正面显示粉丝、播放/阅读，鼠标点击翻转到背面显示对应的粉丝画像，用 CSS perspective + transform」。先记录范围、数据与交互决策、验收与测试计划，再实现代码与测试。
- 2026-12-30：已完成。`demo-data.ts` 新增 `viewsSeries`、平台 `views`（固定权重分摊 + 尾差，合计等于当期 `viewsTotal`）与可确定性复现的平台 `profile`（年龄/城市各 4 项、合计 100%）；`demo-fan-chart.tsx` 泛化重命名为 `demo-trend-chart.tsx`（`DemoTrendChart`，按指标切换标题/提示/表头/可访问名称）；新增 `"use client"` 组件 `demo-platform-cards.tsx`（4 张独立 `<button>` 翻转卡，正面粉丝/播放阅读/占比/30 日净增，背面年龄/城市画像；`data-flipped`、`aria-pressed`、面层 `aria-hidden`）；`globals.css` 新增 `.flip-card`/`.flip-card-inner`/`.flip-card-face`/`.flip-card-back`（`perspective: 1200px`、`preserve-3d`、`rotateY(180deg)`、`backface-visibility: hidden`、560ms transition）；`demo-overview.tsx` 改为两个合并趋势大组件（粉丝/播放阅读）+ 两个次级 KPI（互动率/发布内容）+ 平台翻转卡片 + 既有 Top 5/运营提示，保留全部既有 testid；`data/page.tsx` 生产待接入占位文案同步分析项名称。测试：`demo-data.test.ts` 新增 viewsSeries 合计、平台 views 合计与画像合计断言（共 4 测试）；新增 `e2e/dashboard-flip-cards.spec.ts` 4 E2E（鼠标点击翻转/翻回与正反面内容、Enter/Space 键盘翻转、390px 单列无横向溢出、reduced-motion 瞬时切换）。2026-12-30 门禁：typecheck、lint 通过；Vitest 98 文件 602 测试通过；build 通过；Playwright 41 E2E 通过（3.0m）；另以 1440px 浅/深色与 390px 截图目检翻转与布局，无控制台错误。仅改 `/data` 演示分析区 UI，不新增依赖、不改 schema/API/数据口径。
