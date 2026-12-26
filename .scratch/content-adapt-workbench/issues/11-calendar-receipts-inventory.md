# 11: 发布日历、站内提醒、回执与内容库存

**What to build:** 发布计划与执行追踪：按平台为内容排期（发布日历月/周视图）、到点站内提醒、手动发布回执（待发布 / 已发布 / 部分发布，可选时间与链接）、内容项目状态（草稿 / 待发布 / 已发布）；相关能力同时以 Agent 业务工具暴露。

**Blocked by:** 10 平台规格检查与合规预检

**Status:** 可交给AI

## 验收标准

- [ ] 新增表（SQLite 迁移）：`calendar_entries`、`publish_receipts`；按项目归属，时间以 UTC 存储、按本地时区（默认 Asia/Shanghai）展示；`content_projects.status` 使用 `draft/pending/published`
- [ ] 日历页（`/calendar`）：月视图 + 周视图切换，展示计划发布的条目（内容标题、平台、计划时间、回执状态）；可新建/修改/删除排期；刷新后仍在；手机视口无横向溢出
- [ ] 项目页可把当前内容按平台加入日历（选择日期时间），并可查看/更新该项目的排期与回执
- [ ] 站内提醒：首页或顶部显示即将到期/已逾期未发的条目（如 24 小时内与已过期），提供「标记已发布」快捷入口；不做浏览器推送/邮件（out of scope）
- [ ] 发布回执：按平台手动设置 `pending / published / partial`，`published` 可填发布时间与链接（链接校验为 http/https URL）；内容总览/项目页展示各平台回执；回执状态可回退修改
- [ ] 内容库存：项目列表与详情可把内容项目状态改为草稿 / 待发布 / 已发布，并有明确当前状态展示；状态与平台回执独立，不做自动联动
- [ ] 业务工具：`schedule_publish`、`update_publish_receipt`、`update_project_status`（风险 `write`，Ask 需审批）、`list_schedule`（`read`）；可从对话侧触发并有校验（时间合法、平台合法、只能操作已存在项目）
- [ ] 单元/集成测试：排期时间校验、回执状态与 URL 校验、非法/不存在项目拒绝、工具风险级别与审批（Ask 下排期进入审批）、周/月边界计算（Asia/Shanghai）
- [ ] Playwright E2E：项目加入日历（审批通过）→ 日历页看到条目 → 标记已发布并填链接 → 项目状态改为已发布 → 首页/列表展示更新；刷新后仍在
- [ ] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/publish/`（schedule、receipts、inventory、reminders）。
- 日历组件可自行实现轻量月/周网格，不引入重型日历依赖；日期展示用现有格式化工具扩展。
- 仅站内提醒，不接第三方通知渠道。

## Comments
