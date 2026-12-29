# 19: 本地数据导出与清空

**What to build:** 设置页提供本地数据导出与清空全部数据（重置）；删除单个内容项目时一并清理其平台版本、素材文件、排期/回执、项目级记忆与运行记录；清空前提示先备份。单用户本地场景，不涉及登录账号。

**Blocked by:** 18 评测框架与 Golden Cases

**Status:** 已完成

## 验收标准

- [x] 设置页「数据」：可下载当前本地数据导出 JSON（个人内容项目与母稿、平台版本、素材元数据/清单、发布包、排期/回执、流量记录与连接器同步批次、周报、风格偏好、记忆条目与版本、运行/事件/工具调用/审批/用量、自定义技能、数据源配置；**不包含** API Key、模型密钥、连接器令牌/配对码哈希、连接器浏览器 profile、会话类密钥）
- [x] 「清空全部数据」：需输入确认文本（如「清空全部数据」）并二次确认，提示先执行 `npm run db:backup`；确认后在一个事务内清空全部业务/记忆/运行表与实际 FTS 索引，删除 `data/uploads/` 下全部文件，撤销所有连接器令牌与配对码；保留 schema 与迁移记录；连接器浏览器 profile（平台登录态）不纳入数据库导出与清空，提示用户可在连接器侧单独清除；操作后工作台为空、`/xray` 为空、偏好/记忆恢复默认
- [x] 删除单个内容项目时一并清理：平台版本、素材记录与对应上传文件、发布包、排期/回执、项目级记忆（含版本与 FTS）、项目相关运行（含事件、工具调用、审批、jobs、用量）与对话消息；全局记忆/偏好保留；不留下孤儿行或孤儿文件（通过外键级联 + service 文件清理实现并测试）
- [x] 导出与清空接口/action 校验请求来源与参数；清空操作不可通过 GET 触发；日志不记录正文与导出内容
- [x] 测试（临时 SQLite + 临时 uploads 目录）：
  - 导出内容包含已创建的项目/偏好/记忆/运行且不含密钥/令牌哈希
  - 清空后各业务表、FTS 表无残留，uploads 目录为空，已配对连接器令牌失效，再打开工作台为空状态
  - 删除单个项目后其关联版本/素材文件/运行无残留，其他项目与全局偏好仍在
- [x] Playwright E2E：设置页导出下载 → 创建的项目出现在导出 JSON → 清空全部数据（输入确认）→ 工作台为空状态；删除单个项目后其详情 404 且文件清理（可配合服务测试断言）
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/data/`（export、clear）；上传文件清理复用 `src/lib/assets/` 存储接口。
- 删除顺序：先在事务内删除数据库记录（外键级联），提交后再删除对应文件；文件删除失败记录错误并给出提示，不影响已删除的数据库隔离。
- 本项目单用户，无账号删除概念；清空全部数据就是本地重置。

## 实现决策（开发前先定，2026-12-30）

- **模块**：`src/lib/data/`：`export.ts`（`exportLocalData` 生成带 `format/version/exportedAt/data` 的 JSON）、`clear.ts`（`clearAllData` 单事务清空 37 张应用表 + `DELETE FROM memory_fts`，提交后 `clearUploadRoot` 清空并重建上传目录）、`projects.ts`（`deleteProjectData` 先 DB 事务后删项目上传目录）、`request.ts`（`isSameOriginRequest` 来源校验）、`validation.ts`（清空确认文本与二次确认 Zod schema）。修改 `src/lib/assets/storage.ts` 增加 `clearUploadRoot`（拒绝文件系统根）。
- **导出内容与脱敏**：导出覆盖项目/母稿、平台版本、素材元数据、发布包/核对清单、排期/回执、周报、复盘建议、流量与连接器同步批次、评论批次/评论/洞察、风格偏好、记忆条目与版本、运行/jobs/事件/工具调用/审批/用量、规则种子、技能与版本、研究赛道与灵感池、MCP 授权/调用记录/外置待执行任务。`data_sources` 只导出 `config: { transport, command, args, envKeys }`，不含 `env` 值；`lastError` 经 `redactMcpMessage` 脱敏；不导出 `connector_tokens`、`connector_pairing_codes`、`agent_workers`，不读取模型/搜索 API Key 环境变量，不触碰连接器浏览器 profile。导出响应 `Cache-Control: no-store`，不写日志。
- **清空行为**：清空覆盖全部 37 张应用表（含规则种子、内置/自定义技能、数据源配置、预留 accounts）与实际 FTS 索引；保留 schema 与 `__drizzle_migrations`；`connector_tokens`/`connector_pairing_codes` 直接删除令全部令牌失效；清空后不立即补种规则/内置技能，既有 `ensureRuleSeeds`/`ensureBuiltinSkills` 在下次访问时幂等补种；`style_preferences` 删除后由既有 `getStylePreferencesSync` 重建默认偏好。连接器浏览器 profile（`data/connector-profile/`）与连接器状态文件（`data/connector/state.json`）不纳入导出/清空，页面提示用户在连接器侧单独清除。文件清理失败只写通用日志并提示，不撤销数据库清空。
- **单项目删除**：`deleteProject(projectId)` 在事务内先按 `project_id` 查询项目级记忆 id 并删除对应 `memory_fts` 行，再删 `content_projects` 行（外键级联版本、素材元数据、发布包/核对清单、排期/回执、复盘建议、项目级记忆及版本、运行及 jobs/事件/工具调用/审批/用量/对话检查点）；`deleteProjectData` 在提交后调用 `deleteProjectAssets` 删文件，失败记录通用日志并返回提示，项目删除 action 跳回 `/workspace?cleanup=files_failed` 显示提示。全局偏好/记忆保留；`traffic_records`/`connector_comments`/`external_actions`/`inspiration_items` 通过 `SET NULL` 保留并解除项目关联。
- **请求与安全**：导出仅 `GET /api/data/export`；清空仅 Server Action（POST），无 GET 路由。来源校验要求 `Origin`/`Referer`/`Sec-Fetch-Site` 至少存在其一，`Sec-Fetch-Site` 仅允许 `same-origin`/`none`，`Origin`/`Referer` host 必须与 `Host`（及导出请求 origin）一致；清空 action 还必须收到 `confirmation=清空全部数据` 与 `secondConfirm=true`，否则返回中文错误。日志只记录通用事件/原因，不记录正文、记忆全文或导出内容。
- **界面**：`/settings/data` 在数据源状态之后、高级导入之前展示「本地数据导出与清空」区块（`DataManagementPanel`）：导出下载链接、`npm run db:backup` 备份提示、确认文本输入（精确等于「清空全部数据」）→ 二次确认→最终提交、连接器 profile 说明与成功/失败消息。
- **测试计划**：
  - Vitest（临时 SQLite + 临时 uploads）：导出包含项目/偏好/记忆/运行/数据源 `envKeys`，不包含 MCP env 密钥、连接器令牌哈希、配对码哈希；清空后全部应用表与 `memory_fts` 无残留、迁移记录仍在、uploads 目录为空、已配对令牌 `authenticateConnectorToken` 返回 null、重开数据库后工作台为空、默认偏好重建；删除单个项目后平台版本/素材记录与文件/项目级记忆及 FTS/版本/运行级联全部清理，其他项目与全局记忆/偏好保留；来源校验（缺失/跨站/错 host 拒绝，同源通过）、导出路由 403/200 与响应头、清空确认参数校验与无 GET 路由。
  - Playwright E2E（`e2e/zz-data-export-reset.spec.ts`，按文件名最后执行）：创建项目并上传素材→删除项目后详情 404、上传目录文件已清理；再创建项目并填偏好/运行或至少项目→设置页下载导出 JSON 校验含该项目；输入确认文本并二次确认清空→工作台空状态、`/xray` 空状态；390px 无横向溢出。

## Comments
- 2026-12-26：路线调整；本地数据导出/清空需覆盖全部业务与 Agent 表，保留在功能区之后、部署票之前。
- 2026-12-30：开始票 19 前先确定实现决策：`src/lib/data/` 导出/清空/单项目删除/来源校验模块、导出脱敏范围与排除表、37 表 + FTS 单事务清空及 uploads/令牌处理、单项目删除 FTS 与文件清理顺序、`/settings/data` 导出下载与二次确认清空界面、Vitest 与放最后的 Playwright 测试计划。
- 2026-12-30：完成票 19。新增 `src/lib/data/`（`export.ts`、`clear.ts`、`projects.ts`、`request.ts`、`validation.ts`）：导出 JSON 覆盖项目/版本/素材清单/发布/排期/回执/流量/连接器同步/评论与洞察/周报/复盘/偏好/记忆及版本/运行与审批/技能/数据源（`data_sources` 仅导出 `transport/command/args/envKeys`，`lastError` 脱敏；不导出 `connector_tokens`/`connector_pairing_codes`/`agent_workers` 与环境密钥）；`clearAllData` 单事务清空 37 张应用表与 `DELETE FROM memory_fts`，保留 schema 与迁移记录，删除连接器令牌/配对码使已配对令牌失效，提交后 `clearUploadRoot` 清空并重建上传目录（`src/lib/assets/storage.ts` 新增，拒绝文件系统根/工作区父目录）；`GET /api/data/export` 与 `clearAllDataAction` 校验来源（`Origin`/`Referer`/`Sec-Fetch-Site` 至少一项且 host 匹配，兼容 Next 将 `request.url` 主机归一到 localhost），清空仅 Server Action POST 且校验确认文本「清空全部数据」+ `secondConfirm=true`，日志仅记录通用事件；`deleteProject` 事务内清理项目级记忆 `memory_fts` 并靠外键清理版本/素材记录/发布包/排期/回执/复盘/运行与对话检查点，`deleteProjectData` 提交后删项目上传目录，失败记录通用日志并在 `/workspace?cleanup=files_failed` 提示；`/settings/data` 新增可见的「本地数据导出与清空」区块（下载链接、`npm run db:backup` 提示、确认文本 + 二次确认、连接器 profile 说明与结果消息）；`workspace` 空态/`/xray` 空态与偏好默认重建。测试：`src/lib/data/data.test.ts`（7 个测试）、`src/components/data/data-management-panel.tsx`、`e2e/zz-data-export-reset.spec.ts`（按文件名排在最后执行，避免清空共享 E2E 库影响其他 spec）。验证：typecheck/lint 通过，Vitest 95 文件 590 测试通过，build 通过，`npm run eval` 10/10 通过，Playwright 35 E2E 通过；无新迁移、无新环境变量。已知限制：连接器浏览器 profile 与连接器本地 state 不纳入导出/清空，需在连接器侧单独清除；清空后规则种子/内置技能在下次访问时由既有 ensure 机制幂等补种，偏好行在下次读取时重建默认值。
