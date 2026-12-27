# 18: 评测框架与 Golden Cases

**What to build:** 自建 Agent 评测脚本 `npm run eval`：用确定性假提供方运行 Golden Cases，断言最终状态/工具调用序列/审批拦截/PromptPlan 注入/记忆检索，可选出 LLM Judge（默认关闭），输出 JSON + Markdown 报告，失败退出码非零。

**Blocked by:** 17 可观测性 `/xray` 与成本账本

**Status:** 可交给AI

## 验收标准

- [ ] `npm run eval` 可运行（使用临时 SQLite 文件与假提供方，不依赖网络/真实模型）；支持筛选用例（如 `--case` / `--tag`）与指定报告输出目录
- [ ] 评测用例格式（`evals/cases/*.ts` 或 `*.json` + schema）：名称、描述、标签、初始数据（项目/偏好/记忆/规则）、用户输入/运行脚本（假模型回复与工具调用序列）、期望（最终运行状态、工具调用序列/包含/不包含、审批请求与决定、PromptPlan 包含项、记忆写入/检索 id、业务数据最终状态）、超时限制
- [ ] 至少 8 个 Golden Cases 覆盖核心行为：
  1. 对话写作 → 采用母稿（Ask 模式审批通过）
  2. 生成 4 平台版本并校验结构化输出
  3. 写操作被拒绝后 Agent 不执行并结束
  4. Explore 模式拦截写工具
  5. Auto 模式写工具自动执行但不可逆/外部仍审批
  6. 记忆注入：中文短语命中相关记忆并进入 PromptPlan（含显式偏好优先）
  7. 技能注入与停用
  8. 周报生成数据正确性（基于流量汇总不编造）
  - 可增加畸形模型输出降级、预算/步数上限、非法项目 id 等用例
- [ ] 运行器复用真实运行时/Worker 推进逻辑（不另写一套假循环），每个用例断言通过/失败原因；用例互相隔离
- [ ] 报告：JSON（每用例状态、耗时、步数、token/成本、失败断言）与 Markdown 摘要（总通过率、平均步数、token/成本、耗时、失败列表）；报告默认写到 `.tmp/eval-report.json` 与 `.tmp/eval-report.md`（gitignore）
- [ ] 可选 LLM Judge：通过 `EVAL_JUDGE=1` 与模型环境变量启用（对输出质量打分），默认关闭；Judge 失败/未配置不影响确定性用例退出码，结果单独记录
- [ ] 有失败用例时进程退出码非零；全部通过时为零（测试覆盖）
- [ ] 为评测脚本本身写测试：构造通过/失败用例运行并检查报告与退出码
- [ ] `typecheck`、`lint`、`build`、Vitest、`npm run eval` 通过

## 技术说明

- 模块放 `src/lib/eval/`（runner、assertions、report、judge）与 `evals/cases/`；脚本入口 `scripts/run-eval.ts`（Node 24 运行 TS 或经 tsx——按现有工具链最小引入）。
- 复用票 10/11 的假模型脚本机制与运行时推进函数；测试用临时数据库与固定时钟（如需要）保证确定性。
- 报告不含 API Key 等敏感信息；用例数据为虚构，不含真实用户内容。
- CI 集成见票 20，可先提供 npm script。

## Comments
- 2026-12-26：路线调整，票号由 15 改为 17；依赖与引用同步更新。
