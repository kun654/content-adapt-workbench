# 34: 创作工作台视觉升级（平台标识 / 内容主卡 / 数据可视化 / 日历）

**What to build:** 参考麦田工作台的数据可视化方式，把统一的平台视觉标识、内容页当前项目主卡、数据页真实数据可视化（KPI 三段变化、平台占比堆叠条、按平台堆叠趋势、规则结论、带 sparkline 的平台对比表、每期 × 平台矩阵）与日历排期项统一到创作工作台；不改变既定信息架构（内容 / 日历 / 数据 / 热点 + 设置），不新增独立大屏页面，不改数据库 schema、后端 API 契约和发布安全边界，不引入新图表库或重依赖。

**Blocked by:** 无（前置：票 33 重构稳定化：lint 与既有测试同步）

**Status:** 已完成

## 验收标准

- [x] 全站平台颜色 / 图标 / 状态点统一，全部来自同一个 token 文件（`src/lib/shared/platform-theme.ts`）；平台覆盖小红书、抖音、B站、视频号、公众号、YouTube、X、课程站；状态统一为「圆点 + 文案」（已发布 / 待发布 / 计划中 / 异常），颜色语义全站一致。
- [x] 内容页顶部有「当前项目」主卡（缩略图/标题首字占位 + 标题 + 状态胶囊 + 平台色点 + 下次排期时间），右侧 3 个关键数字（本周发布、待发布、待处理提醒，数字为主、标签为辅）；下方项目列表每项含缩略图 + 平台色点 + 下次排期，保持紧凑。
- [x] 同一缩略图组件复用到日历排期项；月视图格子保持紧凑，排期项显示平台色点 + 缩略图 + 时间 + 状态点。
- [x] 数据页按序包含：KPI 行（粉丝总量、播放/阅读总量、互动率、发布数，每个带今日/近 7 天/近 30 天变化，带正负号与颜色语义）；平台占比堆叠条；按平台堆叠趋势图（支持 7/30 天与图例占比）；数据结论区块（3–4 条规则生成的结论，关键词加粗；数据不足时温和空状态）；平台对比表（行内 sparkline + 占比条，可展开查看粉丝画像，不使用翻转卡片）；内容表现区（每期 × 平台矩阵，格子数字 + 相对占比细条，含合计与互动率，可切换列表视图）。
- [x] 删除任何基于演示数据的「运营提示 / 演示建议」区块；演示模式与真实模式布局结构一致、只切换数据源，不混用数据，演示模式只保留顶部一条演示声明。
- [x] 正文不小于 14px、辅助文字不小于 12–13px，对比度 ≥ 4.5:1；1440 / 1280 / 390 宽度下逐页截图无布局破损、无文字竖排、无横向滚动。
- [x] `npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过；同步更新 `docs/design-system.md`、spec、架构/状态文档。

## 技术说明与边界

- **Token**：`platform-theme.ts` 定义 8 个平台的 `key / name / shortName / color / icon` 与统一状态映射；颜色以 `--platform-*` CSS 变量输出（浅/深色各自可读），组件不再各自维护颜色表。
- **缩略图**：`ProjectThumbnail` 优先使用项目第一张图片素材（既有资产文件路由，只读），否则使用标题首字 + 平台主色生成占位块；内容页主卡、项目列表、日历格子与抽屉共用。
- **真实数据口径**：KPI 三段变化由按日聚合的真实流量记录计算（不编造）；真实数据无粉丝总量时使用「粉丝净增」并在标签中如实说明；真实数据无粉丝画像时展开行显示「暂无粉丝画像数据」及来源/数据时间/作品数等已有字段；演示模式由演示数据计算，结构一致。
- **结论规则**：`src/lib/dashboard/analytics.ts` 纯函数从占比、涨粉、互动率等计算 3–4 条结论，关键词以结构化片段加粗渲染；数据不足返回空状态，不生成假结论。
- **趋势图**：轻量手写 SVG 堆叠面积图 + 图例 + 悬停/键盘提示 + 数据表折叠，不新增依赖。
- **安全与不变项**：不改数据库 schema、领域服务、Route Handler、Server Action 入参与既有 API 契约；不自动提交；演示数据仅开发模式；四平台 `verifiedAt` 保持 `null`；发布边界不变。

## Comments
- 2026-12-31：先核对票 33 状态：修复票 33 引入的 lint error（5 个）与过期 nav 单测（6 个），并同步票 33 后过时的 E2E 断言；随后按上述范围实现视觉升级与测试，完成后跑全部门禁并逐条自检。
- 2026-12-31：完成实现与验证。新增 `src/lib/shared/platform-theme.ts`（8 平台颜色/图标/简称 + 统一状态映射）与 `src/components/shared/{platform-badge,project-thumbnail}.tsx`、`src/lib/dashboard/analytics.ts` + `real-model.ts`、`src/components/dashboard/{data-dashboard,kpi-row,platform-share-bar,stacked-trend-chart,data-conclusions,platform-compare-table,content-matrix,demo-model}.tsx`；内容页当前项目主卡 + 3 个关键数字、日历排期项与抽屉统一缩略图/平台色点/状态点；数据页按序展示 KPI 三段变化、占比堆叠条、按平台堆叠趋势 7/30 天、3–4 条规则结论、sparkline 平台对比表（可展开画像）与每期 × 平台矩阵（可切列表）；演示/真实共用同一布局、只切换数据源，删除「运营提示/演示建议」，演示模式只保留顶部一条声明；未改 schema/API/领域服务/发布边界，未引入图表库。测试：`platform-theme.test.ts`、`analytics.test.ts`、`e2e/visual-upgrade.spec.ts`（含 1440/1280/390 逐页截图、无横向滚动与无竖排文字检查），并适配全部既有 E2E。门禁：typecheck、lint、Vitest 102 文件 629 测试、build、Playwright 46 项全部通过；同步更新 `docs/design-system.md`、`docs/architecture.md`、`docs/status.md`、`README.md` 与 spec。
