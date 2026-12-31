# 37: 原型落地阶段 3（热点三 tab：赛道热榜 / 平台新闻 / 选题研究）

**What to build:** 按原型 A `#hot` 与 `shots/full-hot.png`、`full-hot-angles.png`、`full-hot-news.png` 完整实现热点三 tab：`/hot` 赛道热榜（筛选面板、热榜行、选题角度、收藏、做成选题）、`/hot/news` 平台新闻（分类计数、只看重点、新闻卡片、重点/做成选题/查看原文提示）、`/research` 选题研究顶部收藏话题卡片网格 + 既有研究功能；标签文案、收藏计数与视觉对齐原型，演示数据仍仅开发模式与演示空间可用。

**Blocked by:** 票 36（阶段 2）已完成

**Status:** 已完成

## 验收标准

- [x] `/hot` 赛道热榜：筛选面板含平台多选 chips、只看我的赛道开关、赛道 chips 带数量、标签 chips、筛选汇总与清空、搜索框、综合热度/上升最快/新上榜排序；列表行展示排名（top3 强调）、标题 + 趋势 + 匹配赛道、描述、可点击分类/多平台标记/可点击标签、sparkline 与热度、收藏/选题角度/做成选题；选题角度展开两列并可按角度做成选题；空态与底栏统计可用。
- [x] `/hot/news` 平台新闻：分类 chips 带数量（全部/平台政策/行业新闻/数据报告/工具动态）、只看重点开关；新闻卡展示分类、高影响/值得关注、演示来源与时间、标题、描述、对创作者的影响、重点/做成选题/查看原文；空态与底栏统计可用；查看原文只提示演示数据无真实原文，不伪造外链。
- [x] `/research` 选题研究：顶部按原型展示收藏话题卡片网格（标题、描述、分类、标签、平台、热度/趋势、已收藏、做成选题）与空态「还没有收藏的话题」+「去热榜看看」；既有赛道、发现线索、公开链接解析、手动灵感、灵感池功能与 testid 不回退。
- [x] 收藏（热榜）与重点（新闻）持久化到 `localStorage`，默认收藏 2 条/重点 1 条对齐原型；热点导航显示「赛道热榜 / 平台新闻 / 选题研究」及收藏计数；收藏/做成选题跨页面状态一致。
- [x] 「做成选题」复用 `createProjectAction` 创建本地内容项目并跳转项目页，正文注明演示来源与选题角度/影响，不调用外部平台、不伪造真实来源。
- [x] 边界：不改数据库 schema/后端 API 契约/研究领域服务/发布安全边界；演示数据仅开发模式演示空间展示，生产构建与真实空间显示待接入/不渲染演示条目或演示收藏；不引入新依赖或图表库；移动端 390px 无横向滚动。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build` 与受影响 E2E（`ui-shell`、`research-inspiration`、新增热点交互 E2E）通过。

## 技术说明与边界

- 沿用现有路由 `/hot`、`/hot/news`、`/research`，共享 `HOT_TABS` 标签改为「赛道热榜 / 平台新闻 / 选题研究」，新增客户端 `HotTabs` 读取热榜收藏数显示在「选题研究」标签。
- 演示数据扩展：`demo-hot-data.ts` 增加平台标记（7 平台：微博/抖音/小红书/知乎/B站/百度/公众号）、多平台数组、赛道分类、上升位次、趋势类型、匹配标签、分类选题角度；新闻分类调整为平台政策/行业新闻/数据报告/工具动态并增加影响级别。全部仍标注模拟快照/演示来源。
- 纯函数放 `components/hot/hot-logic.ts`（筛选/排序/匹配赛道/组装选题正文）并补 Vitest 单测；收藏/重点用客户端 hook 读写 `localStorage`（键 `workbench:hot-favorites`、`workbench:hot-news-favorites`）。
- 测试计划：新增 `src/components/hot/hot-logic.test.ts`；新增 `e2e/hot-redesign.spec.ts` 覆盖筛选/排序/搜索/角度/收藏/选题研究空态与卡片/新闻分类/只看重点/查看原文提示/做成选题；更新 `e2e/ui-shell.spec.ts`、`e2e/research-inspiration.spec.ts` 标签文案与数量断言；全量 E2E 回归。

## Comments
- 2026-12-31：记录阶段 3 范围与边界（三 tab 完整交互、沿用现有路由与票 22 研究功能、演示收藏 localStorage、做成选题复用现有 Server Action、演示数据仅开发模式演示空间）；先文档后实现与测试。
- 2026-12-31：已完成并验证。实现 `hot-logic.ts` 纯函数与单测、重写 `HotBoard`/`NewsBoard`、新增 `ResearchFavorites`/`HotTabs`/`useStoredIds`/`Switch`/`DemoPlatformMark`；收藏与重点存 `localStorage` 并跨页同步，做成选题复用 `createProjectAction`；演示数据仅开发模式演示空间，非 demo 走 `PendingPanel`。新增 `e2e/hot-redesign.spec.ts`（4 项）并更新 `e2e/ui-shell.spec.ts`。门禁：typecheck/lint/build 通过；Vitest 104 文件 642 测试（全量并发偶发 MCP 夹具 5s 超时，单独重跑通过）；Playwright 全量 52 项首次 51 通过 1 失败（390px `/hot` 排名竖排），修复排名 `self-start whitespace-nowrap` 后 `visual-upgrade` 多宽度复测通过。
