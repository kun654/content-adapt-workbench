# 29: 数据大屏数字滚动与卡片动效优化

**What to build:** 只优化 `/data` 数据大屏的视觉与交互，不改业务数据、schema、API 或路由。把 KPI/统计数字做成可复用数字滚动组件：首次进入视口时从 0 增长到目标值，持续 2 秒，只触发一次；给数据大屏卡片增加指针设备 hover 向上抬起 8px 并加深阴影的 CSS transition 效果；借鉴本机已安装的麦田（`C:/Users/fzk/maitian/mdldm-maitian`）的 UI 思路——大号统计数字、平台品牌色、堆叠占比条、卡片轻光晕与更明显的悬浮层次——提升数据大屏的可视化程度与使用欲望。只借鉴设计思路，不复制其代码、素材或文案。

**Blocked by:** 无（依赖票 26/27/28 已落地的数据大屏与样式 Token）

**Status:** 已完成

## 验收标准

- [x] 新增数字滚动组件：SSR/首屏渲染目标值；客户端在元素进入视口时从 0 增长到目标值，时长 2000ms，只触发一次；首次打开页面时首屏数字立即动画，下方数字滚动到视口时触发；`prefers-reduced-motion: reduce`、无 JS 或 `IntersectionObserver` 不可用时直接显示目标值。
- [x] 数字格式化支持整数分组、紧凑「万」、小数/百分比、正负号、前后缀；逐帧变化时预留最终宽度，不引起相邻内容抖动；屏幕阅读器读取最终值而不是中间值。
- [x] 数据大屏卡片（演示 KPI/图表/画像/Top 内容/运营提示、真实流量 KPI 与平台卡、平台排期卡、发布队列/提醒卡）统一增加 `.dashboard-card` 悬浮效果：hover 时 `translateY(-8px)` 并加深阴影，使用 CSS transition；`prefers-reduced-motion` 下取消位移；触控设备不触发 hover 位移。
- [x] 视觉增强：演示 KPI 数字更大、层级更清晰；平台粉丝分布增加按平台色区分的堆叠占比条与图例点；真实流量/平台排期卡使用平台色圆点/顶部细色条与轻量光晕；进度条使用对应平台色；保持现有圆角、语义文字色、对比度、演示数据标识、真实/演示分区和生产构建「待接入」占位。
- [x] 保持既有行为：`traffic-*`、`dashboard-*`、`platform-*`、`demo-overview` 等 testid 与文案口径不变；真实流量数字格式与现有 E2E 断言一致；390px 手机无横向溢出；不新增依赖、不改数据库/Server Action/Route Handler/领域服务。
- [x] 文档同步：spec、本票、`docs/design-system.md`、`README.md`、`docs/status.md`、`docs/architecture.md`（如涉及）、`docs/development-workflow.md`、`docs/handoff-prompt.md`；本票勾选验收、追加完成评论并更新 `Status: 已完成`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **UI only**：不新增/修改数据库表、迁移、Server Action、Route Handler、领域服务、连接器或 Agent 逻辑；不改演示数据内容、真实流量统计口径与生产环境演示区开关。
- **组件落位**：`src/components/dashboard/count-up-format.ts`（纯格式化与缓动函数，可单测）、`src/components/dashboard/count-up-number.tsx`（`"use client"`，IntersectionObserver + requestAnimationFrame，`rootMargin` 提前 120px 触发，SSR 默认目标值）、`src/components/dashboard/platform-accent.ts`（平台 id → CSS 变量颜色，供演示/真实卡片共用）。
- **动效 Token**：在 `src/app/globals.css` 新增数据大屏专用 `--motion-dashboard-lift: -8px`、`--motion-dashboard-duration: 260ms`、`--shadow-dashboard-card`、`--shadow-dashboard-card-hover` 与平台色 Token；不改变全站 `--motion-hover-lift: -2px`。`.dashboard-card` 用未分层 CSS 保证覆盖 Tailwind `Card` 默认 transition/shadow；`@media (hover: hover)` 才启用位移；`prefers-reduced-motion` 下位移归零。
- **数字触发与测试兼容**：组件初始/SSR 文本为目标值；客户端观察元素进入视口（底部提前 120px）后才从 0 开始动画。这样首屏元素加载即动画，首屏以下元素滚动到视口才动画；首屏以下的真实流量/平台统计在未滚动时仍保持目标文本，兼容现有 E2E 对 `traffic-views-*` 等精确文本的断言，也避免无 JS 时只显示 0。动画逐帧直接更新可见文本节点（不触发逐帧 React 重渲染），可见动画文本 `aria-hidden`，同容器内 `.sr-only` 文本提供最终值；最终宽度用 `::after { content: attr(data-target) }` 网格叠放预留；`data-count-up-state` 标记 `idle/running/done`。
- **视觉方向**：参考麦田 `src/web/mt.css` / `board.html` 的白卡、大号数字、品牌色平台条、顶部细色条与 hover 加深阴影思路；平台色：小红书 `#ff2442`、公众号 `#07c160`、抖音 `#1d1d1f`（深色 `#f5f5f7`）、视频号 `#fa9d3b`；文字不随平台色变化，保持现有语义文字色与对比度。不引入 3D 倾斜、轮播或外部资源。
- **测试计划**：`src/components/dashboard/count-up-format.test.ts` 覆盖各格式与边界；新增 `e2e/dashboard-motion.spec.ts` 验证首屏数字最终到达目标值、hover 抬起 8px 与阴影变化、reduced-motion 直接显示目标值、生产构建占位/既有 testid 不回归（如环境允许）；运行全部规定门禁并记录结果。

## Comments
- 2026-12-30：用户要求「数据大屏可视化程度不高，数字类的做成数字滚动动画组件，初次打开页面时数字从 0 增长到目标值，滚动到视口时触发，持续 2 秒，给卡片加悬浮抬起效果，hover 时向上移动 8px 并加深阴影，用 CSS transition，参考麦田 UI 思路优化界面」。已阅读本机麦田项目（`C:/Users/fzk/maitian/mdldm-maitian/src/web/{board.html,mt.css}`，仅借鉴设计思路，不复制代码/素材）与现有数据大屏组件、E2E 断言。先记录范围、实现决策与测试计划，再实现代码与测试。
- 2026-12-30：已完成。新增 `src/components/dashboard/count-up-format.ts`（格式化与 ease-out quart）、`count-up-number.tsx`（IntersectionObserver + requestAnimationFrame，2000ms，逐帧直接更新 DOM 文本、首屏外滚动触发、SSR/减少动态效果/无 IO/零值直接显示目标值、`::after` 预留宽度、`sr-only` 最终值）、`platform-accent.ts`；`globals.css` 新增数据大屏阴影/平台色/位移 Token、`.dashboard-card`（hover -8px + 加深阴影，CSS transition，触控不位移，reduced-motion 归零）与 `.count-up-number`；改造 `demo-overview.tsx`、`dashboard-traffic.tsx`、`dashboard-platforms.tsx`、`dashboard-queue.tsx`（大号 KPI、堆叠平台占比条、平台色圆点/顶部细条/轻量光晕、真实流量数字 `grouping={false}` 保持既有精确文本）；新增 `count-up-format.test.ts`（6 测试）与 `e2e/dashboard-motion.spec.ts`（2 E2E：滚动触发/2s/hover -8px 与阴影加深、reduced-motion 直接目标值且不位移）。2026-12-30 门禁：typecheck、lint 通过；Vitest 98 文件 600 测试通过；build 通过；Playwright 37 E2E 通过（2.7m），既有 `traffic-*` 精确断言与 390px 无横向溢出回归通过。仅改 `/data` UI，未新增依赖，未改 schema/API/数据口径。
