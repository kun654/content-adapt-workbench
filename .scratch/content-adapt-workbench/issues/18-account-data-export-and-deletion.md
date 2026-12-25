# 18: 账号数据导出与删除（隐私）

**What to build:** 设置页提供账号数据导出与账号删除：导出当前用户的主要内容/偏好/记忆（结构化 JSON），删除账号时级联清除全部数据库记录与上传文件、撤销扩展令牌与配对码；操作需二次确认并校验登录。

**Blocked by:** 17 开源发布、Docker 一键部署与 CI

**Status:** 可交给AI

## 验收标准

- [ ] 设置页「数据与隐私」：可下载当前用户数据导出 JSON（包含个人资料、内容项目与母稿、平台版本、素材元数据/清单、发布包、排期/回执、风格偏好、记忆条目（不含软删除？按实现明确）、本周报/流量记录摘要；不包含密码哈希、会话令牌、API Key）；导出只含当前用户数据
- [ ] 删除账号：需输入确认（如当前密码或明确的确认文本），二次确认后删除用户；数据库级联删除其 sessions、projects、variants、assets、packs、calendar、receipts、traffic、reports、preferences、memory（含 FTS/versions）、runs/events/tool_calls/approvals/jobs、usage_ledger、skills 自定义、data_sources、extension 配对/令牌；并删除 `data/uploads/<userId>/` 下文件（失败时报告但不留可访问数据）；删除后所有会话失效
- [ ] 删除单个内容项目时一并清理其平台版本、素材（含文件）、发布包、排期/回执、项目级记忆、项目相关运行与消息（或按保留策略明确并实现），不让孤儿数据残留
- [ ] 跨用户删除/导出被拒绝；未登录重定向/401
- [ ] 日志不记录密码与导出内容
- [ ] 测试（临时 SQLite）：导出内容断言、删除后各表无残留（含 FTS）、上传文件被清理、会话失效、跨用户拒绝；Playwright E2E：导出下载 → 删除账号 → 无法再登录且旧会话不可访问
- [ ] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 删除逻辑集中在 `src/lib/account/` 服务，事务内删数据库记录，数据库提交后再删文件（或先标记后清理），失败有中文提示。
- 项目删除的清理范围同步更新 02 的项目删除行为（现有删除只删项目行；若已有子表需级联/服务清理）。
- 导出为 JSON 下载，不包含任何密钥/令牌哈希。

## Comments
