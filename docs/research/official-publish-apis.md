# 官方发布 API 与抖音 CLI 核实报告

- 检索日期：2026-12-24（所有链接均为当日实际抓取/验证）
- 范围：核实「抖音最近开放了 CLI」；梳理抖音、微信公众号、微信视频号、小红书、B 站面向个人创作者的官方发布 API / 开放能力
- 证据分级：**官方一手**（官方文档、官方 CDN 发行物、官方公告页）＞**官方发行包内文档**（CLI 自带的 Skill 文档，属官方一手但随版本变化）＞**二手实测报道**（今日头条转载/个人实测）＞**推断**（文中单独标注）
- 本报告为新建文件，未修改 `creator-pain-points.md` 与 `creator-voices.md`

---

## 0. 一句话结论表

| 平台 / 通道 | 个人开发者 / 个人创作者能否通过官方渠道自动发布 | 结论依据类型 | 主要来源 | 检索日期 |
| --- | --- | --- | --- | --- |
| 抖音官方 CLI `douyin-open-cli` | **现状：不能自动发布**（最新 v1.0.12 无发布命令）；上线首日 v1.0.0–v1.0.8（12-04 约 10:19–21:55）曾含视频上传/投稿命令，随后当天逐版移除。个人创作者可安装并扫码授权，无企业资质门槛 | 官方发行包 + 官方使用说明 + 二手实测 | S1–S5、S31、M1–M4 | 2026-12-24 |
| 抖音 OpenAPI（视频 / 图文发布） | **仅企业资质**。接口 `video.create.bind` 需在控制台申请「能力实验室 > 代替用户发布内容到抖音」，且须是移动/网站应用；个人主体只能创建小程序/小玩法/小游戏 | 官方文档（准入部分含推断） | S6–S15、S30 | 2026-12-24 |
| 微信公众号 · 草稿箱（`draft/*`） | **文档未限制个人订阅号**：适用范围表为「公众号 ✔、服务号 ✔」，未标「仅认证」。但只能写草稿，不是自动发布；实际权限建议以后台为准 | 官方文档 | S16–S18 | 2026-12-24 |
| 微信公众号 · 自动发布（`freepublish/submit` 等） | **仅企业资质**。适用范围「公众号：仅认证、服务号：✔」；2025 年 7 月起个人主体账号、企业主体未认证账号等被回收调用权限 | 官方文档 | S16、S17、S19 | 2026-12-24 |
| 微信视频号 | **无公开能力**。官方「视频号」开放文档的 API 列表只有基础接口、视频号助手 API（直播/橱窗/留资/直播大屏/罗盘）、本地生活、视频号小店等，无视频/图文发布接口 | 官方文档 | S20 | 2026-12-24 |
| 小红书 | **无公开能力**。开放平台 API 目录只有电商相关（订单、售后、商品、库存、素材中心、物流、财务、即时零售、会员通、供货商），未找到笔记/视频发布 API | 官方文档 | S21–S23 | 2026-12-24 |
| B 站 | **仅企业资质**。开放平台入驻页写明「暂未开通个人开发者的申请入驻」；有服务端「视频稿件提交」API（Scope `ARC_BASE`，需申请权限 + 用户 OAuth） | 官方文档 | S24–S29 | 2026-12-24 |

> 读表提醒：**「可以通过官方渠道自动发布」的个人路径目前基本不存在。** 唯一接近的是微信公众号草稿箱（能自动写入草稿，但发布仍需人工在后台操作）；抖音 CLI 的发布能力只在上线首日短暂存在，且实测报道均未展示真实发布成功（只到 `--dry-run` 预演）。

---

## 1. 抖音官方 CLI 核实

### 1.1 是否存在：存在，且要区分两个同名易混的 CLI

| 名称 | 用途 | 是否面向创作者 | 证据 |
| --- | --- | --- | --- |
| `douyin-open-cli`（本报告主体） | 抖音开放平台给 AI Agent 用的命令行客户端：扫码授权后查询作品、文稿等 | 是（普通抖音用户即可安装扫码） | S1 安装指南；S2 使用说明；S3 版本接口 |
| `bytedcli douyin-ai`（抖音 AI CLI） | 管理「抖音 AI 平台」资源（租户、Agent、Workflow、知识库等） | 否。文档要求 Node.js 18、**可访问公司内网和 bnpm**，属字节内部工具 | S15 |

### 1.2 官方入口与关键链接

| 项目 | 链接 / 值 | 抓取结果（2026-12-24） |
| --- | --- | --- |
| 官方安装指南 | https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md | HTTP 200，`text/markdown`，正文可读 |
| 官方发行目录 | https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/ | 含 `install.sh`、`install.ps1`、版本化 ZIP、`SHA256SUMS-<version>`；1.0.12 ZIP 的 SHA-256 与清单一致 |
| 版本接口 | https://open.douyin.com/api/douyin/v1/cli/version/ | 返回 `{"data":{"latest_version":"1.0.12"}}` |
| 官方使用说明 | https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html | 标题《抖音CLI开放接口使用说明》，正文「生效日期：2026年12月5日」 |
| 官方文档站路径 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/sdk/agent-cli/overview | 该路径存在于官方 sitemap，但页面 SSR 数据为空，**未能取得官方文档正文** |
| 配套 Skill | 发行包内 `skills/douyin-open-cli/`（`SKILL.md` + `references/*.md`） | 列出当前版本全部命令、参数与 scope |

安装方式（官方指南原文要点）：macOS/Linux 用 `install.sh`，Windows 用 `install.ps1`（PowerShell 5.1/7，无需管理员权限或 Node.js）；默认安装 CLI 到 `~/.local/bin/douyin-open-cli`（Windows：`%LOCALAPPDATA%\douyin-open-cli\bin\douyin-open-cli.exe`），配套 Skill 到 `~/.agents/skills/douyin-open-cli/`。指南同时给出 `aihsx / kaka / zhendi / kpznx / syhcb` 五个渠道安装入口，其中 `aihsx` 标注为「小红书创作者」。

> 说明：媒体和实测者拿到的「官方指南」就是上面 S1 这个 CDN 链接；官方文档站虽存在 `agent-cli/overview` 路径，但截至检索日没有可读正文，故本节的命令与权限以**官方发行包内 Skill 文档 + 官方使用说明**为准。

### 1.3 发布时间线（官方发行包可验证）

对官方 CDN 上 1.0.0–1.0.12 的 Windows ZIP 做 `HEAD` 取 `Last-Modified`（UTC），并逐一解包读取 `SKILL.md` 命令表：

| 版本 | CDN Last-Modified（UTC） | 北京时间 | `SKILL.md` 命令数 | 关键变化 |
| --- | --- | --- | --- | --- |
| 1.0.0 | 2026-12-04 02:19:32 | 12-04 10:19 | 47 | 本次探测到的最早版本：含 `video upload / upload-image / publish`、搜索、评论、历史、用户、AI 分身 |
| 1.0.6 | 2026-12-04 08:22:00 | 12-04 16:22 | 47 | 命令同 1.0.0 |
| 1.0.8 | 2026-12-04 12:16:27 | 12-04 20:16 | 49 | **最后一个含发布命令的版本**；媒体/实测报道均基于 1.0.8 |
| 1.0.9 | 2026-12-04 13:55:22 | 12-04 21:55 | 38 | 移除 11 个命令：`video upload`、`video upload-image`、`video publish`、5 个 `search *`、`comment create`、`comment reply`、`history search` |
| 1.0.10 | 2026-12-04 14:02:28 | 12-04 22:02 | 38 | 与 1.0.9 命令集相同 |
| 1.0.11 | 2026-12-04 15:10:39 | 12-04 23:10 | 26 | 再移除 12 个：`comment list`、`comment reply-list`、`history *`、`user profile/likes/mutuals/following/follower-count`、`video get`、`avatar comment create` |
| 1.0.12 | 2026-12-04 15:52:26 | 12-04 23:52 | 9 | 移除全部 `avatar *` 与 `high-code-avatar *`；仅剩 `auth login/status/logout`、`video list/text/parse`、`user favorites`、`self update`、`help` |

> 注：`Last-Modified` 反映的是 CDN 对象更新时间，可能受重新上传影响；但 1.0.0→1.0.12 恰好在 12-04 一天内连续发布，且命令集的删减方向与媒体实测报道一致，可以作为时间线证据。含发布命令的窗口（1.0.0–1.0.8）按此推算仅约 11.6 小时（北京时间 12-04 10:19–21:55）。

**与媒体口径的对照**：
- 媒体多称「12 月 4 日上线」，与官方 CDN 最早版本时间（12-04 10:19 北京时间）一致。
- 有文章截图出现「抖音开放平台｜12 月 3 日上线公告」（M4），但**未找到该公告的官方原文链接**，无法核实；按官方可验证时间应为 12-04 上线。
- 媒体称「12 月 5 日实测 1.0.12」「上线一天就被腰斩」（M4），与官方 1.0.12 的 CDN 时间（12-04 23:52 北京时间）大致吻合（测试发生在次日）。
- 官方《抖音CLI开放接口使用说明》的生效日期为 **2026-12-05**（官方使用说明正文）。

### 1.4 对谁开放、资质、授权方式

- **没有开发者资质/企业主体/应用审核门槛。** 安装指南与使用说明都面向普通抖音用户（使用说明称「你下载后可以将抖音CLI安装至第三方工具…」），未要求企业、营业执照、应用审核或注册资本。
- **能力是否可用由官方服务端决定。** 1.0.8–1.0.12 的 Skill 文档均写明：「当前是实验性客户端，能否访问由服务端渠道、应用权限和用户授权决定。」安装指南的渠道标记包含 `aihsx`（小红书创作者）等，说明存在按渠道/灰度下发的情况。
- **授权方式：抖音扫码登录，一次申请本版本全部默认权限。** `douyin-open-cli auth login` 会展示二维码，用户用抖音扫码确认；安装指南原文：「登录会申请本版本的全部默认权限。」Agent 可用 `auth login --begin` / `--complete` 非阻塞流程；没有让用户选择 scope 的参数。Access Token 过期时自动续期；授权可在抖音 App「设置—授权管理」中撤回（使用说明原文）。凭据保存在 macOS Keychain、Windows 注册表+DPAPI、Linux 用户文件。
- **不是开发者 OAuth 应用接入。** 没有 `client_id` / `client_secret`、没有回调地址、没有应用审核；这与抖音开放平台 OpenAPI 的 OAuth 2.0 授权码流程是两套体系（见第 2 节）。
- **写入必须有用户确认。** 安装指南：「写入操作需要用户确认并传入 `--yes`；可先用 `--dry-run` 预览。」1.0.8 的 `video publish` 文档更明确：「先展示方案，再等待确认」「`--yes` 不代替用户确认」「笼统的『帮我投稿』只授权准备方案」。

### 1.5 能发布什么、权限范围、配额与限制

#### 上线首日（v1.0.8）的发布能力

- 命令链：`video upload`（上传本地视频，得加密 `video_id`）→ `video upload-image`（上传封面，得 `image_id`）→ `video publish`（投稿）。
- 调用端点（Skill 文档「完整公开请求字段」）：
  - `POST /api/douyin/v1/video/upload_video/`，scope `video.create`
  - `POST /api/douyin/v1/video/upload_image/`，scope `video.create`
  - `POST /api/douyin/v1/video/create_video/`，scope `video.create`
- **可发布体裁：视频。** `video publish` 没有图文专用命令，也没有直播切片命令。`create_video` 的字段里有 `publish_way`（0=NormalVideoCreate、1=Slides、2=LivePhoto）与 `publish_clip`（slide 投稿结构），但 Skill 文档特别注明：「`publish_clip` 是 slide 投稿结构，可选且非普通视频必填，**不因存在字段就承诺支持所有投稿类型**。」
- 可选参数：标题/话题/@用户（`text` ≤1000 字）、封面（`cover_tsp` 或自定义封面 `custom_cover_image_url`）、可见范围（`private_status`：0 全部、1 自见、2 好友）、下载权限、小程序/POI 锚点、音乐等（与 `create_video` 接口字段一致）。
- v1.0.8 其余权限（Skill 文档里出现的 scope，去重约 23 个）：
  - 视频：`video.create`、`user.video.list.info`
  - 评论写入：`douyin_comment_write`
  - 搜索：`aweme.dy.search_v3`、`aweme.dy.video_search_v3`、`aweme.experience.search_v3`、`aweme.discover.search_v3`、`vision.search_v3`
  - 记录/关系：`user.video.engagement.records`、`user.live.view.history`、`user.serach.history_words`、`friend.list`、`user.following.list`、`follower.count`
  - AI 分身：`aweme_ai.avatar.openapi_create_avatar`、`...openapi_biz`、`...openapi_biz_write`、`...openapi_profile`、`...openapi_profile_write`、`...openapi_comment`、`...openapi_voice`、`...openapi_voice_write`、`aweme_ai.avatar.manage`
  - 媒体实测称登录时列出「24 项默认权限」（M3），与文档可数出的 23 个 scope 差 1，可能含文档未列出的登录/资料类 scope；**未实测，待核实**。
- 相关接口限制（来自官方 OpenAPI 文档，CLI 调用的是同一路径 `create_video`）：
  - 同一用户在同一应用下**一天最多发布 75 个作品**（错误码 2114007）
  - 视频**时长不超过 15 分钟**（错误码 2114006）
  - 标题**不超过 1000 字**（错误码 2100005）
  - 投稿后有审核过程，期间只有自己可见
  - 小程序/POI 锚点仅支持具有企业资质或与企业资质关联的账号
  - 以上是 OpenAPI 文档的限制；CLI 文档本身未写配额，是否完全同限**待核实**。
- CLI 自身限制（Skill 文档 / 使用说明）：
  - `--data` JSON 上限 1 MiB，不允许重复键；`--dry-run` 仅本地预览，不证明服务端接受参数
  - 上传有 **120 秒超时**（M2 实测），网慢需先压小视频
  - 使用说明明确禁止「批量营销与骚扰、刷量刷评、虚假种草、冒充他人或官方、诈骗、导流、发布违法或侵权内容」等；禁止跳过「抖音CLI设定的频控、身份核验等安全机制」；平台有权「采取频次限制、暂停或终止使用本接口、对账号及内容进行处置」，并可「调整接口范围、数据字段与频次上限，或下线全部或部分接口」；违规第三方工具可被直接停止授权
  - 平台有权将使用行为视为用户本人操作；发布内容须符合《"抖音"用户服务协议》《抖音社区自律公约》等
  - **实测拿不到播放量和完播率**（M2）；**没有推荐流、点赞/关注/收藏命令、读写私信命令**（M2）

#### 当前最新版（v1.0.12）的能力

- 命令只有 9 个：`auth login`、`auth status`、`auth logout`、`video list`、`video text`、`video parse`、`user favorites`、`self update`、`help`。
- 只剩两个 scope：`user.video.list.info`（查自己的作品列表）与 `user.video.engagement.records`（收藏列表、作品文本）。
- **没有任何发布、上传、评论、搜索、历史、AI 分身命令。**
- `video list` 文档注明：「`--type image` 尚未确认支持，不能据此声称完成图文筛选」；`video text` 接口返回 `high_quality_text`，「不等于获取或发布视频文件」。
- 媒体 M4 实测结论（2026-12-05，v1.0.12）：「现在能用的就剩三样：翻自己的作品、拿自己视频的文稿、查收藏夹。」与官方 1.0.12 Skill 文档完全一致。

#### 官方使用说明里的「发布」表述与当前版本的出入

《抖音CLI开放接口使用说明》（生效 2026-12-05）开头写：

> 你下载后可以将抖音CLI安装至第三方工具，在第三方工具内进行抖音账号授权登录，通过第三方工具**发布抖音作品、评论、接收抖音消息提示等**。

但同一文件「一、接口的权限范围」只列了：

> 你在第三方工具登录抖音后，第三方工具可以获得你抖音账号的视频浏览和互动记录（点赞、收藏、评论等）以及你的个人资料、个人作品用于创作分析。

**官方文本自身存在「简介提到发布/评论/消息、权限范围只列读取与创作分析、v1.0.12 发行包无发布命令」的不一致**。合理解释是：说明文本按接口总体能力撰写，具体可用命令由版本与服务端灰度决定；是否会在后续版本恢复发布命令，**待核实**。

### 1.6 官方公告与媒体转载

- **官方公告原文：未找到。** 在可读取的官方页面（安装指南、使用说明、版本接口、发行包）中未发现公告正文链接；抓取官方公告页（https://developer.open-douyin.com/announcement ）的 HTML 未出现 CLI 字样，但无法确认该页是否含完整公告列表。媒体 M4 文中截图文字「抖音开放平台｜12 月 3 日上线公告」只能作为二手线索。
- 今日头条上找到并通读的 4 篇报道/实测（发布时间取页面 JSON-LD `datePublished`）：

| 编号 | 标题 | 作者 / 来源 | 发布时间 | 关键说法 |
| --- | --- | --- | --- | --- |
| M1 | 抖音刚刚开放 CLI，AI 助手可以帮你发视频、配分身了！ | 人人都是产品经理 · 特工宇宙 | 2026-12-05 14:32 | 12-04 上线 CLI 与 Skill；能力含作品复盘与发布（「经用户确认后一键发布视频」）、站内搜索、评论互动、兴趣卡、AI 分身 |
| M2 | 抖音Cli发布！疯狂实测后，我给你做了个开源skill！ | 人人都是产品经理 · 花叔 | 2026-12-05 14:03 | 实测 v1.0.8：视频文稿、公开视频评论、关键词搜索（按点赞排序）、近 30 天观看历史、上传视频/封面/标题/话题/可见范围、**预演投稿（未真实发出）**、AI 分身；不能刷推荐流、不能点赞/关注/收藏、不能读/发私信、拿不到播放量/完播率；上传 120 秒超时；扫码一次给全部权限；《CLI开放接口使用说明》禁止批量营销与刷量刷评并有频率限制 |
| M3 | 抖音CLI与Skill实测：离线分析可跑通，实时搜索仍待验证 | 今日头条作者 qtxwt | 2026-12-05 11:20 | 装 v1.0.8；默认权限 24 项（含发布、评论写入、AI 分身）；`auth status` 成功；真实关键词搜索返回 HTTP 200 但业务错误码 28001056 / API_ERROR；未发真实作品 |
| M4 | 过于强大、只能下架？抖音 CLI 权限腰斩。。 | 人人都是产品经理 · AI产品大峡谷 | 2026-12-06 13:41 | 截图称「抖音开放平台｜12 月 3 日上线公告」；12-05 实测 v1.0.12：搜索、评论、观看历史、投稿、AI 分身均找不到，只剩翻自己作品、查自己视频文稿、查收藏夹；「上线一天就被腰斩」 |

> 4 篇报道均未展示「通过 CLI 真实发布成功一条视频」的结果；M2 明确说只跑到预演模式，M3 明确说未发真实作品。**「CLI 真实投稿链路是否成功」在公开报道中未见成功证据，待核实。**

---

## 2. 抖音 OpenAPI / SDK 发布能力（面向开发者，不是 CLI）

### 2.1 OpenAPI 服务端发布接口

| 能力 | 接口 | Scope | 控制台申请路径 | 限制 |
| --- | --- | --- | --- | --- |
| 上传视频 | `POST https://open.douyin.com/api/douyin/v1/video/upload_video/` | `video.create.bind` | 能力管理 > 能力实验室 > 代替用户发布内容到抖音 | 建议 >50MB 分片、>300MB 必须分片；总大小 ≤4GB；≤15 分钟 |
| 上传封面图片 | `POST https://open.douyin.com/api/douyin/v1/video/upload_image/` | `video.create.bind` | 同上 | 图片 ≤300M |
| 创建视频（投稿） | `POST https://open.douyin.com/api/douyin/v1/video/create_video/` | `video.create.bind` | 同上 | 每用户每应用每天最多 75 个；标题 ≤1000 字；审核期仅自己可见；小程序/POI 锚点仅企业资质账号 |
| 创建图文 | `POST https://open.douyin.com/api/douyin/v1/video/create_image_text/` | `video.create.bind` | 同上 | 单张图片 ≤20M，每次最多 30 张；锚点仅小程序/POI；不支持多种锚点混用；标题 ≤1000 字；审核期仅自己可见 |

- 全部接口都标注「**需要申请权限**」与「**需要用户授权**」；授权方式为 OAuth 2.0 授权码流程：用户授权拿 code → 调 `https://open.douyin.com/oauth/access_token/` 换 `access_token` → 以 `access-token` 请求头 + `open_id` 调用；`open_id` 是授权用户在该应用下的唯一标识（S14）。
- 流量限制：官方《名词解释》写明「开放平台基于 Scope 维度做流量限制，可以在『管理中心』中的应用详情中查看具体配额」；接口错误码里也有 `28003017 quota已用完`。
- **直播切片**：未找到抖音开放平台面向普通开发者的直播切片发布接口；`publish_clip` 是「slide 投稿」参数，对应图集/轮播，不是直播切片。未找到可靠来源。
- 另有 MCP 服务广场（官方 MCP 能力，含视频/图文搜索、获取跳转链接、经营任务系统等），入口在「移动/网站应用 → 左侧导航栏 MCP 服务广场」，申请后 5 个工作日内审批；它与发布无关，但可说明抖音目前在把部分能力做成面向 AI 的接口（S30）。

### 2.2 谁能申请：主体、注册资本、应用类型

**（a）开发者入驻（确定，官方原文）**

- 开放平台入驻页「支持创建应用」列：
  - 企业：小程序、移动应用、网站应用
  - 个人：小玩法 / 小游戏 / 小程序（正文另写「当前个人身份主体支持创建小程序」）
- **个人主体不能创建移动应用或网站应用**；而 `video.create.bind` 所属的 OpenAPI 文档位于「移动/网站应用」文档域，申请入口是移动/网站应用控制台的「能力实验室」。**由此推断：个人开发者无法申请 `video.create.bind`。**
- 同一开发者主体入驻后最多可分别创建 10 个移动应用或网站应用（S13）。

**（b）发布能力（SDK 投稿 / H5 投稿）的准入（官方原文，确定）**

《抖音发布能力使用规范》对「发布能力」的 SDK 投稿（移动应用）和 H5 投稿（网页应用）规定：

- 「应用主体：**不再向个体工商户类型主体开放**。若主体类型为企业，需满足**注册资本≥50万且注册时间≥1年**。」
- 「应用状态：正式应用」
- 「应用类型：**仅对创作工具、社区、硬件配套、游戏类应用开放**，其他类型应用暂不支持。」
- 「使用场景：对 C 端用户创作内容后的分享场景开放；如涉及企业宣传、商品介绍、诱导分享等营销类内容分享，将不开放该能力准入。」
- 申请路径：控制台「能力管理-视频权限-发布内容到抖音」；申请时需填写理由、选择应用类型、上传证明截图；平台校验开发者身份与应用类型；90 天连续无投稿或分享将直接回收能力。
- 能力形态：SDK 投稿是「从 App 拉起抖音 App，投稿内容直接传入内容编辑页/发布页」，**用户可手动修改参数并手动操作发布**；H5 投稿是网页生成二维码、用户打开抖音 App 扫码后进入编辑页/发布页。**都不是服务端直接替用户发布**；支持体裁为图文、视频。

> 证据边界：上述注册资本/应用类型门槛写在「SDK 投稿 / H5 投稿」部分；**`video.create.bind` OpenAPI 的页面没有写这些门槛**，只写「需要申请权限」。这两套入口在控制台里名称也不同（「能力管理-视频权限-发布内容到抖音」vs「能力管理 > 能力实验室 > 代替用户发布内容到抖音」）。该规范是否同样约束 OpenAPI 入口，官方页面未明说 → **待核实**。

**（c）所有能力的通用申请与使用规范（官方原文，确定）**

《移动/网站应用能力申请及使用规范》：

- 提交申请后平台「将在 5 个工作日内」反馈结果；开发者需确保提交资料真实、合法、有效，并具备内容安全、用户安全、数据安全管控能力。
- 对「代替用户发布内容到抖音」相关能力（**与 `video.create.bind` 申请路径同名**）明确要求：
  > 仅可用于**企业内部或者签约的账号**的内容管理。同时，**实时发布或者预设发布需要用户自己在第三方应用上进行操作**，且需明确告知用户将把当前内容（包括素材内容、标题、话题及其他信息等）同步到哪个抖音上或在哪个抖音上同步删除，并支持用户勾选「是否同步」、「是否删除」。
- 不得将用户个人数据用于商业化用途（如搭建数据服务类应用、提供获取点赞/评论/分享等服务）；不得大量发布同质化内容、低质内容；不得违规营销、恶意引流。
- 开通能力后「单项能力超 60 天无任何调用量」属于违规情形。

### 2.3 一句话回答

- 抖音**有**服务端发布 API（`video.create.bind`，覆盖视频与图文），但只向**企业主体的移动/网站应用**开放，需要控制台能力申请 + 平台审核 + 用户 OAuth 授权；个人开发者走不通。
- 能力定位是「代替用户发布内容到抖音」，仅限企业内部或签约账号的内容管理，并且要求实时/预设发布由用户**在第三方应用上操作**，属于「人工确认 + 挂载授权」模式，不是无感自动分发。

---

## 3. 微信公众号

### 3.1 自动发布：`freepublish/*`

- 发布能力入口（订阅号文档）：https://developers.weixin.qq.com/doc/subscription/guide/product/publish.html
- 接口清单（官方）：`/cgi-bin/freepublish/batchget`（已发布列表）、`/cgi-bin/freepublish/delete`（删除）、`/cgi-bin/freepublish/get`（状态查询）、`/cgi-bin/freepublish/getarticle`（已发布图文信息）、`/cgi-bin/freepublish/submit`（发布草稿）。
- 发布能力指南原文（服务号与订阅号文档一致）：
  > 注：2025年7月起，个人主体账号、企业主体未认证账号及不支持认证的账号将被回收以上接口的调用权限。
- 「发布草稿」接口页（`api_freepublish_submit`）原文：
  > 适用范围：`{"公众号":"仅认证","服务号":"✔"}`
  > 仅认证：表示仅允许企业主体已认证账号调用，未认证或不支持认证的账号无法调用。
  > 注意：2025年7月起，个人主体账号、企业主体未认证账号及不支持认证的账号将被回收调用权限。
- 该接口支持第三方平台代商家调用（权限集 id 7）；按适用范围表，被代调用的账号同样受「公众号仅认证、个人主体/企业未认证已回收」限制。
- 文档最后编辑时间：发布指南页面显示 2026-03-05（服务号版）/ 2026-03-08（订阅号版）；发布草稿接口页显示 2026-11-11。

**结论（确定）**：微信公众号的「自动发布」（`freepublish/submit` 及同组接口）对个人订阅号、企业未认证账号均不开放，需企业主体已认证；2025 年 7 月起连原有权限也被回收。个人订阅号只能人工在公众号后台发布。

### 3.2 草稿箱：`draft/*`

- 草稿管理入口：https://developers.weixin.qq.com/doc/subscription/guide/product/draft.html
- 接口：`/cgi-bin/draft/add`（新增草稿）、`/cgi-bin/draft/update`、`/cgi-bin/draft/batchget`、`/cgi-bin/draft/count`、`/cgi-bin/draft/delete`、`/cgi-bin/draft/get`、`/cgi-bin/draft/switch`（草稿箱与发布功能开关）。
- 「新增草稿」接口页 `api_draft_add` 的适用范围原文：
  > 适用范围：`{"公众号":"✔","服务号":"✔"}`
  > ✔：该账号可调用此接口。其他未明确声明的账号类型，如无特殊说明，均不可调用此接口。
- 该页**没有**「仅认证」字样，也**没有**「2025 年 7 月起回收个人主体权限」的提示；「草稿管理和商品卡片」指南同样没有该提示。
- 服务号与订阅号两份文档（`/doc/service/...` 与 `/doc/subscription/...`）内容一致。

**结论**：
- **按官方文档，草稿箱接口未对个人订阅号设限**，适用范围表把「公众号」「服务号」都标为可调用；可以把它理解为「个人订阅号可被第三方工具自动写入草稿」。
- 但这不是「自动发布」：写入后仍需人工在公众号后台（或 `freepublish` 权限方）发布；而 `freepublish/submit` 个人订阅号不可用。
- 官方文档没有单独一句「个人订阅号可用草稿箱接口」的明文，只是适用范围表未排除；**实际是否可用建议以公众号后台「接口权限」页为准（待实测核实）**。

---

## 4. 微信视频号

- 官方视频号开放文档 API 总览：https://developers.weixin.qq.com/doc/channels/api/
- 该页列出的 API 分类（完整人工核对）：
  - 基础：获取接口调用凭据、稳定版凭据、查询/重置 API 调用额度、查询 rid 信息、网络通信检测、获取微信 API 服务器 IP / 推送服务器 IP
  - **视频号助手 API**：直播基础信息（当前直播记录、直播预约记录）、橱窗管理（上架/详情/列表/下架）、留资组件管理（按直播场次/时间获取留资、request_id、推广记录、组件/账号信息）、留资服务的直播数据、直播大屏数据（直播列表、大屏数据）、罗盘达人版（电商概览、带货商品、带货人群数据）
  - 本地生活 API：商家管理商品、库存、用户购买/使用流程、售后、资金对账
  - 视频号小店 API、联盟带货机构 API
  - 运营规范和指引（小店类目、资质、开店/店铺运营、商品橱窗等）
- **页面中没有视频/图文发布、上传、草稿类接口**；「视频号助手 API」只是直播、橱窗、留资、数据等。
- 搜索/公众号生态里也未找到微信官方发布的视频号视频上传 API 文档；未找到可靠来源。

**结论**：微信视频号**没有公开的官方发布 API / 开放平台发布能力**；个人创作者、企业均无公开接口可用。未找到任何官方「视频号发布 API」。

---

## 5. 小红书

### 5.1 官方开放平台 API 目录（open.xiaohongshu.com）

`https://open.xiaohongshu.com/document/api` 为 JS 渲染页面；其文档目录接口 `https://open.xiaohongshu.com/api/doc/listNew` 返回的导航分类共 11 个：

| 分类 | 分类 | 分类 |
| --- | --- | --- |
| 公共API | 订单API | 售后API |
| 商品API | 库存API | 素材中心API |
| 物流API | 财务API | 即时零售API |
| 会员通API | 供货商API | |

无「内容 / 笔记 / 视频 / 发布」类目。素材中心 API 归在电商开放平台目录下（未逐页核读其接口内容，仅按目录归类）。

### 5.2 官方文档说明

- 小红书开放平台文档站：https://school.xiaohongshu.com/en/open/ （中文版 `school.xiaohongshu.com/open/` 为 JS 渲染）
- 简介（`quick-start/introduction.html`）：「Ark is a platform created by 小红书(RED), for third-party partners, to operate product information like inventory and price and manage packages sold through 小红书(RED) app.」——面向第三方商家/合作伙伴做商品、库存、价格、订单管理。
- API 文档摘要页（`package/summary.html`）只列订单 API 等电商接口。

**结论**：小红书开放平台是**电商开放平台**（商品/订单/库存/物流/即时零售/会员通/供货商），**未找到面向创作者的笔记或视频发布 API**；个人与普通企业均无公开笔记发布能力。网上流传的「小红书笔记 API / 笔记详情接口」多为第三方数据采集或非官方接口，未找到官方文档支持，**不作为可靠来源**。

---

## 6. B 站

### 6.1 入驻与资质（官方原文）

- 开放平台文档：https://open.bilibili.com/doc/4/cbdcee3b-f57e-5c7b-cf27-83892fb811c4 （「入驻」）
- 原文要点：
  - 「**暂未开通个人开发者的申请入驻**」
  - 需上传营业执照扫描件、加盖公章的申请公函（注册人手签/电子签，有效期一年内）
  - 「应用地址对应备案 ICP 需与入驻主体一致」
- 应用管理页：https://open.bilibili.com/doc/4/7702bf71-673f-8085-e93f-2014917e0da7
  - 接口权限申请在「管理中心 → 查看接口详情 → 批量申请/申请」；并注明「当该应用申请权限且通过后，用户必须同意所申请的所有权限才可进行授权」。
- 授权：OAuth 2.0 授权码流程（「账号授权」https://open.bilibili.com/doc/4/eaf0e2b5-bde9-b9a0-9be1-019bb455701c ）：在开放平台完成入驻和应用申请，得到 `client_id` 和 `secret`；用户同意授权返回 `code`；用 code 换 `access_token`；请求需按「接口签名 v2.0」签名（HMAC-SHA256 等）。

### 6.2 视频稿件投递 API（有，需企业 + 申请 + 用户授权）

- 开放能力目录中「视频稿件管理 → 服务端视频稿件投递」提供：
  - 接口概览、文件上传预处理、文件分片上传、文件分片合片、封面上传、**视频稿件提交**、分区查询、单个小视频文件上传（≤100MB）
  - 另外还有「用户端唤起粉端投稿」（第三方 App 唤起 B 站 App 投稿；需入驻 + 标准 OAuth + 发邮件给运营报备）
  - 视频稿件查询/编辑/删除；专栏稿件管理（文章提交、编辑、删除等）
- 「视频稿件提交」接口页：https://open.bilibili.com/doc/4/f7fc57dd-55a1-5cb1-cba4-61fb2994bf0f
  - Scope：`ARC_BASE`；标注「需要申请权限」「需要用户授权」
  - 请求：`POST https://member.bilibili.com/arcopen/fn/archive/add-by-utoken`（签名 v2.0，`upload_token` 来自文件上传预处理）
  - 原文限制：「稿件提交之后会存在审核过程，期间不对外开放」「**非正式会员单日最多投递 5 个稿件**，可在主站通过答题转为正式会员解除限制」
  - 参数限制：`title` <80 字且短时间内不能相同；`desc` <250 字；`tag` 总长 <200 字；`tid` 必填；`copyright` 必填（1 原创 / 2 转载）；`cover` 需由封面上传接口获得
  - 「接口概览」：文件 ≤4GB、时长 <5 小时、推荐 mp4/flv、峰值码率 ≤60Mbps、分辨率 ≤4096×4096、帧率 ≤120fps 等
- 未找到「正式会员单日投稿上限」的具体数字（待核实）。

**结论**：B 站**有**服务端视频稿件投递 API，但**仅企业资质**：暂未开通个人开发者入驻，需企业营业执照、对公公函、ICP 备案一致，再申请 `ARC_BASE` 接口权限并取得用户 OAuth 授权；非正式会员账号每天最多 5 条。**个人开发者无法通过官方渠道自动投稿。**

---

## 7. 对自媒体创作者工作台的含义

1. **「个人创作者一键自动发布到多平台」目前没有官方 API 路径。** 抖音 OpenAPI、公众号发布接口、B 站投稿接口都要企业主体 + 审核（公众号发布还需企业已认证）；抖音 CLI 的发布命令只在上线首日存在约 11.6 小时，之后被逐版移除；视频号、小红书无公开发布能力。
2. **唯一可用的官方「自动化」是公众号草稿箱**（个人订阅号按文档可调用 `draft/add`），产出是草稿而非已发布内容；发布动作仍需人工。
3. **抖音 CLI 当前只适合做个人作品的「读」侧能力**：查自己的作品列表、拿作品文稿、查收藏夹；且属实验性客户端、随版本大幅变动，不宜作为工作台的核心依赖。其「扫码授权 + 一次给全部默认权限」的模式，对创作者的授权提示与可撤回设计有参考价值。

---

## 8. 未找到可靠来源 / 待核实

| 事项 | 状态 |
| --- | --- |
| 抖音 CLI 官方公告原文（「12 月 3 日上线公告」） | 未找到官方链接；仅见媒体 M4 的截图文字 |
| 抖音 CLI 官方文档正文（`agent-cli/overview`） | 官方 sitemap 有路径，页面 SSR 为空，未取得正文 |
| 抖音 CLI 1.0.0–1.0.8 是否真实有人成功发布视频 | 未找到成功案例；M2 仅预演，M3 明确未发真实作品 |
| 抖音 CLI v1.0.12 是否还有未文档化的发布/灰度命令 | 发行包 Skill 文档与媒体实测均无；未运行二进制实测 |
| 抖音 CLI 登录默认权限「24 项」 | 媒体 M3 实测称 24 项；按 1.0.8 Skill 文档可数 23 个 scope，差异原因未核实 |
| 抖音 CLI 的发布命令是否受 OpenAPI「75 条/天」等配额约束 | 调用路径相同，但 CLI 文档未写；待核实 |
| 抖音 OpenAPI「能力实验室 > 代替用户发布内容到抖音」是否同样适用 SDK/H5 的 50 万注册资本、应用类型门槛 | 规范页面针对的是 SDK/H5 投稿；OpenAPI 接口页未写明；待核实 |
| 抖音 OpenAPI `video.create.bind` 对普通企业的实际通过率/准入条件 | 接口页只写「需要申请权限」，未列出具体审核标准 |
| 抖音视频 CLI/OpenAPI 的直播切片发布接口 | 未找到；`publish_clip` 是 slide（图集）参数，不是直播切片 |
| 抖音 CLI 是否后续恢复发布能力 | 截至 2026-12-24 版本接口 latest=1.0.12，无发布命令；后续待观察 |
| 微信公众号 `draft/add` 对个人订阅号的实际可用性 | 官方适用范围表标「公众号 ✔」，但无明文单独说明；待以后台接口权限/实测为准 |
| 微信公众号未认证企业账号的草稿箱权限 | 同表未排除，但无明文；待核实 |
| 微信视频号发布 API | 官方文档 API 列表未见，未找到任何官方相关文档/公告 → 无公开能力 |
| 小红书笔记/视频发布 API | 官方开放平台目录仅电商类，未找到 → 无公开能力 |
| B 站正式会员单日投稿上限 | 文档只写非正式会员 5 篇/日，正式会员上限未写 |
| 抖音 AI CLI（`bytedcli douyin-ai`）是否对外开放 | 文档要求公司内网 + bnpm，判断为字节内部工具；未找到对外申请入口 |

---

## 9. 来源索引

### 9.1 抖音（官方一手）

| 编号 | 标题/内容 | 链接 | 类型 |
| --- | --- | --- | --- |
| S1 | 抖音开放 CLI 安装指南 | https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/douyin-open-cli-installation-guide.md | 官方 CDN 文本 |
| S2 | 抖音CLI开放接口使用说明（生效 2026-12-05） | https://lf3-cdn-tos.draftstatic.com/obj/ies-hotsoon-draft/microapp/86028a46-aa98-44d8-96eb-7b6add11cbe9.html | 官方文本 |
| S3 | CLI 版本接口（latest_version 1.0.12） | https://open.douyin.com/api/douyin/v1/cli/version/ | 官方 API |
| S4 | CLI 发行目录（install.sh / install.ps1 / ZIP / SHA256SUMS） | https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli/ | 官方 CDN 发行包 |
| S5 | `douyin-open-cli` 1.0.0–1.0.12 发行包内 Skill 文档（`SKILL.md`、`references/*.md`） | 同 S4（如 `douyin-open-cli-1.0.12-windows-amd64.zip` 等） | 官方发行包文档 |
| S6 | 创建视频（`create_video`）OpenAPI 文档 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/video-management/douyin/create-video/video-create | 官方文档 |
| S7 | 上传视频（`upload_video`） | https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/video-management/douyin/create-video/upload-video | 官方文档 |
| S8 | 创建图文（`create_image_text`）与图片上传 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/video-management/douyin/create-image-text/create-image-text ；https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/video-management/douyin/create-image-text/image-upload | 官方文档 |
| S9 | 抖音发布能力使用规范 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/operation-standard/platform-capabilities/useclue | 官方文档 |
| S10 | 移动/网站应用能力申请及使用规范 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/operation-standard/platform-capabilities/usage-spec | 官方文档 |
| S11 | 用户授权能力开发使用规范 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/operation-standard/platform-capabilities/user-authorization-specifications | 官方文档 |
| S12 | 入驻开发者平台（主体类型与支持创建应用） | https://developer.open-douyin.com/docs/resource/zh-CN/developer/join/join-into-developer-platform | 官方文档 |
| S13 | 移动/网站应用概述（同一主体最多 10 个移动/网站应用） | https://developer.open-douyin.com/docs/resource/zh-CN/dop/overview/platform-introduction | 官方文档 |
| S14 | 名词解释（Scope 维度流量限制、OAuth 2.0、open_id 等） | https://developer.open-douyin.com/docs/resource/zh-CN/dop/overview/words-explain | 官方文档 |
| S15 | 抖音 AI CLI 使用文档（`bytedcli douyin-ai`，内部工具） | https://developer.open-douyin.com/docs/resource/zh-CN/ai-platform/advanced-usage/douyin-ai-cli-doc | 官方文档 |
| S30 | MCP 服务广场功能介绍 | https://developer.open-douyin.com/docs/resource/zh-CN/dop/ability/mcp-service/mcp-service-desc | 官方文档 |
| S31 | 官方文档站 `agent-cli/overview` 路径（SSR 正文为空） | https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/sdk/agent-cli/overview | 官方 sitemap 路径 |

### 9.2 微信公众号 / 视频号（官方一手）

| 编号 | 标题/内容 | 链接 | 类型 |
| --- | --- | --- | --- |
| S16 | 发布能力（订阅号指南 2026-03-08 最后编辑；服务号指南 2026-03-05 最后编辑） | https://developers.weixin.qq.com/doc/subscription/guide/product/publish.html （服务号版：https://developers.weixin.qq.com/doc/service/guide/product/publish.html ） | 官方文档 |
| S17 | 发布草稿 API（`freepublish/submit`） | https://developers.weixin.qq.com/doc/subscription/api/public/api_freepublish_submit （服务号版：https://developers.weixin.qq.com/doc/service/api/public/api_freepublish_submit ） | 官方文档 |
| S18 | 草稿管理和商品卡片（指南）+ 新增草稿 API（`draft/add`） | https://developers.weixin.qq.com/doc/subscription/guide/product/draft.html ；https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_add | 官方文档 |
| S19 | 上述接口的 Markdown 源（用于核对适用范围 JSON） | https://developers.weixin.qq.com/doc/subscription/api/public/api_freepublish_submit.md ；https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_add.md | 官方文档 |
| S20 | 视频号 · API 接口总览 | https://developers.weixin.qq.com/doc/channels/api/ | 官方文档 |

### 9.3 小红书（官方一手）

| 编号 | 标题/内容 | 链接 | 类型 |
| --- | --- | --- | --- |
| S21 | 小红书开放平台 · API 文档（前端入口） | https://open.xiaohongshu.com/document/api | 官方站点 |
| S22 | 开放平台文档目录接口（返回 11 个电商类目录） | https://open.xiaohongshu.com/api/doc/listNew | 官方接口 |
| S23 | 小红书大学开放平台 · 简介 / 快速开始 / 订单 API 摘要 | https://school.xiaohongshu.com/en/open/ ；https://school.xiaohongshu.com/en/open/quick-start/introduction.html ；https://school.xiaohongshu.com/en/open/package/summary.html | 官方文档 |

### 9.4 B 站（官方一手）

| 编号 | 标题/内容 | 链接 | 类型 |
| --- | --- | --- | --- |
| S24 | 开发者入驻（「暂未开通个人开发者的申请入驻」） | https://open.bilibili.com/doc/4/cbdcee3b-f57e-5c7b-cf27-83892fb811c4 | 官方文档 |
| S25 | 视频稿件提交（Scope `ARC_BASE`，需申请权限+用户授权） | https://open.bilibili.com/doc/4/f7fc57dd-55a1-5cb1-cba4-61fb2994bf0f | 官方文档 |
| S26 | 接口概览（文件 4GB、5 小时等技术规范） | https://open.bilibili.com/doc/4/1c4302da-8171-d036-5400-ca0dec077045 | 官方文档 |
| S27 | 账号授权（OAuth 2.0） | https://open.bilibili.com/doc/4/eaf0e2b5-bde9-b9a0-9be1-019bb455701c | 官方文档 |
| S28 | 用户端唤起粉端投稿（业务说明，需邮件报备） | https://open.bilibili.com/doc/4/58749206-f792-f442-9824-1d5f941633c3 | 官方文档 |
| S29 | 应用管理（接口权限申请） | https://open.bilibili.com/doc/4/7702bf71-673f-8085-e93f-2014917e0da7 | 官方文档 |

### 9.5 二手报道（今日头条，已读全文）

| 编号 | 标题 | 作者 | 发布时间 | 链接 |
| --- | --- | --- | --- | --- |
| M1 | 抖音刚刚开放 CLI，AI 助手可以帮你发视频、配分身了！ | 人人都是产品经理 · 特工宇宙 | 2026-12-05 14:32 | https://m.toutiao.com/article/7715704094521836032/ |
| M2 | 抖音Cli发布！疯狂实测后，我给你做了个开源skill！ | 人人都是产品经理 · 花叔 | 2026-12-05 14:03 | https://m.toutiao.com/article/7715696478693507594/ |
| M3 | 抖音CLI与Skill实测：离线分析可跑通，实时搜索仍待验证 | 今日头条 qtxwt | 2026-12-05 11:20 | https://m.toutiao.com/article/7715647565638697487/ |
| M4 | 过于强大、只能下架？抖音 CLI 权限腰斩。。 | 人人都是产品经理 · AI产品大峡谷 | 2026-12-06 13:41 | https://m.toutiao.com/article/7716062025096610330/ |

### 9.6 检索方法与局限

- 全部链接于 2026-12-24 通过 Python `requests` 直连抓取；今日头条文章正文通过移动端页面（iPhone UA）读取，发布时间取页面 JSON-LD 的 `datePublished`。
- 抖音开发者文档站部分页面为 SSR 空页（`window._SSR_DATA={"data":{}}`），包括 `agent-cli/overview`、`dop/ability/capability-lab`、多个 `dop/ability/content-management/*` 页面；这些路径只用来确认「存在/不存在」，不作为正文证据。
- 抖音 CLI 的版本时间来自发行 ZIP 的 HTTP `Last-Modified` 头；这是 CDN 对象时间，不能等同于官方公告发布时间。
- 微信公众号文档站旧地址（`/doc/offiaccount/...`）已 404 并迁移至 `/doc/service/...` 与 `/doc/subscription/...`，本报告使用迁移后的新地址。
- 本次未运行任何下载的可执行文件（`douyin-open-cli.exe` 未执行），CLI 命令与权限均来自官方发行包内 Skill 文档、官方安装指南与公开实测报道。
