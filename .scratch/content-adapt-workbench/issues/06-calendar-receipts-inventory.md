# 06: 发布日历、站内提醒、回执与内容库存

**What to build:** 不依赖 Agent 的发布计划与执行追踪：按平台为内容排期（发布日历月/周视图）、到点站内提醒、手动发布回执（待发布 / 已发布 / 部分发布，可选时间与链接）、内容项目状态（草稿 / 待发布 / 已发布）。所有能力先通过页面与服务直接可用；Agent 工具在票 15 复用同一服务。

**Blocked by:** 05 平台规格检查与合规预检（规则版）

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`calendar_entries`、`publish_receipts`（项目、平台、状态、发布时间/链接、来源 `manual/connector`，手动写入默认 `manual`，连接器写入标注 `connector`）；按项目归属，时间以 UTC 存储、按本地时区（默认 Asia/Shanghai）展示；`content_projects.status` 使用 `draft/pending/published`
- [x] 日历页（`/calendar`）：月视图 + 周视图切换，展示计划发布的条目（内容标题、平台、计划时间、回执状态）；可新建/修改/删除排期；刷新后仍在；手机视口无横向溢出
- [x] 项目页可把当前内容按平台加入日历（选择日期时间），并可查看/更新该项目的排期与回执
- [x] 站内提醒：首页或顶部显示即将到期/已逾期未发的条目（如 24 小时内与已过期），提供「标记已发布」快捷入口；不做浏览器推送/邮件（out of scope）
- [x] 发布回执：按平台手动设置 `pending / published / partial`，`published` 可填发布时间与链接（链接校验为 http/https URL）；内容总览/项目页展示各平台回执；回执状态可回退修改
- [x] 内容库存：项目列表与详情可把内容项目状态改为草稿 / 待发布 / 已发布，并有明确当前状态展示；状态与平台回执独立，不做自动联动
- [x] 解耦约束：`src/lib/publish/`（本票部分）不 import `src/lib/agent`、`src/lib/ai`、pi 包；页面与 Server Action 直接调用服务，不依赖 Worker 或模型环境变量；本票不创建 Agent 运行、不走审批
- [x] 单元/集成测试：排期时间校验、回执状态与 URL 校验、非法/不存在项目拒绝、周/月边界计算（Asia/Shanghai）
- [x] Playwright E2E（无模型/无 Worker）：项目加入日历 → 日历页看到条目 → 标记已发布并填链接 → 项目状态改为已发布 → 首页/列表展示更新；刷新后仍在
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/publish/`（schedule、receipts、inventory、reminders）。
- 日历组件可自行实现轻量月/周网格，不引入重型日历依赖；日期展示用现有格式化工具扩展。
- 仅站内提醒，不接第三方通知渠道。
- Agent 工具 `schedule_publish`、`update_publish_receipt`、`update_project_status`、`list_schedule` 在票 15 注册并复用这些服务，本票不依赖运行时/审批代码。

## Comments

- 2026-12-26：路线调整，旧票 11 提前并去 Agent 化；Agent 工具迁至票 15。
- 2026-12-26：`publish_receipts` 增加来源 `manual/connector`，供票 09 连接器回执识别标注来源。
- 2026-12-27：已完成。新增迁移 `drizzle/0003_odd_revanche.sql`（`calendar_entries`、`publish_receipts`，`content_projects.status` 使用 `draft/pending/published`）；新增 `src/lib/publish/`（`types.ts`、`validation.ts`、`calendar.ts`、`schedule.ts`、`receipts.ts`、`inventory.ts`、`reminders.ts`）、`src/lib/shared/time.ts`、`src/app/actions/publish.ts`。页面：`/calendar` 桌面 7 列月/周日历与手机议程、项目页加入日历/改期/删除与 4 平台回执、`/workspace` 站内提醒（逾期/24 小时内，含「标记已发布」）与项目状态修改；时间按 Asia/Shanghai 解析与展示、UTC 存储，提醒由排期 join 回执实时计算。回执按项目+平台唯一，来源手动默认 `manual`，支持 `connector`；回退待发布时清空发布时间与链接。项目状态与回执独立。验证通过：`npm run typecheck`、`npm run lint`、`npm run build`、Vitest 12 文件 67 测试、Playwright 11 测试（新增 `e2e/calendar.spec.ts`，含手机视口无横向溢出与解耦边界测试）。
