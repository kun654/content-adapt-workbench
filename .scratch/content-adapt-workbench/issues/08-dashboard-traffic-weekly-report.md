# 08: 首页仪表盘、连接器流量同步与确定性周报（CSV 兜底）

**What to build:** 麦田风格首页仪表盘：最新内容、平台卡片、发布队列/日历、流量数据卡片；**主数据来源是票 07 的连接器只读同步**（显示数据来源与上次同步时间，失败保留旧数据并提示），CSV 导入与演示数据降级为兜底入口；基于发布与流量数据生成确定性基础周报（不调用模型），页面可查看并导出 Markdown。AI 周报叙述与建议在票 15 追加。

**Blocked by:** 07 本地创作浏览器连接器（非 Agent，只读同步）

**Status:** 已完成

## 验收标准

- [x] 新增 `weekly_reports` 表（week_start、week_end、内容 Markdown、数据摘要 JSON、生成方式 manual/agent、created_at）；`traffic_records` 复用票 07（不重复建表、不改其字段约定），平台枚举限定 4 平台
- [x] 数据源状态区（仪表盘或 `/settings/data`）：按平台展示连接状态、上次成功同步时间、最近批次结果（成功记录数 / 失败原因 / 需重新登录）与数据来源（连接器 / CSV / 演示）；提供「立即同步」调用票 07 连接器接口并在完成后刷新；连接器不可用或同步失败时保留已有数据、显示明确中文提示，不编造数字
- [x] CSV 兜底导入（位于「高级 / 兜底导入」，不作为主入口）：上传 `.csv`，展示预览与列映射（日期、平台、播放/阅读、点赞、评论、分享、粉丝变化；可选标题/项目匹配），校验日期/平台/数值并报告错误行（不因个别错误静默吞数据）；限制文件大小与行数并提示；导入成功后可查看/清除批次；写入 `traffic_records` 时 `source=csv`、带 `batch_id`，与连接器数据同一去重键规则
- [x] 演示数据：提供「加载演示数据」按钮生成一组确定性记录（`source=demo`），用于首次体验与 E2E
- [x] 首页仪表盘 `/`：欢迎/快捷操作、最近内容、按平台的内容/排期卡片、近 7/30 天发布队列与即将到期提醒、流量汇总卡片（各平台播放/互动趋势与总计，来自连接器同步 / CSV / 演示数据；每张卡片标注来源与数据时间；无数据时有空状态引导）；样式简洁中文，桌面与手机可用
- [x] 基础周报：由确定性汇总构建（本周发布与回执、按平台/内容的流量汇总、表现最好内容、数据缺失/未同步平台提示、基础待办建议），不调用模型；无流量数据时明确说明数据缺失而不编造数字；写入 `weekly_reports`（`generation_method=manual`）
- [x] 周报页面（`/reports` 或首页区块）：展示最近周报，可手动触发生成、复制、导出 Markdown 下载；刷新后仍在
- [x] 解耦约束：`src/lib/traffic/`、`src/lib/report/` 不 import `src/lib/agent`、`src/lib/ai`、pi 包；连接器只经 `src/lib/connector/` 的 HTTP client 调用，不把 Playwright 引入 Next；页面与 Server Action 直接调用服务，不依赖 Worker 或模型环境变量；本票不创建 Agent 运行、不走审批
- [x] 单元测试：CSV 解析与错误行报告、混合来源（connector/csv/demo）汇总计算（周/日、平台、总计、空数据、缺少平台提示）、基础周报数据构建与确定性、数据新鲜度展示口径
- [x] Playwright E2E（无模型/无 Worker、非常规真实浏览器）：用假连接器服务触发「立即同步」→ 首页卡片显示同步数据、来源与时间 → 生成周报并导出 → 刷新后仍在；再验证 CSV 兜底导入与演示数据、连接器失败时旧数据保留与错误提示
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/traffic/`（csv、summary、sources）与 `src/lib/report/`（weekly-report）；仪表盘组件放 `src/components/dashboard/`；数据源/导入页面与组件放 `src/app/settings/data/`、`src/components/data/`。
- 去重键（平台 + 日期 + 外部作品/项目）在票 07 的 ingest 与入库服务中统一实现；本票的 CSV/演示数据复用同一 upsert 语义，避免多来源重复累加。
- CSV 解析自行实现或使用轻量库（若引入需锁定版本）；避免公式注入/超大文件；仅接受 `.csv`/`text/csv`。
- 仪表盘不依赖外部图表库；趋势以简洁 SVG/CSS 呈现即可，避免为图表引入重依赖。
- 周报生成逻辑做成纯函数/服务，票 15 的 Agent 工具直接复用同一汇总与保存服务，再追加模型生成的叙述与下周建议（`generation_method=agent`）；本票不依赖票 10/11。
- 连接器不可用（未安装/未启动）时，本页所有功能仍可用（CSV/演示数据兜底）。

## Comments

- 2026-12-26：路线调整，原旧票 12 提前并拆分；票号由 07 顺延为 08。主数据入口由 CSV 改为票 07 连接器同步，CSV 与演示数据降级为兜底；Agent 周报工具迁至票 15。
- 2026-12-27：已完成并验证。新增 `weekly_reports` 迁移 `drizzle/0005_nice_alex_wilder.sql`；`src/lib/traffic/`（`keys.ts` 统一去重键、`summary.ts` 截点汇总、`csv.ts` 自行实现 RFC4180 解析/列映射/错误行报告、`service.ts` CSV 批次与演示数据）、`src/lib/report/`（`weekly-report.ts` 确定性纯函数 + `service.ts` 落库/查询）、`src/app/actions/traffic.ts`、`src/app/actions/reports.ts`、`/api/reports/[reportId]/markdown`、首页 `/` 仪表盘（`src/components/dashboard/`）、`/settings/data`（`src/components/data/` 连接状态/立即同步/CSV 兜底/演示数据/批次管理）、`/reports`（生成/复制/导出/历史）；`SiteHeader` 导航补充首页/周报/数据。CSV 限制 1 MB、2000 数据行，仅接受 `.csv`/`text/csv`，错误行逐行报告且仅写有效行；CSV 批次复用 `connector_sync_batches`（`adapter_version=csv-import`，列表/概览过滤）；同 key upsert 不累加；清除 CSV 批次仅删该批次 `source=csv` 记录。演示数据 4 平台 × 近 7 天（含今天）共 28 条，重复加载替换不累加。周报按 Asia/Shanghai 周一至周日，纯函数确定性、无数据不编造数字，落库 `generation_method=manual`。验证：`npm run typecheck`、`npm run lint`、`npm run build` 通过，Vitest 35 文件 178 测试通过，Playwright 15/15 通过（假连接器、不联网、不启动真实浏览器 profile）。限制：真实平台页面核对仍保持暂停，四平台 `verifiedAt` 仍为 `null`，连接器主数据真实链路未在本环境实测；票 07 与票 08 均尚未提交 Git。
- 2026-12-27：按代码审查修复：统一去重键改为「项目 → 外部作品标识 → 归一化链接 → 标题」，匹配到内容项目的连接器记录与 CSV 导入落到同一 `project:` 键，避免跨来源重复累加；`normalizeHttpLink`/`extractLinkTokens` 下沉到 `src/lib/shared/links.ts` 消除 `lib/traffic` 与 `lib/connector` 循环依赖；`TRAFFIC_SOURCES`/`TrafficSource` 归口 `lib/traffic/types.ts`，CSV 限制常量与界面共用、时区默认值与共享工具共用；删除未使用的常量、函数、错误类与 re-export，简化周报导出路由。验证：`npm run typecheck`、`npm run lint`、`npm run build` 通过，Vitest 35 文件 181 测试、Playwright 15/15 通过。
