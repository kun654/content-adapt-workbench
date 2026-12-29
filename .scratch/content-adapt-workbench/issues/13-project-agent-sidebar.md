# 13: 项目页 Agent 侧边栏与流式对话写作

**What to build:** 在内容项目详情页右侧加入 Agent 侧边栏：用户可用对话让 Agent 写/改母稿，流式展示回复、工具调用步骤与审批卡片；可切换权限模式、停止运行、刷新/重连后恢复运行状态；通过受审批保护的 `save_master_draft` 工具一键把回复采用为母稿。

**Blocked by:** 12 权限模式与人工审批（HITL）

**Status:** 已完成

## 验收标准

- [x] 项目详情页桌面端为「主内容区 + 右侧 Agent 侧边栏」布局，手机端侧边栏可折叠/切换，无横向溢出
- [x] 侧边栏输入框提交后创建运行（带当前项目 id 与所选权限模式），SSE 流式展示文字增量、工具开始/结果摘要、运行完成/失败状态；发送中禁用重复提交
- [x] 新增 `save_master_draft` 工具（风险 `write`，仅能改当前运行上下文中的项目）：在 Ask 模式下触发审批卡片；批准后母稿标题/正文更新并在主内容区显示，拒绝后不修改；Explore 模式下被拒绝并给出提示
- [x] 审批卡片显示工具名、参数摘要（标题/正文预览）、批准与拒绝按钮、处理中与已处理状态
- [x] 可切换 Explore / Ask / Auto 模式（新运行生效）；可停止运行（取消后 pending 审批失效、状态为已取消/暂停且有明确提示）
- [x] 页面刷新或短暂断网后重新进入项目页，能看到当前/最近运行的状态、消息与待处理审批，并继续接收后续事件（基于 `Last-Event-ID` 或重新订阅）
- [x] 对话消息持久化并可回看（刷新后仍在）；「采用为母稿」也可由 Agent 在回复后调用工具触发，或用显式按钮发起同样的工具调用
- [x] Agent 失败/超时/模型未配置、Worker 未启动或不可用时，侧边栏显示明确中文错误/状态与重试入口，不破坏已有母稿，且项目页的非 Agent 功能区（平台版本、检查、日历、发布包等）不受影响
- [x] 解耦约束：非 Agent 页面与 Server Action 不 import `src/lib/agent`、`src/lib/ai`，不因 Worker 未运行或模型环境变量缺失而报错；现有 04–09 E2E 在不启动 Worker、不配置模型的环境下保持通过
- [x] 工具调用与审批均写入运行账本（供票 17 的 `/xray` 读取）
- [x] Playwright E2E（假模型脚本）：新建项目 → 对话生成母稿 → 采用为母稿（Ask 模式审批通过）→ 加入第二条消息 → 拒绝一次写入 → 刷新后消息仍在；Vitest 覆盖侧边栏/运行服务关键逻辑
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 侧边栏客户端组件消费 SSE；事件类型与载荷由票 11 定义，新增 `message.delta`、`message.completed`、`tool.started`、`tool.completed`、`tool.failed`、`approval.requested`、`approval.resolved`、`run.completed`、`run.failed`、`run.cancelled` 等。
- 假模型的 E2E 脚本通过测试专用机制（如环境变量指向的脚本/按输入关键词的确定性规则）提供可预测的回复与工具调用；不得让测试依赖真实模型。
- 对话消息表 `writing_messages`（或由运行事件投影）需包含项目、角色、内容、关联 run_id、创建时间，按项目归属。
- 布局保持现有中文视觉风格。
- 非 Agent 功能区的数据与操作直接走领域服务，侧边栏挂载/卸载不影响它们。

## 实现决策（2026-12-28 开发前确定）

**对话持久化与投影**

- 不新增 `writing_messages` 表；项目对话直接由现有运行账本 `agent_runs` + `agent_run_events` + `tool_calls`/`approvals` 投影（ticket 技术说明允许）。`agent_runs.project_id` 外键与级联保证项目归属；`message.user` 提供用户消息，`assistant.delta`/`assistant.message` 提供助手增量与完整消息，`tool.*`/`approval.*` 提供工具步骤与审批卡片；每条消息/步骤带 `run_id`、事件 `seq` 与时间。避免双写源，同时让 `/xray`（票 17）与侧边栏读同一份账本。
- 每个用户提交创建一个运行（`POST /api/runs`，带 `projectId`、`input`、`permissionMode`）；同一项目按运行创建时间顺序展示时间线。刷新/重连重新读取投影，再对最新未结束运行按 `lastEventSeq` 订阅 SSE；客户端 `EventSource` 自动重连沿用 `Last-Event-ID`，纯 reducer 按 `seq` 去重。事件名沿用票 11/12 已落库的 `assistant.delta`、`assistant.message`、`tool.started`、`tool.completed`、`approval.*`、`run.*` 等，不改名已有账本事件。

**服务端视图、健康状态与降级**

- 新增 `GET /api/projects/[projectId]/chat`（`src/app/api/projects/[projectId]/chat/route.ts`）：项目不存在 404；否则 `Cache-Control: no-store` 返回最近 50 个运行，每个运行含状态、权限模式、错误、消息、工具步骤、审批视图、`lastEventSeq`；审批状态以 DB `listApprovalsForRun`（含 effective expired）覆盖事件投影。响应另含公开模型摘要（`valid/error/providerLabel/modelName`，沿用 `getPublicModelConfig`，无 Key）与 Worker 可用性。
- 新增 `agent_workers` 心跳表（`id=owner`、`last_seen_at`、时间戳）：`src/worker.ts` 启动、轮询循环及运行期租约心跳时 `touch` 心跳；`runWorkerOnce` 增加可选 `onHeartbeat(now)` 回调供 Worker 传入；正常退出清理自身心跳。`getWorkerAvailability(db, {now, staleMs=30000})` 判断最近心跳是否在阈值内。无心跳/超过阈值时侧边栏显示「Worker 未启动或暂不可用，请先运行 npm run worker」+「重新检测」按钮并禁用提交；模型配置无效时优先显示中文配置错误 + 跳转 `/settings/model` 的链接 +「重新检测」。失败/超时运行的「重试」用原输入与原权限模式创建新运行，不覆盖失败记录。
- 扩展停止运行：`RUN_STATUS_TRANSITIONS.queued` 允许 `failed`，`cancelRun` 接受 `queued`（job 置 `done`、run `failed(error_kind="cancelled")`），使 Worker 不可用时排队的运行也能停止；pending 审批继续按票 12 取消。UI 把 `failed + error_kind=cancelled` 显示为「已停止」或「审批已过期」中文状态与原因。

**`save_master_draft` 与领域服务**

- 新增 `src/lib/agent/tools/save-master-draft.ts`，注册进默认工具注册表（`get_project_summary` 在前，保持既有测试/工具顺序）。`riskLevel: "write"`，参数 `{projectId, title, body}`：`projectId` 必须等于运行上下文项目，否则 `project_out_of_scope`；`title/body` 复用 `projectSchema` 的校验与限制（标题 1–100、正文 1–50000、trim）。执行调用新增的 `src/lib/projects/service.ts` 的 `updateProjectMasterDraft(projectId, {title, body})` 更新 `content_projects.title/body/updated_at`，不存在返回 `project_not_found`，成功返回 `{id,title,body,updatedAt}`。领域规则不复制到工具层。
- 采用为母稿的路径：Agent 在用户要求写/改母稿时调用 `save_master_draft`（PromptPlan 系统规则补充「写/改母稿必须调用该工具，未收到工具成功结果不得声称已保存」）；Ask 模式触发既有审批卡片，批准后更新母稿并在主内容区显示，拒绝后不修改并把拒绝结果返回 Agent；Explore 拒绝并给出中文提示；Auto 自动执行。不新增独立「采用」API；后续如需显式按钮复用同一工具调用与审批链路。
- 事件载荷小幅补充（向后兼容）：`tool.completed` 增加 `error_message`（失败/拒绝原因，供侧边栏步骤摘要与提示展示），其余字段/顺序不变；工具调用与审批仍完整落 `tool_calls`/`approvals`/事件账本。

**项目页与侧边栏 UI**

- 项目详情页（`src/app/projects/[id]/page.tsx`）加 `export const dynamic = "force-dynamic"`（Worker 在独立进程更新母稿后，`router.refresh()` 读到最新标题/正文）。页面本身不 import `src/lib/agent` 或 `src/lib/ai`；只挂载客户端组件 `src/components/agent/agent-sidebar.tsx`，客户端仅调用 HTTP API 并引用纯函数/类型 `src/lib/projects/chat-view.ts`（不引用 agent/ai 运行时）。非 Agent 卡片保持原有领域服务与结构。
- 桌面端布局：主内容区 `min-w-0 flex-1` + 右侧 Agent 侧边栏约 `390px` 粘性面板；手机端折叠为顶部切换按钮（默认收起，点击展开/收起），所有文本 `break-words`/`min-w-0`，无横向溢出。
- 侧边栏：消息时间线（用户/助手气泡、流式增量）、工具步骤摘要（开始/等待审批/已完成/被拒绝/失败/取消状态 + 中文摘要，`save_master_draft` 显示标题与正文预览）、审批卡片（工具名、风险级别、标题/正文预览、批准/拒绝按钮、处理中与已批准/已拒绝/已取消/已过期/结果不确定状态及原因）、权限模式选择（Explore/Ask/Auto，仅新运行生效）、停止运行、状态徽标、错误中文说明与重试。发送中/当前运行进行中禁用重复提交。审批操作成功后重新拉取项目对话状态并按最新 `lastEventSeq` 重新订阅，避免断线/竞态漏事件；收到 `tool.completed`（`save_master_draft` 成功）或审批完成事件时调用 `router.refresh()` 更新主内容区且保持侧边栏状态。
- 假模型 E2E 脚本：`lib/ai` 假运行时新增 `FakeModelOptions.respond`（持久响应工厂）与测试专用环境变量 `FAKE_MODEL_SCRIPT=e2e-writing`；由 `getModelRuntime` 在 `MODEL_PROVIDER=fake` 时启用确定性上下文规则：从 system prompt 读取当前项目 ID，用户要求写/改母稿时返回 `save_master_draft` 工具调用（支持 `标题：`/`正文：` 解析与修订默认文案），收到 toolResult 后区分成功/被拒绝/Explore 拒绝返回不同中文答复。未设置该变量时保持原 fake 行为。E2E spec 自身在 `beforeAll` 以子进程启动 `src/worker.ts`（同一 `DATABASE_PATH`、fake + `e2e-writing`、`WORKER_POLL_MS=150`，等待启动日志），`afterAll` 终止；Playwright 全局 webServer 仍只启动 Next 与假连接器，不启动 Worker，保证现有 04–09 E2E 在无 Worker 环境继续通过。

**测试计划**

- Vitest：`tools.test.ts` 覆盖 `save_master_draft` 更新项目、越权 `project_out_of_scope`、不存在、校验失败、默认注册表含新工具；新增 `chat-view.test.ts` 覆盖事件 reducer（delta/message/工具步骤/审批状态/去重）与状态标签/摘要；新增 `chat.test.ts` 覆盖对话投影、审批 DB 视图覆盖、`GET /api/projects/[projectId]/chat` 200/404、模型未配置与 Worker 心跳可用/过期、Ask 批准/拒绝/Explore/Auto 全链路（项目母稿变化、事件账本）；`worker-heartbeat.test.ts` 或并入覆盖 touch/remove/stale；`hitl.test.ts` 补 queued 取消；`runtime.test.ts` 覆盖 `FAKE_MODEL_SCRIPT=e2e-writing` 的工具调用与 toolResult 后续回复；更新 `state.test.ts` 允许 `queued->failed`。
- Playwright：`e2e/agent-sidebar.spec.ts` 用假模型脚本跑「新建项目 → 对话生成母稿 → Ask 审批通过更新主内容区 → 第二条消息 → 拒绝写入不改母稿 → 刷新后消息/已处理审批仍在」，并覆盖待审批刷新后继续批准/接收事件、Explore 拒绝提示、手机端折叠切换与无横向溢出；`projects/content/checks/calendar/publish-assist/connector/dashboard-report/model-settings` 现有 E2E 不变且无 Worker 通过。
- 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test`。

## Comments
- 2026-12-26：路线调整，票号由 07 改为 12；补充 Agent 未接入时的降级与解耦约束。
- 2026-12-28：开始票 13。按上述实现决策先更新文档：对话投影复用运行事件账本；新增 `GET /api/projects/[projectId]/chat`、Worker 心跳表、`save_master_draft` 工具与领域更新服务、项目页侧边栏布局/SSE 客户端、`FAKE_MODEL_SCRIPT=e2e-writing` 假模型脚本与 E2E Worker 子进程管理；随后实现并补齐测试与文档。
- 2026-12-28：票 13 完成并验证。实现对话投影（无 `writing_messages`）、`GET /api/projects/[projectId]/chat`、`agent_workers` 心跳与 Worker 可用性降级（迁移 `0010_nebulous_rocket_raccoon.sql`）、`save_master_draft` 与 `updateProjectMasterDraft`、项目页 `force-dynamic` + 桌面右侧/手机可折叠 `AgentSidebar`（SSE 续传/重连、事件 reducer、审批卡片、权限模式、停止/重试/重新检测）、`FAKE_MODEL_SCRIPT=e2e-writing` 假模型脚本与 `e2e/agent-sidebar.spec.ts` 自启 Worker 子进程。采用路径为 Agent 调用 `save_master_draft` + 既有审批，不另设独立「采用」按钮。验证结果：`npm run typecheck` 通过、`npm run lint` 通过、`npx vitest run` 61 个测试文件 342 个测试通过、`npm run build` 通过、`npx playwright test` 20 个 E2E 通过（现有 04–09 E2E 在无 Worker 全局 webServer 下保持通过）。
