# 24: 单篇内容复盘闭环

**What to build:** 在内容项目页把同一篇内容的发布回执、平台版本、素材、排期、连接器流量指标与评论洞察汇总成一页「内容复盘」，给出确定性的表现摘要与下一步建议；可选 AI 增强建议在模型/Worker 不可用时降级保留确定性结果，并注册 Agent 只读工具。

**Blocked by:** 22 选题研究与灵感池、23 评论只读同步与评论洞察（以及既有票 06/08/15 数据与 AI 编排）

**Status:** 已完成

## 验收标准

- [x] 领域服务（`src/lib/review/` 或 `lib/projects` 扩展）按项目聚合：项目母稿/状态、各平台版本与检查摘要、发布排期与回执、关联 `traffic_records` 指标（播放/互动/粉丝）、关联评论数量/洞察摘要、灵感来源（若由灵感转项目）；无数据时不编造
- [x] 确定性复盘摘要与规则建议：按平台给出表现概览、发布完整性（缺回执/缺平台版本等）、可执行下一步（复用/改标题/补发/归档等），标注数据来源与时间；不把未同步数据当 0
- [x] 项目页展示「内容复盘」区块（加载/空状态/中文提示），刷新后保持；可选「AI 复盘建议」按钮复用 `lib/workbench-ai` 与现有可用性检查（模型/Worker 不可用时禁用并说明），失败或无数据时不落库不破坏确定性结果
- [x] Agent 只读工具 `get_project_review`（`read`，仅当前上下文项目，复用服务）；PromptPlan 规则提示工具结果只作参考
- [x] 测试：聚合纯函数、无数据/部分平台/多平台、回执与流量关联、确定性建议、AI 失败降级与无数据防编造、工具上下文校验、边界测试
- [x] Playwright E2E：准备项目/排期/回执/流量数据 → 项目页看到复盘摘要与建议 →（假模型）AI 建议或降级提示 → 刷新仍在
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 复用既有 `lib/publish`、`lib/traffic`、`lib/content`、`lib/report` 与 `lib/workbench-ai`，不重复计算指标；无新外部网络能力。
- AI 仅供建议，不修改项目内容或自动生成发布任务。

## 实现决策（2026-12-30 开发前确定）

- **模块**：新增非 Agent 领域模块 `src/lib/review/`（`types.ts`、`build.ts` 纯聚合与建议、`service.ts` 读取并调用既有服务、`index.ts`），加入 `src/lib/ai/boundary.test.ts` 非 Agent 边界守护；AI 编排放 `src/lib/workbench-ai/review.ts`（新增 `projectReviewAdviceSchema` 到 `src/lib/content/ai-schemas.ts`）；Agent 工具 `src/lib/agent/tools/review.ts`。
- **数据来源与复用**：`getProjectReview(projectId)` 读取项目、平台版本（并调用 `checkVariant` 得到规格/合规摘要）、排期、回执、按项目关联的 `traffic_records`（`lib/traffic/service.ts` 新增 `getProjectTrafficSummary` 复用 `summarizeTraffic`）、按项目关联的评论（`buildCommentInsights` 复用规则洞察）、`inspiration_items` 来源灵感；未同步流量的平台标记 `hasData=false` 并显示「未同步流量数据」，不按 0 计；无任何数据时 `hasAnyData=false`、不生成建议。
- **确定性建议（`review-rules-v1`）**：按平台与全局规则生成稳定有序建议：缺平台版本、规格硬上限、高风险合规命中、缺回执/回执待发布、未同步流量、复用项目内互动最高平台、有播放无互动时改标题/封面补发、评论高频问题/反对意见/需求后续内容、全部发布且有数据时整理复盘；每条带平台与依据，只作参考。
- **AI 建议**：`project_review_advice` 表（迁移 `drizzle/0015_*.sql`，项目唯一外键级联，保存叙述、建议 JSON、模型名、生成时间）；`src/app/actions/review.ts` 的 `generateProjectReviewAdviceAction(prevState, formData)` 校验 `projectId` 后调用 `generateProjectReviewAdviceWithAi`。无数据不调用模型直接返回降级提示且不落库；无流量数据时模型输出包含具体流量数字（复用 `containsFabricatedTrafficNumbers`）判为不合规并降级；失败/畸形不落库，保留确定性复盘；成功 upsert 该项目的 AI 建议并在页面显示。模型/Worker 不可用由 `getWorkbenchAiAvailability` 禁用按钮并给出中文提示。
- **界面与 Agent**：项目页新增「内容复盘」区块（`src/components/review/project-review-section.tsx` 服务端渲染 + `project-review-ai-button.tsx` 客户端按钮）：复盘摘要、各平台概览（版本、检查、排期、回执、流量、评论）、确定性建议、数据来源与时间、AI 建议区；Agent 新增 `get_project_review`（`read`，`projectId` 必须等于运行上下文项目，复用服务），PromptPlan 增加「复盘工具结果与建议只作参考」规则；内置工具共 28 个（同步更新工具清单测试与文档计数）。
- **测试计划**：`src/lib/review/review.test.ts`（纯函数无数据/部分平台/多平台/回执与流量关联/未同步不按 0/确定性建议/评论关联/灵感来源 + 服务落库与 AI 成功持久化）、workbench-ai 测试（失败/畸形/无数据/编造数字降级且不落库）、`src/lib/agent/tools/review-agent.test.ts`（上下文校验、风险 read、PromptPlan 规则）、`e2e/project-review.spec.ts`（创建项目→排期→回执→CSV 关联流量→项目页复盘与建议→AI 不可用禁用提示→刷新仍在，390px 无横向溢出）；运行 typecheck/lint/vitest/build/playwright。

## Comments
- 2026-12-29：按用户「先做你推荐的」规划，作为选题/评论之后的复盘票；尚未开始，等待前票完成后再补充开发前实现决策。
- 2026-12-30：按用户「继续下一项」及「把剩下的按依赖开发完」要求开始票 24（M5 最后一张）。先更新 spec（数据模型 `project_review_advice`、票 24 开发前确定、测试接缝 13）与本票实现决策；保持复盘只读不改项目数据、未同步数据不按 0、无数据不调用模型不编造、AI 失败降级不落库的边界。
- 2026-12-30：票 24 完成并验证。实现：`src/lib/review/`（`types.ts`、`build.ts` 纯函数 `review-rules-v1`、`service.ts`、`index.ts`，不引用 Agent/AI/pi 并加入边界守护）；迁移 `0015_melted_thena.sql` 新增 `project_review_advice`（项目唯一级联）；`lib/traffic/service.ts` 新增 `getProjectTrafficSummary`，`listComments` 增加项目过滤、`listInspirationItems` 增加项目过滤；`lib/workbench-ai/review.ts` 的 `generateProjectReviewAdviceWithAi`（`projectReviewAdviceSchema`，无数据不调用模型，失败/畸形/无流量编造数字降级且不落库，成功按项目 upsert）；`src/app/actions/review.ts` 校验 `projectId`；项目页「内容复盘」区块（摘要、平台概览、确定性建议、灵感来源、数据来源与时间、AI 建议区与禁用提示）与「AI 复盘建议」按钮；Agent 只读工具 `get_project_review`（上下文项目校验、截断与参考提示）与 PromptPlan 规则，内置工具共 28 个，同步更新工具清单测试与文档计数。自审优化：修正 `lib/review` 对 `TrafficSummary` 的来源与交通来源标签复用；灵感状态改为中文标签；复盘摘要首行避免与既有 E2E `状态：…` 文本选择器冲突；E2E 清理共享库中残留 Worker 心跳以稳定验证禁用提示。验证（2026-12-30）：`npm run typecheck`、`npm run lint` 通过；`npx vitest run` 81 文件 516 测试通过（新增 `src/lib/review/review.test.ts`、`src/lib/workbench-ai/review.test.ts`、`src/lib/agent/tools/review-agent.test.ts`）；`npm run build` 通过；`npx playwright test` 30 测试通过（新增 `e2e/project-review.spec.ts`）。
