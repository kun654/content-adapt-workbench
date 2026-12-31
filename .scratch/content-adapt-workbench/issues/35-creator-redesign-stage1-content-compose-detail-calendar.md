# 35: 原型落地阶段 1（内容列表 / 三步新建 / 项目详情 / 日历自动化）

**What to build:** 按原型 A 的阶段 1 范围重做内容列表、`/projects/new` 三步新建发布、项目详情四步与 `/calendar`：筛选/搜索/摘要/素材角标/已发布行内平台数据与趋势线、视频+图片最多 9 个素材的三步向导、项目详情文案与折叠信息层级、日历自动化面板（持久化 + 执行钩子）与右侧新建排期抽屉。

**Blocked by:** 无（基于票 33/34 已完成界面）

**Status:** 已完成

## 验收标准

- [x] `/workspace`：全部/草稿/待发布/已发布筛选、搜索、视频/图文标记、摘要、缩略图时长/张数角标；已发布项目行内展开各平台数据（播放/点赞/收藏/评论 + 迷你趋势线），无数据显示「数据回填中」；未排期项目不显示待发布；去掉重复统计。
- [x] `/projects/new`：三步（作品素材与信息 / 各平台内容 / 时间与发布）；素材支持视频+图片、预览、删除、最多 9 个、拖拽、时长/大小/张数；平台多选/全选、批量生成所选内容、按平台标签逐个编辑标题/正文/标签/封面；定时发布与立即发布切换，立即发布要求所选平台均已生成内容，保存后直接标为已发布并跳转内容列表显示「已发布 · 刚刚」；删除「主稿/主稿标题」旧文案。
- [x] 项目详情：用户可见术语统一为「作品正文 / 各平台内容 / 发布结果」；第 1 步含标题与素材管理入口；第 2 步多选平台+批量生成+平台状态+逐平台编辑，AI/合规建议折叠；第 3 步单套排期表单+自动开关；第 4 步只保留发布结果表单，连接器预填/复制/核对清单/发布后检测收进折叠区。
- [x] `/calendar`：右侧自动化面板（总开关 + 到点自动发布/发布前检查/发布后回填数据 + 已启用数量），配置持久化到数据库并由 `runDueAutomation` 执行钩子消费；点击日期选中并显示当天议程；新建排期右侧抽屉含作品、多选平台、日期时间、自动发布；事件显示标题/平台图标/时间/自动标记；删除旧说明文案。
- [x] 迁移安全：新增字段/表使用增量迁移，旧数据保留；视频上传字节签名校验；连接器仍只预填不点击发布，自动化钩子只写本地发布结果，不驱动浏览器点击平台发布。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build` 通过；受影响 E2E 同步更新。

## 技术说明与边界

- 迁移：`assets.duration_seconds`（可空整数）、`calendar_entries.auto_publish`（默认 0）、`automation_settings`（单行 id=`default`，总开关/三条规则/更新时间）。`refresh` 由 drizzle-kit 生成。
- 上传：新增 `POST /api/projects/[projectId]/assets`（FormData：file/durationSeconds）供向导与素材管理使用，复用 `uploadAsset`（最多 9 个、图片 ≤10MB、视频 ≤200MB、字节签名校验）；保留既有 `uploadAssetAction` 兼容。
- 自动化：`src/lib/publish/automation.ts` 读写配置；`runDueAutomation(now)` 在内容页/日历页加载时执行，对到点且 `autoPublish=true` 的排期：开启发布前检查时先调 `checkVariant`，存在硬上限超限或缺失对应平台内容则跳过；通过后写入发布结果（source=automation）并把项目状态置为已发布。绝不调用连接器或浏览器点击平台发布。
- 新建向导：客户端三步状态；第 1 步点下一步时创建草稿并上传素材；第 2 步批量生成使用本地基础草稿生成（按所选平台复用既有 variant 表，不依赖模型/Worker），AI 生成仍在详情页折叠区；第 3 步定时为每个所选平台创建排期，立即发布为每个平台写入已发布发布结果并置项目已发布。
- 术语：用户可见「主稿→作品正文」「平台版本→各平台内容」「回执→发布结果」。
- 测试计划：新增 `automation.test.ts`（默认值、持久化、到点发布/总开关/自动开关/缺内容/硬上限跳过）、视频校验与 9 个上限单测、workspace 数据聚合测试；更新受影响 E2E（projects/content/calendar/checks/publish-assist/visual-upgrade/e2e-workbench/project-review）。不自动提交。

## Comments
- 2026-12-31：记录阶段 1 范围、迁移与安全边界（自动化只写本地发布结果、不驱动连接器点击发布），随后先写迁移/测试再实现 UI，完成后跑门禁并停下汇报。
- 2026-12-31：阶段 1 完成并验证。迁移 `drizzle/0018_stage1_automation_media.sql`（`assets.duration_seconds`、`calendar_entries.auto_publish`、`automation_settings`）；新增 `POST /api/projects/[projectId]/assets`（FormData 上传，复用 `uploadAsset`，最多 9 个、视频字节签名/时长、图片 ≤10MB、视频 ≤200MB）；`/workspace` 筛选/搜索/摘要/素材角标/已发布行内平台数据与趋势线，未排期不显示待发布；`/projects/new` 三步向导（视频+图片素材、平台多选批量生成、定时/立即发布）；项目详情术语统一为作品正文/各平台内容/发布结果，第 1 步含标题与素材管理，第 2 步平台多选/状态/逐平台编辑 + AI/合规折叠，第 3 步单套排期 + 自动化开关，第 4 步发布结果表单 + 折叠发布辅助；`/calendar` 右侧持久化自动化面板（`runDueAutomation` 在内容页/日历页加载时执行，仅写本地发布结果 source=automation，不驱动连接器点击发布）、点击日期显示当天议程、右侧新建排期抽屉（作品/多选平台/日期时间/自动发布）。修复日历窄屏横向滚动根因：排期项内 `sr-only` 绝对定位元素以初始包含块为包含块，给排期项加 `relative` 后由日历滚动容器裁剪。E2E 适配：数据页旧断言已同步为当前 `DemoOverview`/`RealDataOverview` 结构与文案（票 34 后简化版），新增日历自动化持久化/执行、向导立即发布、素材 9 个上限等覆盖。验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`（103 文件 636 测试）、`npm run build`、`npx playwright test`（48 项）全部通过。阶段 2–4 待用户确认后另行开始。
