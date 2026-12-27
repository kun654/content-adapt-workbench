# 07: 本地创作浏览器连接器（非 Agent，只读同步）

**What to build:** 不依赖模型或 Worker 的本地平台连接器：独立进程 `connector/` 用系统 Edge/Chrome 的持久化 profile 打开可见浏览器，用户手动登录 4 平台创作后台（每个平台一个账号、长期不切换）；连接器通过平台适配器只读自己账号的作品与数据，经带令牌的本机接口写入 `traffic_records` 与同步批次。不做自动提交/发布、批量互动、无头/云端浏览器、代理、指纹伪装或验证码绕过；CSV/演示数据降级为票 08 的兜底入口。

**Blocked by:** 06 发布日历、站内提醒、回执与内容库存

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`connector_pairing_codes`（一次性码哈希、过期时间、使用时间）、`connector_tokens`（令牌哈希、可撤销、最后使用时间）、`connector_sync_batches`（平台、`adapter_version`、状态 running/succeeded/failed/login_required、触发方式 manual/scheduled、开始/结束时间、记录数、error_kind、中文错误信息）；`traffic_records`（统计日期、平台、可选 `content_project_id`、外部作品标识/标题/链接、播放/阅读、点赞、评论、分享、粉丝变化等数值字段、`source` = `connector|csv|demo`、`batch_id`、原始 JSON、同步/导入时间）；索引满足按平台、日期、项目查询
- [x] 连接器进程：源码放 `connector/`，`npm run connector` 独立启动，不进入 Next 构建；用 Playwright（锁定版本）启动系统 Edge/Chrome 的持久化 profile（如 `data/connector-profile/`，不进 Git、不进数据导出包）；**可见窗口、非 headless**；只访问 4 个平台创作后台与工作台/本机地址
- [x] 配对与令牌：设置页 `/settings/connections` 生成一次性短时配对码（如 10 分钟）；连接器凭码换取访问令牌；工作台只存幂等哈希，可查看、撤销；未配对、过期或已撤销的令牌访问本机接口一律 401/403；连接器与工作台接口只监听 `127.0.0.1`；使用连接器时 Web 必须与连接器同机回环运行（本机 Node 进程，或 Linux 宿主 Compose 使用 `network_mode: host`；默认 bridge 网络的 Docker Compose 无法从容器访问宿主回环上的连接器）
- [x] 连接状态：设置页展示 4 平台卡片（未连接 / 已连接 / 需重新登录 / 连接器未运行）；每张卡片显示该平台适配器的 `adapterVersion` 与最后验证日期 `verifiedAt`（来自连接器状态接口）；点「打开登录」在连接器浏览器打开对应官方创作后台，由用户手动扫码/登录；每个平台只保存一个账号的登录态，不提供账号切换/多账号管理；登录态只留在连接器 profile，工作台不读取/导出 Cookie、不保存密码
- [x] 平台配置与选择器配置化：每个平台的登录检测、数据读取、官方 URL、允许域名、选择器/定位器、字段映射、页面结构标记与等待条件等静态配置集中在 `connector/adapters/<platform>/adapter.config.json`（或等价数据文件），由 `connector/adapters/common/` 的公共 schema 在启动/健康检查时校验；适配器代码只保留流程逻辑。简单的选择器变化只改配置不改代码；配置缺项或非法时给出明确错误并停止该平台，不进入数据提取
- [x] 适配器版本与验证时间：每个平台配置必须包含 `adapterVersion`（选择器、字段映射或流程行为变化时递增）与 `verifiedAt`（最近一次对真实页面实测核对的日期，`YYYY-MM-DD`）；`verifiedAt` 只在本机真实页面核对通过后手工更新，改夹具或配置不刷新它，未核对时不得自动刷新；同步批次记录 `adapter_version`，便于定位是哪个适配器版本产生的数据/错误
- [x] 数据同步：每个平台一个独立适配器，只读自己账号的作品与数据（作品标题/链接/发布时间、播放或阅读、点赞、评论、分享、可选收藏、粉丝变化）；适配器分层：`connector/adapters/<platform>/` 只放平台差异，公共逻辑（导航重试、等待、登录检测、错误分类、日期/数值归一化、结果校验）抽到 `connector/adapters/common/`；提供「立即同步」与低频定时同步（默认每日一次，可关闭；同平台串行，失败不做循环重试）；同步前检查登录态；不点发布、不点赞/评论/关注/私信、不改账号设置
- [x] 登录健康检查与错误分类：每次同步前先做登录/页面健康检查（区分未登录、验证码/风控提示、页面改版/选择器缺失、网络失败、解析失败），失败不进入数据提取；`connector_sync_batches.error_kind` 使用固定枚举（如 `login_required / captcha_or_risk / selector_missing / network / parse_error`）并附中文错误信息与对应平台；不自动保活刷新登录态、不循环重试
- [x] 保守失败处理：页面未加载完整、结构不匹配、解析结果异常或无法确认列表为空时，不得把空结果当成「账号没有作品」写入，不得覆盖或清零上次成功同步的数据；该批次标失败并记录 error_kind，工作台保留旧数据并提示原因
- [x] 同步落库：连接器把规范化批次回传工作台（带令牌的 ingest 接口）；工作台校验后同事务写 `connector_sync_batches` 与 `traffic_records`；同一平台 + 日期 + 外部作品/项目唯一键 upsert，重复同步不重复累加；能按回执链接/外部作品标识匹配 `content_project_id`，匹配不到时保留平台/标题/链接不丢数据；失败批次记录 error_kind 与中文错误信息
- [x] 降级与安全停止：连接器未运行 / 未配对 / 登录过期 / 页面改版（选择器缺失）/ 遇到验证码或风控提示时，给出明确中文错误并停止该平台，其他平台不受影响；工作台显示上次成功同步时间与失败原因，不编造数据；不自动重试、不绕过验证
- [x] 风险告知：首次启动连接器前展示明确提示（本地浏览器自动化、第三方方式可能被平台判定风险；只读同步 + 发布页预填，绝不提交，最终由用户亲手发布；不承诺不封号），覆盖票 09 预填；用户主动确认前不打开平台页面、不接受预填；确认状态只保存在连接器本地状态文件，不进入工作台数据库/导出；产品文案不使用「自动发布/一键分发/绝不封号」
- [x] 解耦约束：`connector/`、`src/lib/connector/`、`/api/connector/*` 不 import `src/lib/agent`、`src/lib/ai`、`pi-ai`、`pi-agent-core`；Playwright 不进入 Next 构建；本票不要求模型 Key 或 Worker，不创建 Agent 运行
- [x] 测试：
  - 四个平台的登录检测、数据提取与选择器缺失，用保存的 HTML/JSON 夹具测试（测试不访问真实平台）
  - 适配器健康检查与保守失败：未登录、验证码/风控提示、页面改版、网络失败、解析失败被正确分类并停止；空列表/结构不匹配不会写入空数据或覆盖已有数据；公共逻辑与平台差异分层清晰
  - 配置化与版本：`adapter.config.json` 缺项/非法 schema 启动时明确报错；夹具测试通过配置选择器运行（修改配置选择器即可切换目标，证明选择器未硬编码在流程代码中）；状态接口返回 `adapterVersion`/`verifiedAt`；同步批次落库 `adapter_version`
  - 配对码/令牌/ingest 契约测试：一次性使用、过期、未配对、撤销、错误令牌拒绝、重复 ingest 幂等
  - 风险确认：未确认时连接器不打开平台页面且拒绝预填；确认状态存本地、不进入数据库导出
  - 同步落库测试：同键重复 upsert 不累加、平台枚举限定 4 平台、项目匹配与未匹配记录保留、失败批次
  - 假连接器 HTTP 服务驱动 E2E：设置页配对并查看状态 → 触发同步 → 工作台出现 `traffic_records` 与批次 → 登录过期/失败显示中文提示；E2E 不启动真实浏览器、不联网
- [x] 启动与部署说明：本地 `npm run connector` 与系统浏览器要求；连接器只监听 `127.0.0.1`，使用连接器时 Web 需与连接器同机回环（本机 Node 运行 Web，或 Linux 宿主 Compose `network_mode: host`），默认 bridge 网络的 Docker Compose 下连接器不可用、回退 CSV/复制引导；连接器不在容器内，运行在带图形界面的本机，并说明 `WORKBENCH_URL` 配置；不承诺平台页面长期不变
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 目录：`connector/`（入口、浏览器启动、平台适配器、本机 API、配对/令牌客户端）；`connector/adapters/<platform>/`（四平台差异：登录检测、数据提取、流程代码与 `adapter.config.json`）；`connector/adapters/common/`（导航、等待、错误分类、归一化、结果校验、配置 schema 与加载）；`src/lib/connector/`（工作台侧 HTTP client、类型、ingest 校验）；`src/app/api/connector/` 与 `/settings/connections`。
- 平台配置与代码分离：官方 URL、允许域名、登录/作品列表/数据字段的选择器、字段映射、页面结构标记（锚点元素/URL 模式/页面标题特征）与超时等待放入 `adapter.config.json`；适配器代码只写流程与数据处理。读取/预填前先检查页面结构标记，不匹配按 `selector_missing`/页面改版处理。选择器变化优先只改配置；流程/交互变化改代码并递增 `adapterVersion`；`verifiedAt` 只在真实页面核对通过后手工更新，改夹具或配置不刷新它。
- 公共配置 schema 校验必填项与类型（`adapterVersion`、`verifiedAt`、平台白名单、URL 域名、选择器与字段映射）；缺失或非法时在连接器启动/健康检查阶段报错，不以默认值猜测。
- 浏览器启动：`playwright` 的 `launchPersistentContext(profileDir, { channel: "msedge" | "chrome", headless: false })` 或等价实现；单实例锁，避免同时启动两个连接器；profile 目录与数据库、上传目录同级存放但单独隔离。
- 适配器接口保持最小：`checkLogin(page)`、`openLogin(page)`、`fetchOwnMetrics(page)`、`platform` 标识与字段映射；只做导航、读取与等待，不调用平台写接口；禁止出现提交/发布按钮的点击逻辑。`checkLogin` 需区分登录态、验证码/风控提示与页面改版，供同步前健康检查统一使用。
- 平台适配器用确定性脚本，不调用模型；页面结构上线前需实测核对；可参考公开资料与公开 DOM 结构自行编写，不复制第三方项目代码。可借鉴麦田发布助手公开 README 中的适配器按平台拆分、登录健康检查与保守失败策略等设计思路；其插件仓库为 Apache-2.0 且源码停在旧版本，不复制代码、选择器或页面脚本。
- 定时同步用 `setInterval`/定时器实现，单平台串行；失败只在批次中记录，不无限重试；登录过期后停止定时任务，等用户在设置页重新登录后再恢复。
- 配对令牌只存哈希，连接器本地仅存令牌本身；ingest 校验平台白名单、数值类型、日期与批次幂等键，不信任连接器回传的任意字段。

## Comments
- 2026-12-26：新增。根据体验优先决策，用本地专用浏览器连接器替代原小红书 MV3 扩展方案；主数据入口由连接器同步承担，CSV/演示数据只作兜底。
- 2026-12-26：参考麦田发布助手公开设计，补充适配器公共层/平台层拆分、登录健康检查、错误分类枚举与保守失败处理（空列表/解析失败不写空数据、不覆盖旧数据）；不复制其代码。
- 2026-12-26：补充选择器配置化（`adapter.config.json` + 公共 schema）、页面结构标记校验、适配器 `adapterVersion`/`verifiedAt`、批次记录 `adapter_version` 与设置页展示。
- 2026-12-26：修订文档一致性：连接器同机回环部署约束；`verifiedAt` 仅在真实页面核对通过后更新；统一风险确认（覆盖只读同步与预填，状态存连接器本地，未确认不打开平台页面/不接受预填）。
- 2026-12-27：已完成。新增迁移 `drizzle/0004_known_absorbing_man.sql`（`connector_pairing_codes`、`connector_tokens`、`connector_sync_batches`、`traffic_records`）；工作台侧 `src/lib/connector/`（类型/连接状态派生、批次校验、配对码与令牌哈希、ingest 幂等/同键 upsert/项目匹配、HTTP client、回环校验）、`/api/connector/pair`、`/api/connector/ingest`、`src/app/actions/connector.ts`、`/settings/connections` 与 `src/components/connector/`（配对码、4 平台卡片、令牌撤销、批次与流量记录、失败原因与上次成功同步时间），`SiteHeader` 增加连接设置入口，`dev`/`start` 默认监听 `127.0.0.1`。连接器侧 `connector/`：Node 24 独立进程 `npm run connector`（风险确认交互/`--accept-risk`、配对参数/交互、单实例锁、本地状态文件）、系统 Edge/Chrome `launchPersistentContext({ headless: false })` 与顶层文档导航白名单、本地 HTTP API（`/status`、`/pair`、`/open-login`、`/sync`、受风险门禁的 `/prefill` 返回 501）、公共适配器层（配置 schema、导航重试、等待、登录健康检查、错误分类、归一化、结果校验）、4 平台 `adapter.config.json` 与保存的 HTML 夹具、同步编排、每日定时同步与同平台串行队列；文档 `docs/connector.md` 与 `.env.example`。实测验证通过：`npm run typecheck`、`npm run lint`、`npm run build`、Vitest 29 文件 146 测试、Playwright 12 测试（新增 `e2e/connector.spec.ts` + `e2e/fake-connector.mjs`，不启动真实浏览器、只访问回环）；CLI 冒烟验证未确认风险时非交互退出且不创建状态文件、`--accept-risk`/已确认状态可启动本地 API 并拒绝未配对同步与预填。**已知限制（如实说明）**：四个平台真实创作后台页面未能在此自动化环境中登录实测，`adapter.config.json` 中官方路径与选择器为初始配置、`adapterVersion` 为 `1.0.0`、`verifiedAt` 均为 `null`（设置页显示「未实测核对」）；首次在本机使用时需按 `docs/connector.md` 在真实页面核对后手工更新配置与 `verifiedAt`，不得伪造实测日期；平台页面可能随时改版，不承诺长期不变。真实的可见浏览器登录/只读同步流程仅通过 Playwright 路由拦截夹具与本机假连接器 E2E 验证，未对真实平台发起请求；预填为票 09 范围，本票仅完成风险门禁与占位接口。
- 2026-12-27：按代码审查修复：连接器本地 API 增加回环 Host/本机 Origin 校验（拒绝非本机网页与 DNS 重绑定，403）；`/status` 返回 `tokenId`，工作台据此识别已撤销令牌并把卡片切回未连接/提示重新配对（撤销后禁用同步）；`openLogin` 恢复此前因登录过期暂停的定时同步；连接器启动早退路径通过 `finally` 释放单实例锁；平台未提供的收藏/粉丝变化保存为 `null` 而非 0（迁移 `drizzle/0006_glossy_nico_minoru.sql`），界面显示 `—`；夹具测试优先使用 Playwright 自带无头 Chromium，未安装时回退系统 Edge。验证：Vitest 35 文件 181 测试、Playwright 15/15 通过。
