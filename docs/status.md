# 功能状态清单（票据 01–21）

最后更新：2026-12-27

- 项目定位：开源 MIT、完全免费、单用户免登录本地部署的自媒体内容运营工作台，同时是后端/Agent 应用开发求职作品集。
- 路线：**非 Agent 功能优先、Agent 可插拔**（ADR 0004）。M0（票 01–09）不依赖模型 Key 与 Worker；M1–M4（票 10–21）尚未开始。
- 票据文件：`.scratch/content-adapt-workbench/issues/NN-*.md`；总规格：`.scratch/content-adapt-workbench/spec.md`。

## 里程碑

| 里程碑 | 范围 | 状态 |
|---|---|---|
| M0 非 Agent 独立可用 | 票 04–09（含前置 01–03） | 已完成（真实平台页面核对暂停，见下方待办） |
| M1 Agent 接入与对话 | 票 10–13 | 未开始 |
| M2 记忆与业务 AI 增强 | 票 14–15 | 未开始 |
| M3 工程亮点 | 票 16–18 | 未开始 |
| M4 交付与求职 | 票 19–21 | 未开始 |

## 票据状态

| 票 | 内容 | 状态 | 说明 |
|---|---|---|---|
| 01 | 应用骨架（单用户免登录） | 已完成 | ADR 0003 单用户免登录；已提交 `5efa9e6` 之前的提交 |
| 02 | 内容项目基础流程 | 已完成 | 项目新建/列表/详情/删除；已提交 |
| 03 | 全量切换 SQLite（better-sqlite3 + Drizzle） | 已完成 | WAL、迁移脚本、`VACUUM INTO` 备份；已提交 `f04c7f2` |
| 04 | 多平台版本编辑、素材与发布包 | 已完成 | 4 平台版本、素材上传/排序、发布包复制/导出；已提交 `5efa9e6` |
| 05 | 平台规格检查与合规预检（规则版） | 已完成 | 硬上限/软建议、合规词表、规则种子；已提交 `5efa9e6` |
| 06 | 发布日历、站内提醒、回执与内容库存 | 已完成 | 月/周视图、提醒、回执（manual）、项目状态；已提交 `5efa9e6` |
| 07 | 本地创作浏览器连接器（只读同步） | 已完成 | 已实现并审查修复；**工作区未提交**；真实页面核对暂停，四平台 `verifiedAt: null` |
| 08 | 首页仪表盘、连接器流量同步与确定性周报（CSV 兜底） | 已完成 | 已实现并审查修复；**工作区未提交**；迁移 `0004`/`0005` |
| 09 | 发布辅助 A 与 B（连接器预填 + 回执识别） | 已完成 | 2026-12-27 完成并验证；**工作区未提交**；迁移 `0007`；`adapterVersion` 1.1.0、`verifiedAt: null` |
| 10 | 模型提供方与模型设置（复用 pi-ai） | 可交给AI（未开始） | 下一步；M1 起点 |
| 11 | Durable Agent Runtime 与 Worker | 可交给AI（未开始） | 依赖 10 |
| 12 | 权限模式与人工审批（HITL） | 可交给AI（未开始） | 依赖 11 |
| 13 | 项目页 Agent 侧边栏与流式对话写作 | 可交给AI（未开始） | 依赖 11/12 |
| 14 | 分层长期记忆与风格偏好 | 可交给AI（未开始） | 依赖 10/11 |
| 15 | Agent 业务工具与 AI 增强 | 可交给AI（未开始） | 依赖 11–14，复用领域服务 |
| 16 | 声明式技能与外部数据源（MCP 只读工具） | 可交给AI（未开始） | 依赖 11 |
| 17 | 可观测性 `/xray` 与成本账本 | 可交给AI（未开始） | 依赖 11 |
| 18 | 评测框架与 Golden Cases | 可交给AI（未开始） | 依赖 11 |
| 19 | 本地数据导出与清空 | 可交给AI（未开始） | 已有部分数据页/备份脚本基础 |
| 20 | 开源发布、Docker 一键部署与 CI | 可交给AI（未开始） | README/LICENSE 已补齐；Docker/CI 未做 |
| 21 | 简历与面试材料（求职包装） | 可交给AI（未开始） | 功能完成后再用实际代码与指标生成 |

> 票据文件内 `Status:` 仅使用 `docs/agents/triage-labels.md` 的五种状态字符串；未完成的票保持 `可交给AI`，完成并验证后才改为 `已完成`（与 01–08 的既有写法一致）。

## 已实现功能与主要入口（M0）

| 功能 | 页面 / 入口 | 核心代码 | 状态 / 测试 |
|---|---|---|---|
| 内容项目 CRUD | `/workspace`、`/projects/new`、`/projects/[id]` | `src/lib/projects`、`src/app/actions/projects.ts` | `e2e/projects.spec.ts`、`src/lib/projects/*.test.ts` |
| 平台版本与素材 | `/projects/[id]/variants` | `src/lib/content`、`src/lib/assets` | `e2e/content.spec.ts`、`src/lib/content/*.test.ts`、`src/lib/assets/*.test.ts` |
| 发布包导出 | `/projects/[id]/publish-pack`、`/api/projects/.../publish-pack` | `src/lib/content/publish-pack.ts` | `e2e/content.spec.ts` |
| 规格与合规检查 | 项目版本页检查面板 | `src/lib/content/rules/` | `e2e/checks.spec.ts`、规则单测 |
| 发布日历与回执 | `/calendar`、`/workspace`、项目页「发布排期」「发布回执」 | `src/lib/publish/{schedule,receipts,inventory}` | `e2e/calendar.spec.ts`、`src/lib/publish/*.test.ts` |
| 连接器配对/同步/设置 | `/settings/connections`、`/api/connector/{pair,ingest}` | `src/lib/connector/`、`connector/` | `e2e/connector.spec.ts`、`connector/*.test.ts` |
| 仪表盘、数据源、CSV/演示数据 | `/`、`/settings/data` | `src/lib/traffic`、`src/components/dashboard`、`src/components/data` | `e2e/dashboard-report.spec.ts`、`src/lib/traffic/*.test.ts` |
| 确定性周报 | `/reports`、`/api/reports/[reportId]/markdown` | `src/lib/report/` | `e2e/dashboard-report.spec.ts`、`src/lib/report/*.test.ts` |
| 发布辅助 A（跳转/复制/核对清单） | 项目页「发布辅助」 | `src/lib/publish/{platform-config,assist}.ts`、`src/components/publish/publish-assist-section.tsx` | `src/lib/publish/assist.test.ts`、`e2e/publish-assist.spec.ts` |
| 发布辅助 B 预填（连接器） | 项目页「发布辅助」→「打开发布页并预填」 | `src/lib/publish/prefill.ts`、`src/lib/connector/client.ts`、`connector/adapters/common/prefill.ts`、`POST /prefill` | 连接器夹具测试 `prefill.test.ts`、`connector/runtime.test.ts`、`connector/server.test.ts`、`e2e/publish-assist.spec.ts` |
| 回执自动识别 | 项目页「发布辅助」→「检测发布结果」 | `connector/adapters/common/receipt-match.ts`、`POST /detect-receipt`、`POST /api/connector/receipt`、`src/lib/connector/receipt.ts` | `receipt-match.test.ts`、`src/lib/connector/receipt.test.ts`、`connector/runtime.test.ts`、`e2e/publish-assist.spec.ts` |

## 最近一次验证（2026-12-27）

- `npm run typecheck`：通过
- `npm run lint`：通过
- `npx vitest run`：40 个测试文件、209 个测试通过
- `npm run build`：通过（生产构建）
- `npx playwright test`：17 个 E2E 通过（系统 Edge + `e2e/fake-connector.mjs`，不联网、不访问真实平台）

## 待办 / 已知限制

1. **真实平台页面核对（暂停）**：票 07/09 的 4 平台适配器配置为初始配置，`adapterVersion: 1.1.0`、`verifiedAt: null`；自动化测试只使用保存的 HTML 夹具与假连接器，不访问真实平台。恢复后按 `docs/connector.md` 维护流程在本机真实页面冒烟，再手工更新 `verifiedAt`。`data/connector-profile/` 保留但未登录、未采集数据。
2. **Git 提交**：票 07、08、09 的改动及迁移 `0004`–`0007` 目前在工作区未提交；最近提交为 `5efa9e6`（票 04–06）。提交前请检查 `git status`，不要提交 `.env`、`data/`、`test-results/`、`.tmp/`。
3. **下一步**：票 10 模型提供方与模型设置（M1 起点）；未获用户确认前不要自动开始下一张票。
4. Agent 功能（票 10–21）与 Docker/CI（票 20）尚未实现，README/架构文档中已标注为规划。
