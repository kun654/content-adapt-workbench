## 开发流程（每个任务开始前必做）

每次开发都**先改文档，再改代码**；功能或行为变化时同步更新 spec 与对应 ticket，方便不了解项目的人接手：

1. 读 `.scratch/content-adapt-workbench/spec.md`、对应 ticket、`docs/architecture.md` 与相关 ADR/说明文档。
2. 动手前先更新文档：把要做的范围、实现决策、边界/安全约束、验收与测试计划写进 spec（如涉及全局行为）和 ticket（实现决策/进度），在 ticket 的 `## Comments` 追加一条带日期的说明。
3. 再实现代码与测试；完成后更新 `docs/architecture.md`、`README.md` 功能清单、`docs/connector.md` 等对应说明，勾选 ticket 验收项、追加完成评论并按 `triage-labels.md` 更新 `Status:` 为已完成（只有验证通过才改）。
4. 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test`（需要时）；不要自动 commit，不要自动开始下一张票。

### Issue tracker

Issues and specs live as markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five Chinese status strings: 待评估 / 待补充信息 / 可交给AI / 需人工 / 不处理. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
