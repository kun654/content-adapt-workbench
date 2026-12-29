# 23: 评论只读同步与评论洞察

**What to build:** 在现有本地创作浏览器连接器上增加「自己账号作品评论」只读同步（仅创作后台可见、可见浏览器、保守失败、无自动回复/点赞），工作台落库最小评论字段并提供评论洞察（高频问题、反对意见、需求与选题建议）和 Agent 只读工具。

**Blocked by:** 22 选题研究与灵感池（沿用研究/灵感关联与后续复盘入口；连接器 07 已具备登录态、令牌与保守失败）

**Status:** 已完成

## 验收标准

- [x] 连接器 4 平台 `adapter.config.json` 增加评论页配置（入口 URL、页面结构标记、登录/风控/空态/评论项选择器、字段映射：评论 ID、作品 ID/标题、作者昵称、正文、时间、点赞/回复标记等最小字段），只读、可见浏览器、仅访问既有 `allowedHosts`，不新增平台、不自动翻页无限抓取、不绕过验证码/风控
- [x] 连接器新增只读评论抓取流程（按作品分页有上限、保守失败：无法确认空列表/页面结构不匹配/未登录/风控时停止且不写空数据、不覆盖旧数据），契约与夹具测试使用保存 HTML 夹具（不联网、不访问真实平台）；`verifiedAt` 保持 `null` 直到真实页面核对
- [x] 工作台新增表（迁移）：`connector_comments`（评论唯一键、平台、作品外部 ID/标题、评论 ID、作者昵称、正文、点赞数可空、评论时间可空、可选关联项目、原始 JSON 可空、同步批次、synced_at）；`comment_insights`（可选缓存/生成记录，含来源评论范围/算法或模型版本/结构化洞察/时间戳）；ingest API 复用连接器令牌 + 回环校验 + 批次幂等，字段长度/类型校验，只存最小必要字段
- [x] `/comments`（或项目/数据页区块）：展示同步状态、评论列表/筛选、按确定性规则分类的高频问题/异议/需求/可转选题，可一键将洞察转为灵感池条目（人工确认）；清空/删除操作
- [x] Agent 只读工具：`list_recent_comments`、`summarize_comments`（结果截断、评论内容作为不可信外部数据）；不提供评论回复/点赞/私信工具；若外部 MCP 提供此类写操作仍只能生成待执行任务并人工逐条确认
- [x] 单元/集成 + Playwright E2E（夹具连接器/假数据，不联网）：同步幂等不重复、保守失败不写空、洞察分类、转灵感、刷新持久化
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 评论属于第三方个人信息与不可信输入：只存最小字段，提示词中隔离为数据；不整批塞入 PromptPlan。
- 先做只读洞察与人工转选题，不做自动回复、评论管理或批量互动。

## 实现决策（2026-12-30 开发前确定）

- **连接器契约**：`AdapterConfig` 增加 `comments` 配置段（入口 URL、`structureMarkers`、`selectors.{loggedIn,loggedOut,captchaOrRisk,commentItem,emptyState,nextPage?}`、`fieldMap.{commentId,workExternalId,workTitle,authorName,content,likeCount?,replyCount?,commentedAt?}`、`limits.{maxPages,maxComments}`）；4 平台配置初始 `maxPages=2`、`maxComments=100`，`verifiedAt` 保持 `null`，入口 URL 与选择器为待核对初始值。
- **只读分页**：`fetchOwnComments` 导航到评论管理页，依次确认风控/登录/结构/列表或空态；仅沿 `nextPage` 链接在同一允许域名内只读跳转，受 `maxPages`/`maxComments` 与 URL 循环保护；任何无法确认的情况（含无列表无空态）抛 `ConnectorError` 并丢弃本次已解析数据，不发送部分结果；不点击回复/点赞/发布。
- **同步链路**：新增独立的评论批次回传 `POST /api/connector/comments`（Bearer + 回环校验 + 批次幂等），连接器本地 API 新增 `POST /sync-comments` 与 `runPlatformCommentsSync`；不与流量批次混用，不改 `connector_sync_batches`/`traffic_records`。工作台新增 `connector_comment_batches`、`connector_comments`、`comment_insights` 三张表（迁移 0014）；评论以 `comment_key=platform:commentId` upsert，失败批次不改动评论；按平台 + 作品外部 ID 复用 `publish_receipts` 唯一匹配关联项目。
- **洞察与转化**：`src/lib/comments/` 为非 Agent 领域模块（不 import agent/ai）；规则 `rules-v1` 将评论按优先级分类为异议/需求/提问，按平台+作品聚合为高频问题、反对意见、需求、可转选题；每次成功同步自动保存快照，也可手动重生成。转为灵感由服务端按 `insightKey` 重新计算校验，写入灵感池 `sourceType=comment_insight`/`kind=topic` 并阻止重复转换；`inspiration_items` 不加约束迁移（text 字段），仅扩展来源枚举与标签。
- **界面与集成**：`/comments` 加入数据菜单 `DATA_TABS`（数据大屏 / 评论洞察 / 周报），展示同步状态与按钮、洞察条目与示例、评论列表/平台与关键词筛选、单条删除/清空全部；所有外部评论标注不可信参考。Agent 新增只读 `list_recent_comments`、`summarize_comments`（不提供回复/点赞/私信工具），PromptPlan 增加不可信评论规则。
- **测试计划**：4 平台评论夹具与分页/保守失败/配置驱动测试；`sync-comments` 与客户端/服务端契约测试；工作台校验/幂等/失败不覆盖/项目关联/洞察分类/转灵感/重复拒绝/清空删除单测；Agent 工具与 PromptPlan 规则测试；Playwright 用假连接器覆盖同步→洞察→转灵感→刷新持久→重复同步不重复→筛选→删除/清空与 390px 无横向滚动；运行 typecheck/lint/vitest/build/playwright。

## Comments
- 2026-12-29：按用户「先做你推荐的」规划，作为选题研究之后的运营反馈票；尚未开始，等待前票完成后再补充开发前实现决策。
- 2026-12-30：用户确认 UI 样式后要求继续下一项，按路线开始票 23。先更新 spec（数据模型、票 23 开发前确定、测试接缝 12、非目标措辞）与本票实现决策；保持只读、保守失败、不可信评论隔离与无人自动互动边界，`verifiedAt` 继续保持 `null`。
- 2026-12-30：完成并验证票 23。（1）连接器：4 平台 `adapter.config.json` 增加 `comments` 段（入口 URL、结构标记、登录/风控/空态/评论项/下一页选择器、最小字段映射 `commentId/workExternalId/workTitle/authorName/content/likeCount?/replyCount?/commentedAt?`、`maxPages=2`/`maxComments=100`，`verifiedAt` 保持 `null`）；`adapters/common/comments.ts` 与适配器 `fetchOwnComments` 只读分页（同一允许域名内沿下一页链接、URL 循环保护、确认风控/登录/结构/列表或空态，无法确认空列表抛 `parse_error`、丢弃本次已解析数据不发送部分结果，不点击回复/点赞/发布）；16 个保存 HTML 评论夹具（成功/分页/空态/无列表 × 4 平台）与 `connector/sync-comments.test.ts`；本地 API 新增 `POST /sync-comments`（风险确认/配对令牌/Host 校验、`trigger` 默认 manual），运行时 `syncComments` 串行回传、不通知定时调度器。（2）工作台：迁移 `drizzle/0014_comments_readonly_sync.sql` 新增 `connector_comment_batches`、`connector_comments`（`comment_key=platform:commentId` 唯一、最小字段、可选关联项目）、`comment_insights`；`POST /api/connector/comments`（Bearer + 回环 Host + 批次幂等，Zod 字段/长度校验，失败批次夹带评论拒绝、失败批次不改动评论）；`src/lib/comments/`（types/errors/validation/service/insights/ingest）规则 `rules-v1` 按优先级 异议 > 需求 > 提问 分类，按平台+作品聚合高频问题/反对意见/需求/可转选题，首次同步自动保存快照且可手动重新生成；按平台 + 作品外部 ID 复用 `publish_receipts` 唯一匹配关联项目；转为灵感写入 `inspiration_items`（服务端固定 `sourceType=comment_insight`、`kind=topic`，按 `insightKey` 重算校验并拒绝重复转换）；`/comments` 数据菜单页签（同步状态/按钮、四类洞察、评论列表平台+关键词筛选，LIKE 字面转义 `ESCAPE`、单条删除/清空全部），所有外部评论标注不可信参考。（3）Agent：只读工具 `list_recent_comments`、`summarize_comments`（最多返回截断正文 300 字/示例 160 字、每类最多 5 项，结果标记 `untrusted: true` 与不可信说明）；PromptPlan 增加不可信评论规则；不提供回复/点赞/私信/删除工具，内置工具总数 27。（4）边界：只读同步自己账号创作后台可见评论，不抓取他人账号/公开页面评论，不做自动回复/点赞/私信/评论删除或批量互动；评论只存最小字段；真实页面核对保持暂停、4 平台 `verifiedAt` 仍为 `null`；`src/lib/ai/boundary.test.ts` 将 `lib/comments` 纳入非 Agent 边界守护。（5）验证：`npm run typecheck` 通过；`npm run lint` 通过（0 error/0 warning）；`npx vitest run` 78 个测试文件 501 个测试全部通过；`npm run build` 通过（路由含 `/comments`、`/api/connector/comments`）；`npx playwright test` 28 个 E2E 通过（含新增 `e2e/data-comments.spec.ts`：未配对禁用→配对→数据导航进入评论→同步小红书 4 条→四类洞察→重复同步不重复→同步公众号共 8 条→抖音 login_required 失败不写→刷新持久→洞察转灵感→重复转换拒绝→`/research` 出现评论洞察条目→筛选→390px 无横向溢出→删除/重新生成/清空，假连接器不联网）。（6）测试期修复：评论 LIKE 转义补充 `ESCAPE '\\'`；小红书夹具补登录标记、无列表夹具加可见占位使 Playwright 能进入空态判定；`generateAndSaveCommentInsights` 返回 id 与插入 id 统一；新增 E2E 命名 `data-comments.spec.ts` 排在 `connector.spec.ts` 之后避免共享 E2E 库的令牌数量断言互相影响。
