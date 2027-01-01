# 本地创作浏览器连接器

本地创作浏览器连接器（`connector/`，票 07/09/23）是一个**可选、独立、非 Agent** 的本机进程：用 Playwright 驱动系统 Edge/Chrome 的持久化 profile 打开可见浏览器，由用户手动登录 4 个平台创作后台（小红书、公众号、抖音、视频号），完成三件事：

1. 只读同步自己账号的作品与数据，经带令牌的本机接口写入工作台的 `traffic_records` 与 `connector_sync_batches`（票 07）。
2. 在工作台用户点击「打开发布页并预填」时，打开对应官方发布页按字段白名单预填并上传素材；在用户点击「检测发布结果」时，读取作品列表按唯一匹配写回回执与链接（票 09）。
3. 只读同步自己账号创作后台可见的作品评论，经独立批次接口写入工作台的 `connector_comments` 与 `connector_comment_batches`，供 `/comments` 展示确定性评论洞察并人工转为灵感（票 23）。

- 不需要模型 Key，不启动 Worker，不创建 Agent 运行。
- 连接器不进入 Next 构建；`src/` 不引用 Playwright。
- 连接器**不会替你提交或发布内容**：预填只调用字段填充与文件输入，绝不点击发布/提交/确认按钮、不触发回车提交、不调用平台发布接口；不点赞、不评论、不关注、不私信，不改账号设置。评论只读同步同样只读取自己账号创作后台可见的评论，不做自动回复、点赞、私信或评论删除，不抓取他人账号/公开页面评论，不做批量互动。
- 不承诺平台页面结构长期不变；适配器选择器失效时需更新配置并在真实页面核对后手工更新 `verifiedAt`。
- **与浏览器扩展发布的分工（票 39）**：连接器继续只做只读同步、发布页预填与回执检测，预填仍然绝不点击发布；真正由浏览器点击平台发布的通道是独立自建 MV3 扩展（`extension/` + 工作台 `/api/extension/*` + `publish_jobs` 队列），默认只填好停在发布前，显式选择/排期开启才发布，公众号只填不自动提交；见 `docs/extension.md`。两条通道互不调用，连接器预填作为只填不发布的备用方式保留。

## 1. 环境要求

- Node.js 24（与工作台相同）。
- 带图形界面的本机（Windows / macOS / Linux 桌面）；连接器启动的是**可见窗口、非 headless** 浏览器。
- 已安装 Microsoft Edge（默认 `channel: "msedge"`）或 Google Chrome（设置 `CONNECTOR_BROWSER_CHANNEL=chrome`）。
- 工作台需与连接器在同一台机器的回环地址上运行：
  - 本机 Node 运行工作台：`http://127.0.0.1:3000`（`npm run dev` / `npm run start` 默认只监听 `127.0.0.1`）。
  - Linux 宿主 Docker Compose 必须使用 `network_mode: host` 才能访问宿主回环上的连接器；默认 bridge 网络的 Compose 容器无法访问宿主 127.0.0.1，连接器不可用，请回退 CSV 导入/复制引导（票 08 接入兜底入口）。
  - **连接器不放进 Docker 容器/镜像**：它需要带图形界面的本机和系统浏览器，必须在宿主机上运行；生产 `Dockerfile` 与 `compose.yaml` 不复制、不启动 `connector/`。
  - Linux host 网络模式下容器会监听宿主网络，请自行用防火墙/仅受信网络限制访问，或在无需连接器时使用默认 bridge 网络加 CSV/复制引导兜底。

## 2. 启动步骤

1. 启动工作台（默认监听 `127.0.0.1:3000`）：

   ```bash
   npm run dev
   ```

2. 在另一个本机终端启动连接器：

   ```bash
   npm run connector
   ```

   首次运行会打印风险告知并停在确认输入。只有输入「确认」或显式传入 `--accept-risk` 才会把确认状态写入连接器本地状态文件 `data/connector/state.json`；未确认时不会打开任何平台页面、不会启动本地 API，也不会接受预填/回执检测。非交互环境（无 TTY）未确认风险时连接器直接退出。

3. 在设置页 `/settings/connections` 点「生成配对码」，得到 10 分钟内有效的一次性配对码（8 位十六进制，只保存哈希）。
4. 在连接器终端输入配对码（或在终端交互提示中粘贴）；也可以在生成配对码后停止连接器并执行：

   ```bash
   npm run connector -- --pair <配对码>
   ```

   配对完成后，令牌只保存在连接器本地状态文件，工作台只保存令牌哈希（设置页显示指纹，可撤销）。撤销令牌后，连接器必须重新配对才能继续回传数据、执行预填或回写回执。

5. 在设置页点击某平台的「打开登录」，连接器会在本机启动可见浏览器并打开对应官方创作后台；由你手动扫码/登录。每个平台只保留一个账号的登录态，不提供账号切换/多账号管理。
6. 登录完成后点击该平台的「立即同步」。也可以在连接器启动前设置 `CONNECTOR_SCHEDULED_SYNC=off` 关闭低频定时同步（默认每日一次）。评论同步不使用定时同步，需在 `/comments` 页面对某平台点击「同步评论」（只读、手动触发）。

按 `Ctrl+C` 停止连接器；连接器会关闭浏览器与本地 API 并释放单实例锁。

## 3. 风险告知与安全边界

首次启动连接器时展示的告知覆盖只读同步与发布页预填：

- 通过本地浏览器持久化 profile 访问平台创作后台属于本地浏览器自动化，第三方自动化方式可能被平台判定为风险，可能导致账号受限；本工具不承诺不封号。
- 连接器只做只读同步（作品/流量数据与评论）与发布页预填；连接器不会替你提交或发布内容，最终由你在浏览器中亲手发布；评论同步不允许回复、点赞、私信、删除或批量互动。
- 不绕过验证码/风控，不自动保活刷新登录态，不使用代理或指纹伪装，不做无头/云端浏览器。
- 浏览器只允许顶层文档导航到 4 个平台官方后台域名与工作台/本机回环地址；网络请求中的子资源（图片、样式、脚本）不做阻断，避免破坏真实页面加载。
- 登录态仅保存在连接器 profile（默认 `data/connector-profile/`）；工作台不读取或导出 Cookie，也不保存平台密码。风险确认状态和访问令牌只保存在 `data/connector/state.json`，不进入工作台数据库、备份、数据导出包或「清空全部数据」操作；如需备份/清除登录态，请在连接器侧单独处理（如停止连接器后复制或删除 profile 目录）。
- 连接器自身文案不宣称「自动发布 / 一键分发 / 绝不封号」：连接器只做只读同步与预填，绝不点击发布；工作台中「自动发布」仅指用户显式选择后由 `extension/` 浏览器扩展执行的任务（见 `docs/extension.md`）。

## 4. 配对、状态与同步流程

- **配对码**：`/settings/connections` 生成，默认 10 分钟过期、一次性使用；CPU 侧只保存 SHA-256 哈希。
- **访问令牌**：`wbct_` 前缀随机令牌，只保存哈希、可撤销、记录最后使用时间；配对/ingest/回执接口校验令牌，缺失、无效或已撤销返回 401。
- **本机回环**：连接器本地 API 只监听 `127.0.0.1:17890`（可用 `CONNECTOR_PORT` 覆盖），且拒绝非回环 Host 或非本机 Origin 的请求（返回 403），防止 DNS 重绑定页面驱动本地 API；工作台连接器 API 拒绝非本机回环 Host（返回 403）。
- **连接状态**（设置页 4 平台卡片）：连接器未运行 / 未连接 / 已连接 / 需重新登录；每张卡片展示适配器 `adapterVersion`、`verifiedAt`、上次成功同步时间、最近失败原因，并提供「打开登录」与「立即同步」。连接器状态携带 `tokenId`，工作台据此核对令牌是否已撤销；已撤销的令牌显示为未连接并提示重新配对。
- **错误分类**：`login_required`（登录过期）、`captcha_or_risk`（验证码/风控）、`selector_missing`（页面改版/选择器缺失）、`network`（网络失败）、`parse_error`（解析失败）。
- **保守失败**：未登录、验证码/风控、页面改版、网络失败、解析异常或无法确认列表为空时，该平台批次标失败并记录 `error_kind` 与中文原因，不进入或中止数据提取，**不写入空数据、不清零或覆盖上次成功同步的数据**。只有明确出现空状态标记时才写入「成功、0 条记录」的批次。
- **空列表**：页面没有作品列表且没有空状态标记时判为 `parse_error` 失败，不当作「账号没有作品」。
- **定时同步**：默认每日一次，`setInterval` 实现；同平台串行（手动同步与定时同步共用同平台串行队列），失败不做循环重试。某平台出现 `login_required` 后跳过该平台的后续定时同步，其他平台不受影响；用户在设置页点击「打开登录」重新登录后自动恢复，手动同步成功也会恢复。
- **缺失指标**：平台未提供收藏或粉丝变化时，对应字段保存为 `null`（不伪装成 0），界面显示 `—`；汇总计算时粉丝变化按已知记录累加。
- **同步落库**：连接器回传批次到工作台 `/api/connector/ingest`，工作台校验后在同一事务写 `connector_sync_batches` 与 `traffic_records`；按「平台 + 统计日期 + 项目/外部作品/链接/标题唯一键」upsert（项目优先，使同一项目的连接器同步与 CSV 导入落到同一键），重复同步替换数值不累加；`batchId` 幂等；能按回执链接或外部作品标识匹配 `content_project_id`，匹配不到时保留平台/标题/链接；批次记录 `adapter_version`。
- **降级**：连接器未运行 / 未配对 / 令牌撤销 / 登录过期 / 页面改版时显示明确中文错误；不编造数据，不自动重试或绕过验证。
- **评论只读同步（票 23）**：工作台 `/comments` 页面（数据菜单）选择平台后调用连接器本地 API `POST /sync-comments`（受风险确认、配对/令牌与回环校验保护，`trigger` 默认 `manual`）；连接器打开该平台配置的评论管理页，依次确认风控/登录/页面结构/评论列表或空态，仅沿 `nextPage` 链接在同一允许域名内只读翻页，并受 `maxPages=2`、`maxComments=100`、URL 循环保护与不再继续翻页限制，不做无限抓取。任何无法确认的情况（含既无评论列表也无明确空态）都按保守失败处理：丢弃本次已解析数据，不发送部分结果。
  - 成功批次由连接器带 Bearer 令牌回传工作台 `POST /api/connector/comments`，工作台在同一事务写入 `connector_comment_batches` 与 `connector_comments`（`comment_key=platform:commentId` 唯一，重复批次/重复评论 upsert 不重复累积，保留旧评论）；批次 `batchId` 幂等，失败批次不改动已有评论。评论只保存最小字段（平台、作品外部 ID/标题、评论 ID、作者昵称、正文、可空点赞/回复数、可空评论时间、可选关联项目）。
  - 评论同步不与流量批次混用，不写入 `connector_sync_batches`/`traffic_records`；不通知每日定时调度器，不做自动重试。同步成功后 `/comments` 自动按确定性规则 `rules-v1` 保存评论洞察快照（高频问题、反对意见、用户需求、可转选题），也可手动重新生成；洞察可人工一键转为灵感池条目（`sourceType=comment_insight`，重复转换被拒绝）。
  - 关联项目：按「平台 + 作品外部 ID」复用 `publish_receipts` 的唯一匹配，歧义或无匹配时不关联，不猜测。

## 5. 发布辅助 B：发布页预填与回执检测（票 09）

项目详情页「发布辅助」区对每个已初始化的平台版本提供两种方式：

- **发布辅助 A（兜底，不依赖连接器）**：配置化「去发布」链接（发布页 URL 缺失/非法时回退平台主页）、按字段顺序逐项复制与「已复制」勾选、发布前核对清单；勾选状态按项目 + 平台保存在 `publish_checklists` 表，可重置。
- **发布辅助 B（连接器）**：预填与发布后检测。未运行/未确认风险/未配对/令牌已撤销/预填失败时，工作台给出中文原因并回退辅助 A，辅助 A 始终可用。

### 5.1 预填使用流程

1. 在项目详情页确认平台版本、选定标题、正文、标签、简介、封面文案与素材已保存。
2. 点击「打开发布页并预填」。工作台先做前置校验（复用票 05 规则，不重复实现）：
   - 规格硬上限超限（如标题/正文超出平台硬上限）；
   - 合规命中 `riskLevel=high` 或 `category=contact`（广告法极限词、违禁内容、站外联系方式）；
   - 必填字段（选定标题、正文/口播稿）为空。
   存在任一硬错误时**不发预填请求**，直接显示中文原因并回退辅助 A。软建议/提醒类合规项不阻止预填。
3. 工作台检查连接器状态：未运行、未确认风险告知、未配对、令牌已撤销/失效都会阻止预填并提示原因，不打开任何浏览器页面。
4. 校验通过后，工作台调用连接器 `POST /prefill`。工作台按钮显示请求级进行中状态「预填中，请在连接器浏览器查看进度」，直到连接器返回；连接器在可见浏览器中打开配置的官方发布页（若当前页已是该发布页则沿用）。
5. 连接器按配置依次执行：
   - 校验请求与字段/标签/素材数量长度上限；素材路径必须是上传根目录内的相对路径、真实存在且非符号链接（默认上传根 `data/uploads`，可用 `CONNECTOR_UPLOAD_DIR` 对齐工作台 `UPLOAD_DIR`）；
   - 校验页面处于登录态（未登录返回 `login_required`，遇验证码/风控返回 `captcha_or_risk`，均停止且不写入）；
   - 校验页面结构锚点（URL 模式/标题关键词/锚点选择器），不匹配按页面改版报错，不猜测字段位置；
   - 逐字段读取当前值：为空则 `fill` 写入；与目标值一致则报告 `skipped`（支持重复点击/重新预填）；已有陌生内容（非空且与目标不一致）则**在写入任何内容前停止**并提示，不覆盖、不追加；
   - 先填不依赖上传的文本字段，再通过文件输入 `setInputFiles(本地绝对路径)` 上传素材（不把文件读入 JS 内存），等待配置的上传完成选择器可见且超时受控；上传超时/失败返回中文原因，已填字段状态如实保留，依赖上传的字段（如封面文案）不会继续填写；
   - 最后填写 `dependsOnUpload` 的字段（如存在）；
   - 全程只调用 `fill` 与 `setInputFiles`，不包含提交按钮选择器、不点击任何按钮、不触发回车、不调用发布接口。页面保持打开供用户检查。
6. 返回逐字段结果（`filled` 已填 / `skipped` 跳过 / `failed` 失败 + 原因）、需手动字段、`adapterVersion` 与 `verifiedAt`；工作台展示「已预填，请检查并手动发布」。用户核对后**亲手**在平台页面发布。

预填请求负载（工作台 → 连接器 `POST /prefill`）：

```json
{
  "platform": "xiaohongshu",
  "projectId": "<uuid>",
  "fields": {
    "title": "选定标题",
    "body": "正文/口播稿",
    "tags": ["标签1", "标签2"],
    "intro": "简介",
    "coverText": "封面文案"
  },
  "assets": [
    { "filename": "cover-a.png", "mimeType": "image/png", "storagePath": "<projectId>/<assetId>.png" }
  ]
}
```

连接器校验请求后返回 `{ ok, platform, adapterVersion, verifiedAt, errorKind, errorMessage, message, fields[], manualFields, fallbackToAssistA }`。素材只传递 `storagePath` 相对路径与元数据，不携带文件内容。

### 5.2 各平台可自动预填与需手动完成字段

以下为当前配置（`connector/adapters/<platform>/adapter.config.json` 的 `publish` 段与 `src/lib/publish/platform-config.ts`），**尚未在真实平台发布页核对**；各平台素材上传当前按图片类型配置（`image/png`、`image/jpeg`、`image/webp`、`image/gif`），上传后等待 `.upload-complete`（超时 15 秒）：

| 平台 | 可自动预填 | 需手动完成 | 发布页配置 URL |
|---|---|---|---|
| 小红书 | 标题、正文、标签、简介、封面文案、图片素材 | 位置、合集、原创声明、发布时间 | `https://creator.xiaohongshu.com/publish/publish` |
| 公众号 | 标题、正文、标签、简介、图片素材（无封面文案字段） | 封面、原创声明、原文链接 | `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&isNew=1` |
| 抖音 | 标题、正文、标签、简介、封面文案、图片素材 | 位置、合集、发布时间 | `https://creator.douyin.com/creator-micro/content/publish` |
| 视频号 | 标题、正文、标签、简介、封面文案、图片素材 | 位置、合集、原创声明、定时发布 | `https://channels.weixin.qq.com/platform/post/create` |

平台不支持或页面不存在的字段不会强行填写，工作台在字段结果中标为跳过，并在「需手动完成」中列出平台专属项。

### 5.3 回执自动识别流程

1. 用户手动发布后，在项目详情页点击「检测发布结果」。
2. 工作台读取该平台版本的选定标题（为空则直接提示手动填写），检查连接器运行/风险确认/配对/令牌状态，然后计算匹配窗口：
   - 该平台已有回执且填了发布时间：以发布时间 ±24 小时；
   - 否则取该平台最近一条排期时间 ±24 小时；
   - 两者都没有：当前时间往前 30 天至往后 24 小时。
3. 工作台调用连接器 `POST /detect-receipt { projectId, platform, title, link?, windowStart, windowEnd }`。连接器复用只读作品列表能力（需已登录，未登录/风控/改版返回失败，不自动重试）并匹配：
   - 若请求带 `link`：优先按归一化链接精确匹配（去除首尾空白与末尾斜杠等）；链接命中多于 1 条为歧义，0 条再回退标题匹配；
   - 标题匹配：标题折叠空白归一化后完全相等，且作品发布时间落在 `[windowStart, windowEnd]` 内；
   - 1 条为唯一命中 `matched`，0 条为 `not_found`，多于 1 条为 `ambiguous`（附候选数量）。
4. **仅 `matched` 时**，连接器带 Bearer 令牌调用工作台 `POST /api/connector/receipt` 写入回执。工作台校验回环 Host、令牌、`projectId`/平台白名单/ISO 时间/http(s) 链接后，复用票 06 `upsertPublishReceipt`，按项目 + 平台幂等 upsert 为 `status=published`、`source=connector`、填写发布时间与链接；重复检测不产生重复记录。
5. `not_found` / `ambiguous` / `failed` 不写数据库，工作台显示中文提示（歧义时显示候选数量），用户可在「发布回执」手动填写或修正。回执可随时手动修改/回退；手动保存会将来源改回 `manual`。

### 5.4 回退与失败

- 连接器未运行、未确认风险、未配对、令牌撤销/失效：工作台在调用连接器前拦截并回退辅助 A。
- 连接器返回未登录、验证码/风控、页面改版/选择器缺失、素材缺失/非法/超时、上传超时、页面已有陌生内容、配置非法等：返回中文原因并回退辅助 A，已填字段如实保留，页面不自动重试、不绕过验证。
- 预填/检测接口受连接器 `requireRiskAccepted` 保护；未确认风险时拒绝且不获取/打开浏览器页面。
- 连接器只接受 4 平台白名单与配置中的官方发布页 URL，不执行任意脚本或用户提供的 URL。

## 6. 适配器配置与版本

目录结构：

- `connector/adapters/<platform>/adapter.config.json`：平台静态配置（官方登录/作品页 URL、允许域名、页面结构标记、等待超时、登录/空列表/风控/作品项选择器、字段映射 `fieldMap`、`adapterVersion`、`verifiedAt`，票 09 的 `publish` 段：发布页 URL、页面结构标记、字段/上传选择器与白名单、长度/数量上限、上传等待与超时、字段顺序、需手动项，以及票 23 的 `comments` 段：评论页入口 URL、结构标记、登录/风控/空态/评论项/下一页选择器、最小字段映射 `commentId/workExternalId/workTitle/authorName/content/likeCount?/replyCount?/commentedAt?`、`limits.{maxPages,maxComments}`，初始为 `maxPages=2`、`maxComments=100`）。
- `connector/adapters/<platform>/fixtures/`：测试用保存的 HTML 夹具（同步页、`publish.html` 发布页与 `comments*.html` 评论页夹具（成功/分页/空态/无列表），不访问真实平台）。
- `connector/adapters/common/`：配置 schema 校验、导航重试、等待、登录健康检查、错误分类、日期/数值归一化、结果校验、发布预填 `prefill.ts`、回执匹配 `receipt-match.ts`、评论只读分页 `comments.ts` 等公共逻辑；适配器代码只保留流程，不硬编码平台选择器。
- `connector/adapters/registry.ts`：启动时校验 4 个平台配置；某个平台配置缺项/非法时给出明确错误并停止该平台（其他平台继续），状态接口返回 `configErrors`。`publish` 段要求 `url` 域名位于 `allowedHosts`、字段非空、`fieldOrder` 无重复并覆盖已配置字段、`dependsOnUpload` 字段必须配置 `upload`。

修改约定 / 平台改版维护流程：

1. 平台改版 → 更新夹具或 `adapter.config.json`（简单选择器变化只改配置，不改流程代码）。
2. 需要时修改适配器代码（流程/交互行为变化）。
3. 递增 `adapterVersion`（同步批次、预填/检测响应都会记录并展示该版本）。
4. 跑夹具测试与契约测试（`npx vitest run connector`、`npx vitest run src/lib/connector` 等）。
5. 在本机真实页面登录冒烟/核对（不在 CI、不联网自动化真实平台）。
6. 冒烟通过后**手工**把 `verifiedAt` 更新为当天日期（`YYYY-MM-DD`）。

`verifiedAt` 必须包含在配置中，值为 `YYYY-MM-DD` 或 `null`。**只有在本机真实页面登录核对通过后才手工更新为当天日期**；改夹具或改配置不会刷新它，也不得自动刷新。当前仓库内四个平台配置均为初始配置，`adapterVersion` 为 `1.1.0`（票 09 新增发布预填流程后递增），`verifiedAt` 为 `null`（设置页与预填结果显示「未实测核对」），评论页配置（`comments` 段的入口 URL 与选择器）同为待核对初始配置，因为自动化测试只使用本地夹具、未对真实平台页面做端到端实测；首次在本机使用时请先按各平台真实页面核对并更新配置与 `verifiedAt`。

不承诺平台页面长期不变；页面结构变化时通常表现为 `selector_missing` 或 `parse_error`（或发布页结构标记不匹配），此时更新选择器/字段映射/发布配置并核对后再使用。

## 7. 环境变量

变量可写在 `.env` 供 Next 工作台读取；连接器进程（`npm run connector`）直接读取启动它的终端环境变量，不自动加载 `.env`，如需覆盖请在终端设置后再启动。

| 变量 | 默认值 | 说明 |
|---|---|---|
| `CONNECTOR_URL` | `http://127.0.0.1:17890` | 工作台侧访问连接器本地 API 的地址 |
| `WORKBENCH_URL` | `http://127.0.0.1:3000` | 连接器访问工作台的地址 |
| `CONNECTOR_PORT` | `17890` | 连接器本地 API 端口（只监听 `127.0.0.1`） |
| `CONNECTOR_BROWSER_CHANNEL` | `msedge` | 系统浏览器通道：`msedge` 或 `chrome` |
| `CONNECTOR_SCHEDULED_SYNC` | 开启 | 设为 `off`（或 `0`/`false`/`disabled`）关闭每日定时同步 |
| `CONNECTOR_UPLOAD_DIR` | `data/uploads` | 连接器预填校验素材路径的上传根目录；工作台设置了 `UPLOAD_DIR` 时需与之保持一致 |
| `CONNECTOR_STATE_PATH` | `data/connector/state.json` | 连接器本地状态文件（风险确认、令牌） |
| `CONNECTOR_PROFILE_DIR` | `data/connector-profile` | 系统浏览器持久化 profile 目录（不进 Git/备份/导出/清空全部数据） |
| `CONNECTOR_LOCK_PATH` | `data/connector/connector.lock` | 单实例锁文件 |

## 8. 测试

- Vitest：
  - `connector/adapters/common/adapter.test.ts` 用保存的 HTML 夹具 + 本机无头 Chromium（未安装 Playwright 自带 Chromium 时回退系统 Edge）路由拦截测试 4 平台登录检测、数据提取、空列表、保守失败与配置化选择器（不访问真实平台）；并覆盖评论页提取、分页上限（`maxPages`/`maxComments`）、空态、无列表保守失败、登录/风控/改版夹具与评论字段选择器配置驱动。
  - `connector/adapters/common/prefill.test.ts` 用 4 平台 `publish.html` 夹具测试逐字段预填、白名单、上传等待与依赖字段顺序、重复预填跳过且不重复上传、页面已有陌生内容时写入前停止、选择器缺失/结构不匹配报错、改配置切换夹具目标、上传超时保留已填字段、素材路径穿越/绝对路径/不存在拒绝、长度/标签二次校验；夹具内监听点击/提交/回车/非 GET 请求验证绝不提交。
  - `connector/adapters/common/receipt-match.test.ts` 覆盖链接优先、标题 + 窗口、歧义/未命中与非法窗口。
  - `connector/*.test.ts` 覆盖配置 schema（含评论配置校验）、归一化、错误分类、导航白名单、单实例锁、状态文件、调度器、同步编排、`sync-comments.ts`（成功/空评论成功/登录过期/风控/`selector_missing`/未确认空列表/回传失败，失败批次空评论）、运行时（评论同步未配对/缺回传客户端/串行回传不通知调度器）、连接器本地 HTTP API（含 `/sync-comments` 风险确认/非法参数/默认 manual、`/prefill`、`/detect-receipt` 的风险确认/配对/令牌校验与回执回写失败处理）、连接器 client。
  - `src/lib/connector/*.test.ts` 覆盖配对/令牌、ingest 校验与幂等/upsert/项目匹配、评论 ingest API（回环 Host、令牌/撤销 401、非法 JSON/平台 400、失败批次夹带评论 400、批次幂等与落表）、回执回写校验与 API（回环/令牌/撤销/幂等）、连接状态派生、client、API 契约与解耦边界。
  - `src/lib/comments/comments.test.ts` 覆盖规则分类优先级与聚合、示例排序截断、首次同步自动洞察、批次/评论幂等 upsert、失败批次不覆盖、批次校验、项目唯一匹配/歧义、筛选与 LIKE 字面转义、手动重新生成、转灵感与重复转换拒绝、删除/清空；`src/lib/agent/tools/comments-agent.test.ts` 覆盖只读评论工具注册/权限矩阵/无回复点赞私信删除工具/PromptPlan 不可信评论规则/最小字段与截断/筛选聚合。
  - `src/lib/publish/{assist,prefill}.test.ts` 覆盖发布入口回退、复制引导/核对清单持久化与重置、预填前置校验、回执匹配窗口；票 39 扩展发布的任务队列/适配器/接口测试见 `src/lib/extension/extension.test.ts` 与 `e2e/extension-publish.spec.ts`（`docs/extension.md`）。
- Playwright E2E（不启动真实浏览器、不联网、不配置模型/Worker）：
  - `e2e/connector.spec.ts` 由 `e2e/fake-connector.mjs` 假连接器 HTTP 服务驱动：设置页生成配对码 → 配对 → 查看状态/版本/验证日期 → 打开登录 → 立即同步 → 批次与流量记录 → 登录过期中文提示与状态持久化 → 撤销令牌与撤销后同步失败提示。
  - `e2e/publish-assist.spec.ts`：项目版本/素材准备 → 辅助 A 去发布链接、复制字段与已复制状态、核对清单勾选刷新持久化与重置 → 未配对预填失败回退 A → 假连接器配对后预填成功（请求级 pending、逐字段结果、需手动项、`v1.1.0` 与未实测核对、素材只传相对路径元数据）→ 预填登录过期失败回退 A → 回执检测未命中/歧义不写、唯一命中写回执且重复检测不重复、来源连接器、手动保存回执可回退为手动 → 刷新持久化与手机宽度无横向溢出；另有未初始化平台版本提示用例。
  - `e2e/data-comments.spec.ts`（命名排在 `connector.spec.ts` 之后，避免共享 E2E 库中配对令牌数量断言互相影响）：未配对禁用提示 → 配对 → 从数据导航进入 `/comments` → 同步小红书 4 条评论与四类洞察 → 重复同步不重复 → 同步公众号累计 8 条 → 抖音登录过期失败不写 → 刷新持久化 → 洞察转灵感 → 重复转换被拒绝 → `/research` 出现「评论洞察」灵感 → 平台/关键词筛选 → 390×844 无横向溢出 → 删除单条、重新生成洞察、清空全部 → `/research` 已转灵感仍保留；假连接器 `commentMode` 驱动，不联网。

## 9. 常见问题

- **连接器未运行**：确认终端执行了 `npm run connector` 且未因未确认风险退出；确认 `CONNECTOR_URL` 与工作台 `WORKBENCH_URL` 指向正确回环地址。
- **端口被占用**：报错会提示端口被占用；关闭占用程序或设置 `CONNECTOR_PORT`，工作台侧同步设置 `CONNECTOR_URL`。
- **无法启动浏览器**：确认本机装有 Edge/Chrome 且有图形界面；可切换 `CONNECTOR_BROWSER_CHANNEL=chrome|msedge`。
- **配对码已过期/已使用**：在设置页重新生成配对码，再执行 `npm run connector -- --pair <新配对码>`。
- **登录过期/验证码/风控**：在连接器可见浏览器中手动登录或处理验证提示，再点「立即同步」或重试预填/检测；连接器不会绕过验证。
- **页面改版/选择器缺失**：更新对应平台 `adapter.config.json`，核对真实页面后递增 `adapterVersion` 并更新 `verifiedAt`，重启连接器。
- **预填提示素材不存在或路径非法**：确认工作台 `UPLOAD_DIR` 与连接器 `CONNECTOR_UPLOAD_DIR` 指向同一上传目录，且素材通过项目页上传未被手工移动。
- **预填提示页面已有陌生内容**：页面已有非本次预填内容时连接器会停止以避免覆盖；请检查/清空平台页面后重试，或使用发布辅助 A 手动复制。
- **评论同步失败或提示无法确认账号没有评论**：先按上方处理登录过期/验证码风控/页面改版；无列表且无空态标记时连接器按保守失败处理，不会清空或覆盖已有评论。评论同步为手动触发、不做自动重试，失败批次不改动已有评论与洞察。
- **Docker Compose 下不可用**：默认 bridge 网络无法访问宿主回环，请改用本机 Node 运行工作台、Linux 宿主 Compose `network_mode: host`，或回退 CSV/复制引导。
