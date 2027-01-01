# 39: 浏览器扩展真实自动发布（零构建 MV3 扩展 + 发布任务队列）

**What to build:** 在工作台内嵌一套自建零构建 MV3 浏览器扩展及服务端发布任务队列：用户只需在 Chrome/Edge 加载 `extension/` 并登录平台账号（开箱即用，无配对码/无手动配置）；扩展在安装、启动及定时唤醒时自动探测本机工作台并通过 `POST /api/extension/connect` 自动连接换取设备令牌，用户在工作台看到的只有设备是否在线和平台登录状态。工作台可将内容项目按平台下发到扩展；扩展复用用户浏览器已登录会话打开官方发布页，上传图片/视频并填写标题、正文、标签、简介等字段，默认「填好停在发布前」（`fill`），用户显式选择或排期开启时自动点击发布（`publish`）；支持发布结果/失败/需人工/结果不确定状态回报与回执、排期到点自动入队、重试/取消/手动确认，并更新工作台 UI 与文档。

**Blocked by:** 无（票 04–38 已完成，本票 2027-01-01 自主立项）

**Status:** 已完成

## 验收标准

- [x] 设置页「平台与同步」新增浏览器扩展区：**无需配对码**，展示已连接设备/在线状态/最近心跳/版本、撤销设备、安装与权限说明、4 平台媒体能力与「真实页面未实测」提示；新增 `/api/extension/*` 自动连接/轮询/事件/结果/素材接口，自动连接仅本机回环 + `X-Workbench-Extension-Client: 1` 请求头并拒绝非扩展 Origin，令牌仅存哈希，素材下载仅允许任务所属项目。
- [x] 增量迁移 `0020_browser_extension.sql` 新增扩展设备、发布任务表（配对码表已移除，`0021` 迁移删除遗留 `extension_pairing_codes` 表）；清空数据表清单与导出/测试同步更新。
- [x] 发布任务服务：校验平台/媒体类型/平台版本内容/硬限制与合规，同一作品同一平台只允许一个活跃任务；支持 `fill`/`publish`（公众号禁止 `publish` 自动提交）；任务状态机 `queued → running → filled | needs_user | published | submission_unknown | failed | cancelled`；领取互斥、心跳/租约超时回收（提交后超时保守 `submission_unknown` 不自动重试）；成功写入 `source=extension` 回执并更新作品状态；非成功不写回执。
- [x] 排期到点自动发布改为真实入队：`runDueAutomation` 对已到期且 `autoPublish` 的排期按平台幂等创建 `publish` 任务，不写伪造本地发布回执；作品页扩展面板可按平台立即「填好待确认」/「自动发布」、取消排队、重试失败、对不确定结果确认未发布后重试、对已填好/需人工任务手动标记已发布；面板轮询刷新状态。
- [x] 新建向导与排期表单/自动化面板/发布辅助文案与新语义一致：立即发布 = 入队等待扩展执行；到点自动发布 = 需浏览器扩展连接；连接器预填继续作为只填不发布的备用方式。
- [x] 扩展源码 `extension/`：零构建、无新 npm 依赖，MV3，权限仅 4 平台域名 + 本机工作台；`manifest.json`、`shared.js`（纯逻辑可单测）、`adapters.js`（4 平台配置：小红书图片/视频、抖音图片/视频、视频号仅视频、公众号仅图文且只填不自动提交，均 `verifiedAt: null`）、`background.js`（自动连接本机工作台/断线重试/审批撤销态/长轮询/领取/分段传素材/事件回报/结果回报/ alarms 唤醒）、`content.js`（通用 DOM 引擎：登录与风控检测、文件注入 DataTransfer、标题/正文/标签写入与校验、上传等待、显式发布点击与成功/不确定判定）、`popup.html/css/js`（连接状态、自动重连、平台登录入口、最近任务/断开）。
- [x] 测试：新增扩展纯逻辑与工作台任务服务/路由/自动连接/排期入队单测，更新受影响旧测试（automation/immediate/data/export）；新增 E2E 用假扩展 HTTP 客户端走通 自动连接→项目页入队→领取→回报→回执/状态，以及取消/需人工手动确认；不联网、不访问真实平台。
- [x] 文档：更新 spec、`docs/extension.md`（安装/使用/隐私/限制/适配维护）、`docs/architecture.md`、`docs/connector.md`、README 功能清单、`docs/status.md`。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- 扩展为开发者模式加载，不上架商店、不自动更新分发；不依赖 Python sidecar/social-auto-upload/MultiPost；页面结构改版通过 `adapters.js` 配置修复，失败时保守停下交给用户，不做风控绕过。
- 不保存平台密码/Cookie 到工作台；扩展使用浏览器自身登录态。
- 默认填好停在发布前；自动点击发布必须用户显式选择或排期显式开启；公众号只填不自动提交（管理员扫码由用户自己完成）。

## Comments
- 2027-01-01：立项并记录范围、实现决策与安全边界（先文档后代码）：采用自建零构建 MV3 扩展 + SQLite 任务队列 + 长轮询，替代原连接器扩展和 Python sidecar 路线；默认 fill，显式 publish，公众号只填；供应商/平台适配配置化并标注未实测。
- 2027-01-01：按用户反馈移除配对码，改为开箱即用自动连接：扩展安装/启动/定时唤醒自动探测本机工作台并调用 `POST /api/extension/connect` 注册设备；该接口回环限制 + 必须携带 `X-Workbench-Extension-Client: 1` + 拒绝非 `chrome-extension://` 的 Origin，防网页 CSRF；移除设置页生成配对码 UI/action 与 `/api/extension/pair`、`extension_pairing_codes` 表（迁移 `0021` 删除遗留表）。撤销设备后扩展收到 401 会进入断开态并停止自动重连，需用户在扩展弹窗显式点击「重新连接」；扩展弹窗仅保留连接状态与平台登录入口。
- 2027-01-01：自动连接改造完成并重跑全部门禁：typecheck、lint（0 error/0 warning）、Vitest 110 文件 671 测试、build、Playwright 62 项全部通过；`docs/extension.md`、`docs/architecture.md`、`docs/connector.md`、`README.md`、`docs/status.md`、`spec.md` 已同步「无需配对码，自动连接；撤销后需显式重连」。自动化 E2E 仍使用假扩展 HTTP 客户端，不加载真实扩展、不访问真实平台；真实浏览器加载/平台页面冒烟待用户手动验证。
