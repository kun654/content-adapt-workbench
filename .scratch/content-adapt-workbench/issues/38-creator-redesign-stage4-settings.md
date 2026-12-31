# 38: 原型落地阶段 4（设置中心六分区 + 同步/MCP/技能/模型真实持久化）

**What to build:** 按原型 A `#settings` 与 `shots/full-settings-*.png` 完整实现设置中心六分区：AI 助手 `/settings/model`、平台与同步 `/settings/connections`、MCP 服务 `/settings/data-sources`、技能 `/settings/skills`、数据与导入 `/settings/data`、开发者选项 `/settings/developer`。同步时间、MCP、技能、模型配置需真实持久化与后端接口，不能只做静态 UI。

**Blocked by:** 票 37（阶段 3）已完成

**Status:** 已完成

## 验收标准

- [x] 设置外壳：`/settings` 重定向 `/settings/model`，页头 `h1 设置`，左侧六项导航（AI 助手 / 平台与同步 / MCP 服务 / 技能 / 数据与导入 / 开发者选项）可用且 aria-current 正确；移动端导航可横向滚动，各页 390px 无横向滚动；既有 `/settings/memory` 保留并从开发者选项进入。
- [x] 模型配置真实持久化：提供方（演示模型 / OpenAI 兼容 / DeepSeek / Anthropic）、模型名、Base URL、API Key 保存到 `model_settings`，API Key 只写不读、不回显、导出不含；留空保持原 Key；页面/会话模型摘要与 Worker/`generateObject` 运行时优先使用数据库配置（无记录回退环境变量）；测试连接真实调用并提供脱敏结果；执行模式 seg3 与助手偏好（生成前先给要点 / 自动关联当前作品 / 发布前始终确认——强制开启）持久化。
- [x] 同步时间真实持久化与后端：`workbench_settings` 保存 mode（每天定时/间隔同步/仅手动）、时间点（去重排序、至少 1 个）、间隔 1–24 小时、同步内容（至少 1 项）；`GET/PUT /api/settings` 返回安全设置并同源校验更新；Asia/Shanghai 下一次同步展示正确；连接器调度器读取数据库同步设置；平台行启用开关继续映射既有禁用能力并保留配对/令牌/同步批次/流量记录/立即同步/打开登录等既有功能。
- [x] MCP 服务：卡片列表（名称、transport、工具数、状态、描述、命令、env 键名提示、启用开关、测试连接/编辑/删除）+ 添加/编辑弹窗；`data_sources.description` 持久化；`deleteDataSource` 级联清理；仍仅支持 stdio 且 env 值不回显；保留工具授权、待执行任务人工确认/拒绝等安全流程。
- [x] 技能：卡片列表 + 全部/内置/自定义筛选计数 + 启用开关 + 新建/查看/编辑/复制为自定义/删除弹窗 + 导入 `.md` 技能文件；`skills.trigger_text` 持久化；内置只读可复制、自定义可编辑/删除；版本历史、CAS 冲突、PromptPlan 注入既有能力不回退。
- [x] 数据与导入：导出范围 chips 持久化并真实过滤导出内容（默认兼容既有 format/version 契约），导出不含模型 API Key/MCP env/令牌；CSV 导入预览/映射/批次与演示数据保留；自动备份开关持久化且文案诚实；清空全部数据沿用同源校验、确认文本 + 模态二次确认且不可 GET 触发。
- [x] 开发者选项：展示安全的本地数据位置说明、连接器实时状态、助手后台 Worker 心跳状态、真实应用版本；打开日志说明、复制脱敏诊断信息（不含密钥/敏感路径）、重置演示数据（仅开发模式演示空间）。
- [x] 边界：不引入新依赖；不改发布安全边界（不自动发布、连接器只预填、写入类 MCP 仍只创建待确认任务）；演示数据仅开发模式演示空间；既有非设置功能不回退。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过；更新受影响 E2E 并新增设置中心 E2E。

## 技术说明与边界

- 增量迁移 `0019_stage4_settings.sql`：`workbench_settings`（单行默认值）、`model_settings`（单行）、`data_sources.description`、`skills.trigger_text`。
- 领域服务：`src/lib/settings/`（workbench-settings、sync-settings、model-settings）纯函数 + DB 服务 + 单测；MCP 扩展 description/删除；技能扩展 trigger/复制/删除/导入；`src/app/actions/settings.ts` 与 `/api/settings` route handler；模型配置运行时解析 `resolveModelEnv(db)` 并在 Worker/生成/会话摘要处使用，保留无 DB 记录时的环境变量回退。
- 清空数据表列表加入 `workbench_settings`、`model_settings`；导出加入脱敏设置/同步字段，不导出 `model_settings.apiKey`。
- 测试计划：新增 `src/lib/settings/*.test.ts`、`src/app/api/settings/settings-route.test.ts`（或等价 route 测试）；扩展 MCP/技能/导出/清空相关 Vitest；新增 `e2e/settings-redesign.spec.ts`，更新 `model-settings`、`ui-shell`、`skills-data-sources`、`zz-data-export-reset`、`connector`、`dashboard-report` 等设置相关断言。

## Comments
- 2026-12-31：记录阶段 4 范围、实现决策与安全边界（先文档后代码）：新增 `workbench_settings`/`model_settings` 单行表与 `data_sources.description`、`skills.trigger_text` 增量迁移；模型 Key 只写不读、导出不含；同步时间接入连接器调度器；MCP 仅 stdio 且删除级联；技能支持导入 `.md`/复制/删除；清空仍走同源校验 + 二次确认模态；开发者选项仅展示脱敏状态。
- 2026-12-31：阶段 4 完成并验证。设置六分区（AI 助手/平台与同步/MCP 服务/技能/数据与导入/开发者选项）按原型 A 落地；迁移 `0019_stage4_settings.sql`（`workbench_settings`、`model_settings`、`data_sources.description`、`skills.trigger_text`）；模型配置 DB 优先并支持 Anthropic Messages 提供方，Key 只写不读且不回显/不导出；`GET/PUT /api/settings` 同源校验与安全响应；连接器调度器经带令牌的 `GET /api/connector/schedule` 读取同步设置并按 Asia/Shanghai 判断 daily/interval/manual 到期（连接器不直接访问数据库，边界测试通过）；MCP 卡片/弹窗/描述/启用/删除级联；技能卡片/筛选/查看内置/编辑/复制为自定义/删除/导入 `.md`/触发条件，版本历史与 PromptPlan 注入保留；数据页导出范围 chips/自动备份偏好（文案如实说明未内置定时快照）/清空模态二次确认；开发者选项实时状态、日志说明、脱敏诊断与仅开发演示空间可用的重置演示数据。验证门禁全部通过：typecheck、lint（0 error/0 warning）、Vitest 109 文件 661 测试、`NEXT_DIST_DIR=.next-build npm run build`、Playwright 59 项（含新增 `e2e/settings-redesign.spec.ts` 7 项与受影响设置/技能/MCP/连接器/数据导出 E2E 更新）。未自动 commit。
