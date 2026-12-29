# 18: 评测框架与 Golden Cases

**What to build:** 自建 Agent 评测脚本 `npm run eval`：用确定性假提供方运行 Golden Cases，断言最终状态/工具调用序列/审批拦截/PromptPlan 注入/记忆检索，可选出 LLM Judge（默认关闭），输出 JSON + Markdown 报告，失败退出码非零。

**Blocked by:** 17 可观测性 `/xray` 与成本账本

**Status:** 已完成

## 实现决策（开发前先定，2026-12-30）

- **模块与入口**：`src/lib/eval/`（`schema.ts`、`cases.ts`、`assertions.ts`、`runner.ts`、`report.ts`、`judge.ts`、`index.ts`）；脚本入口 `scripts/run-eval.ts`，`package.json` 增加 `"eval": "tsx scripts/run-eval.ts"`（复用已有 `tsx`，不新增依赖）；用例文件 `evals/cases/*.json`，加载时用 Zod 校验并拒绝重复 id。
- **用例格式（JSON + Zod schema）**：`id`、`name`、`description`、`tags`、`permissionMode`（explore/ask/auto）、`input`、`initial`（项目标题/正文、显式风格偏好、记忆条目列表含别名 `key`、内置技能 `enabled`/`disabled`、当周流量记录）、`script`（按顺序的假模型回复：`text`、`tool_calls` 含工具名与参数、`error`）、`approvalDecisions`（按顺序 approve/reject + 可选 reason）、`expected`（最终运行状态/错误类型、工具调用序列与包含/不包含/状态、审批请求序列与状态、PromptPlan 包含/不包含/顺序/注入记忆别名/技能、业务数据：母稿标题正文、项目状态、平台版本平台集合与数量/标题候选数、记忆创建内容、周报数量/生成方式/流量合计/叙述、风格偏好、最终输出包含/不包含）、`timeoutMs`（默认 15000）。工具参数支持 `"{{projectId}}"` 占位替换；`structured` 可选覆盖占位（默认复用 `FAKE_MODEL_SCRIPT=e2e-workbench` 离线结构化响应）。
- **运行器**：复用真实 `createAgentRun` + `runWorkerOnce`；每用例独立临时 SQLite 文件（切换 `DATABASE_PATH`、`closeDatabase` 后打开，结束删除）与独立临时目录，实现用例隔离；固定基准时钟（2026-12-30T02:00:00.000Z）并每次读取推进 10ms（避免多步运行超过 30 秒租约及墙钟非确定性）；聊天假提供方按用例 `script` 顺序回复（`createFakeModelRuntime({respond})`），工具内部 `generateObject` 走进程 env `MODEL_PROVIDER=fake` + `FAKE_MODEL_SCRIPT=e2e-workbench`；循环推进直到 `completed`/`failed` 或 `waiting_approval` 时按 `approvalDecisions` 调用真实 `approveApproval`/`rejectApproval` 后重新入队继续，超过 `maxIterations` 或 `timeoutMs` 判失败；结束后读取运行、工具调用、审批、用量、PromptPlan、项目/版本、记忆、周报作为观测值，用纯函数断言并返回通过/失败原因与观测摘要；最终输出与失败信息写入结果前按环境变量敏感值与常见密钥格式脱敏。
- **Golden Cases**：至少 10 个：① Ask 母稿保存审批通过；② 生成 4 平台版本并校验结构化输出；③ 写操作被拒绝后不执行且 Agent 正常结束；④ Explore 拦截写工具；⑤ Auto 写工具自动执行但 `alwaysRequiresApproval`（显式偏好更新）仍需审批；⑥ 中文短语检索注入相关记忆并含显式偏好优先；⑦ 启用技能注入 PromptPlan；⑧ 停用技能不注入；⑨ 周报基于当周流量汇总（Agent 增强，流量合计与种子一致）；⑩ Agent `save_memory` 写入记忆（审批通过、来源 agent）。所有用例数据为虚构，不含真实用户内容。
- **报告与退出码**：`src/lib/eval/report.ts` 生成 JSON（`summary`：总数/通过/失败/通过率/平均步数/总 token/成本（未定价计 null 与未定价调用数）/总耗时/平均耗时、`cases` 每项状态/耗时/步数/token/成本/失败断言/最终输出/观测摘要、`judge`）与 Markdown 摘要（总通过率、平均步数、token/成本、耗时、失败列表）；默认写入 `.tmp/eval-report.json` 与 `.tmp/eval-report.md`，`--out-dir` 可指定目录；报告只含虚构用例数据与脱敏输出，不含 API Key。任何用例失败时 CLI 进程退出码为 1，全部通过为 0；支持 `--case a,b`、`--tag <tag>` 筛选，无匹配用例视为失败（退出码 1）。
- **可选 LLM Judge**：`EVAL_JUDGE=1` 且模型环境变量有效时启用，复用 `generateObject` 对每个完成用例的最终输出按用例名称/描述评分（1–5 + 理由）；默认关闭；Judge 未配置/调用失败/输出畸形只记录 `status: "error"` 与脱敏中文原因，不写入确定性用例的 pass 判定，也不改变退出码。
- **测试计划**：Vitest 覆盖用例 schema 与加载（重复 id/非法 JSON 拒绝）、断言纯函数（通过/失败原因）、报告格式（JSON/Markdown 含通过率/失败列表）、运行器在临时库上跑构造的通过与失败用例并验证隔离、CLI 参数解析与退出码（全部通过 0、有失败 1、无匹配 1）、`--case`/`--tag` 筛选、Judge 关闭时跳过且失败不影响退出码；`npm run eval` 实跑 10 个 Golden Cases 全部通过。门禁 `typecheck`、`lint`、`build`、Vitest、`npm run eval` 通过（涉及页面/契约时再跑 Playwright）。

## 验收标准

- [x] `npm run eval` 可运行（使用临时 SQLite 文件与假提供方，不依赖网络/真实模型）；支持筛选用例（如 `--case` / `--tag`）与指定报告输出目录
- [x] 评测用例格式（`evals/cases/*.ts` 或 `*.json` + schema）：名称、描述、标签、初始数据（项目/偏好/记忆/规则）、用户输入/运行脚本（假模型回复与工具调用序列）、期望（最终运行状态、工具调用序列/包含/不包含、审批请求与决定、PromptPlan 包含项、记忆写入/检索 id、业务数据最终状态）、超时限制
- [x] 至少 8 个 Golden Cases 覆盖核心行为：
  1. 对话写作 → 采用母稿（Ask 模式审批通过）
  2. 生成 4 平台版本并校验结构化输出
  3. 写操作被拒绝后 Agent 不执行并结束
  4. Explore 模式拦截写工具
  5. Auto 模式写工具自动执行但不可逆/外部仍审批
  6. 记忆注入：中文短语命中相关记忆并进入 PromptPlan（含显式偏好优先）
  7. 技能注入与停用
  8. 周报生成数据正确性（基于流量汇总不编造）
  - 可增加畸形模型输出降级、预算/步数上限、非法项目 id 等用例
- [x] 运行器复用真实运行时/Worker 推进逻辑（不另写一套假循环），每个用例断言通过/失败原因；用例互相隔离
- [x] 报告：JSON（每用例状态、耗时、步数、token/成本、失败断言）与 Markdown 摘要（总通过率、平均步数、token/成本、耗时、失败列表）；报告默认写到 `.tmp/eval-report.json` 与 `.tmp/eval-report.md`（gitignore）
- [x] 可选 LLM Judge：通过 `EVAL_JUDGE=1` 与模型环境变量启用（对输出质量打分），默认关闭；Judge 失败/未配置不影响确定性用例退出码，结果单独记录
- [x] 有失败用例时进程退出码非零；全部通过时为零（测试覆盖）
- [x] 为评测脚本本身写测试：构造通过/失败用例运行并检查报告与退出码
- [x] `typecheck`、`lint`、`build`、Vitest、`npm run eval` 通过

## 技术说明

- 模块放 `src/lib/eval/`（runner、assertions、report、judge）与 `evals/cases/`；脚本入口 `scripts/run-eval.ts`（Node 24 运行 TS 或经 tsx——按现有工具链最小引入）。
- 复用票 10/11 的假模型脚本机制与运行时推进函数；测试用临时数据库与固定时钟（如需要）保证确定性。
- 报告不含 API Key 等敏感信息；用例数据为虚构，不含真实用户内容。
- CI 集成见票 20，可先提供 npm script。

## Comments
- 2026-12-26：路线调整，票号由 15 改为 17；依赖与引用同步更新。
- 2026-12-30：开发前决策写入 spec「评测框架（票 18 开发前确定）」与本票「实现决策」：JSON 用例 + Zod schema、`src/lib/eval/` 模块拆分、复用真实 createAgentRun/runWorkerOnce 与审批 API、逐用例独立临时 SQLite、固定推进时钟、10 个 Golden Cases、JSON/Markdown 报告与 `--case`/`--tag`/`--out-dir`、`EVAL_JUDGE=1` 可选 Judge 与退出码语义；先文档后实现。
- 2026-12-30：完成并验证。`src/lib/eval/` 落地 `schema.ts`（Zod 用例格式与默认值）、`cases.ts`（`evals/cases/*.json` 加载、排序、重复 id 拒绝、`caseIds`/`tags` 筛选）、`assertions.ts`（运行状态/错误类型、输出包含排除、工具调用序列/包含/不包含/状态、审批请求/状态、PromptPlan 内容/排除/顺序/注入记忆别名/技能/数据源工具、记忆创建与来源、母稿与平台版本、周报数量/生成方式/流量合计/叙述、风格偏好纯函数断言）、`runner.ts`（复用真实 `createAgentRun` + `runWorkerOnce` + `approveApproval`/`rejectApproval`；每用例独立临时 SQLite 与临时目录并在结束删除；固定基准时钟 2026-12-30T02:00:00.000Z 每次读取推进 10ms；`{{projectId}}` 占位替换；工具内部结构化生成复用 `FAKE_MODEL_SCRIPT=e2e-workbench`；结果输出与失败信息按环境敏感值及常见密钥格式脱敏后写入报告）、`report.ts`（JSON 摘要与 Markdown、通过率/平均步数/token/成本未定价语义/耗时/失败列表/未定价调用数）、`judge.ts`（仅 `EVAL_JUDGE=1` 时用 `generateObject` 评分，跳过/错误脱敏记录，不影响确定性判定与退出码）、`suite.ts`、`cli.ts`（`--case`、`--tag`、`--out-dir`，默认写 `.tmp/eval-report.{json,md}`，失败或无匹配退出码 1）、`index.ts`；`scripts/run-eval.ts` + `scripts/package.json`（ESM，解决 tsx 以 CJS 加载 ESM-only pi 包）与 `package.json` 的 `"eval": "tsx scripts/run-eval.ts"`。`evals/cases/` 落地 10 个虚构 Golden Cases：01 Ask 保存母稿审批通过（审批最终状态 `completed`）、02 生成四平台版本与结构化输出、03 拒绝写操作不执行、04 Explore 拦截写工具、05 Auto 写工具自动执行但 `update_style_preferences`（`alwaysRequiresApproval`）仍需审批、06 中文短语「小红书封面标题」命中记忆并注入 PromptPlan（显式偏好优先于学习记忆）、07 技能启用注入、08 技能停用不注入（断言系统提示不含 `## 已启用运营技能` 技能区块）、09 四平台当周流量种子（小红书 1200 + 公众号 300，抖音/视频号 0，合计 1500）周报生成与叙述校验、10 Agent `save_memory` 审批写入记忆来源 agent。新增测试 `src/lib/eval/{cases,assertions,report,runner,judge,cli}.test.ts` 共 25 个测试，覆盖 schema/加载/去重/筛选、断言通过与失败、报告格式与未定价成本、runner 隔离与脱敏、Judge 跳过/成功/失败脱敏、CLI 参数、`--case`/`--tag`、退出码 0/1、无匹配 1 与 Judge 失败不影响退出码。验证命令与结果（2026-12-30）：`npm run typecheck` 通过；`npm run lint` 通过（0 error/0 warning）；`npx vitest run` 94 文件 583 测试全部通过；`npm run build` 通过；`npm run eval` 10/10 通过（100%，18 次假模型调用均为未定价，报告生成于 `.tmp/`）；`npx playwright test` 32 项通过（2.5m，页面未改，回归确认）。已知限制：默认仅用确定性假提供方与临时 SQLite，不联网；记忆用例输入为可被 FTS/LIKE 命中的中文短语（当前检索按整条 query 匹配），工具内结构化生成复用离线 `e2e-workbench` 脚本；LLM Judge 真实调用需配置模型环境变量手动运行（默认关闭，自动化测试注入假运行时/未配置环境验证失败与退出码语义）；报告不含密钥，但未进行真实模型输出质量评估。未新增 schema/迁移/页面/API。
