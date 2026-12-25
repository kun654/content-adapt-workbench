# 海外主流内容平台官方发布 API 核实：YouTube、TikTok、X、Instagram、Facebook Pages、Threads、LinkedIn、Pinterest、Reddit

- 检索日期：**2026-12-24**（下文所有“检索日”均指该日期）。
- 目的：核实面向个人/小团队创作者的海外平台，是否有官方发布 API、个人开发者能否接入、授权方式、配额/费用、支持的内容类型。
- 证据分级：**官方文档一手**（含通过官方镜像/翻译代理/官方帮助中心 API 读取的官方页面）＞官方政策/条款；本次未依赖二手报道；推断会明确标注。
- 关键结论先行：**没有一家平台为“个人开发者做多平台自动发布工具”提供零门槛的一键接入**；但门槛差异很大。X、LinkedIn（个人）、YouTube 相对可自助；TikTok、Meta 系（Instagram/Facebook/Threads）、Pinterest、Reddit 均有审核、资质或合同要求。
- 说明：本次环境无法直连部分开发者站点，官方页面通过 `developers.google.cn` 镜像、Google Translate 代理（`*.translate.goog`，中文翻译）或 Reddit 帮助中心公开 Zendesk API 读取；未调用任何平台发布 API、未登录任何账号、未做实测发布。详见末尾“检索方法与局限”。

---

## 0. 核心发现（先看这几条）

1. **YouTube 当前官方文档明确：未验证 API 项目上传公开/不公开视频不再被强制私享，默认配额内不需要 API 合规审计**；默认配额为 100 次 `videos.insert`/天、10,000 units/天（其他端点）、100 次上传/分钟/项目。此前网上常见的“未审核只能传私享”说法与本次官方页面不一致（页面更新于 2026-11-23，列入待核实）。
2. **TikTok Direct Post 是审核制**：未通过 Content Posting API 审核时，所有 Direct Post 内容仅发布者自己可见，且《Content Sharing Guidelines》写明未审核客户端最多允许 5 个用户/24 小时发帖；上传草稿（Upload）由用户在 TikTok 内手动完成，不要求 Direct Post 审核，但每用户 24 小时最多 5 条待发草稿。
3. **X API 已改为按量付费、无订阅**：`POST /2/tweets` 每条 $0.015；**含 URL 的帖子每条 $0.200**；新账户首购可获 $20 信用额，首次自动充值再匹配最高 $50，90 天有效；自助注册即可（官方 Getting Access 页面未提人工审核），但引用的帖子（quote）需要 Enterprise 方案。
4. **Meta 系分水岭是“只服务自己/受管理账号”还是“服务外部创作者”**：Instagram 只服务自己或受管理账号可用 Standard Access、不要求 App Review；服务外部创作者需 Advanced Access = App Review + Business Verification。Instagram 专业账号（Business/Creator）是硬性要求；Facebook Pages 只能发 Page，不能发个人主页；Threads 面向非测试用户需 App Review 并发布应用。
5. **LinkedIn 个人发帖相对最友好**：Share on LinkedIn 为自助产品，`w_member_social`，会员 150 次/天、应用 100,000 次/天；公司页发帖需申请 Community Management API（审核制，Development tier 有 500 次/应用/24h、100 次/成员/24h 限制）。
6. **Pinterest、Reddit 门槛最高**：Pinterest 需先审 Trial、再凭 OAuth 视频演示审 Standard，Trial 阶段 Pin/Board 仅自己可见且 1000 请求/天；Reddit 需审批，Responsible Builder Policy 要求应用优先用 Devvit、外部程序化活动仅限明确批准用例，商业用途需书面批准/合同，免费层为 100 QPM/OAuth 客户端。
7. **对 19 元/月产品的直接冲击**：若做官方 API 自动发布，X 仅“带链接帖子”就 $0.20/条，约 13 条即可吃掉 19 元月费（按约 7.1–7.3 汇率粗算，推断）；TikTok/Meta/Pinterest/Reddit 的审核与资质成本则不是月费能覆盖的。海外多平台自动发布**不是“个人开发者可无门槛做完”的功能**。

---

## 1. YouTube

### 1.1 官方发布 API 与端点
- 产品：**YouTube Data API v3**，方法 `videos.insert`；上传 URI `POST https://youtube.googleapis.com/upload/youtube/v3/videos`，必须用媒体上传（metadata-only 请求会 400）。[YT1]
- 可写字段：`snippet`、`status` 等；`status.privacyStatus` 可设 `public`/`unlisted`/`private`，省略时默认 `public`。最大文件 256 GiB，接受 `video/*`、`application/octet-stream`。[YT1]

### 1.2 准入条件与授权
- 个人/小团队：Google 账号创建 Google Cloud 项目、启用 YouTube Data API、创建 OAuth 2.0 客户端即可；**文档未要求企业资质**。
- OAuth 2.0：scope `https://www.googleapis.com/auth/youtube.upload`；用户授权其自己的频道。[YT3]
- 面向公众的应用：官方 OAuth 文档说明，公开应用使用访问用户数据的 scope 必须完成 Google 验证流程；未验证时会出现 “unverified app” 提示。[YT5]
- 配额审计：默认配额内无需 API Compliance Audit 即可上传公开/不公开视频；**只有申请超过默认配额才必须先完成审计**。[YT2]

### 1.3 配额、频控与费用
- 默认配额：`100` 次 `search.list`、`100` 次 `videos.insert`、其余所有端点合计 `10,000` units/天；`videos.insert` 使用独立的 Video Uploads 配额桶，每次 1 unit，默认 **100 次上传/天、100 次/分钟/项目**。[YT2][YT1]
- 超过默认配额：需提交 “YouTube API Services - Audit and Quota Extension Form”，完成合规审计后才能申请。[YT2]
- 费用：官方页面未列出 API 调用费；在默认配额内不收费（未找到收费表）。
- 页面更新时间：`videos.insert` 参考 2026-12-03；配额与审计 2026-11-23；上传指南 2026-11-23；OAuth 文档 2026-12-10。[YT1][YT2][YT3][YT5]

### 1.4 支持的内容类型
- **视频**：长视频与短视频（Shorts 形态通过视频上传；本次未找到 Shorts 专属发布端点或单独配额）。
- **不支持**：图片、纯文字、社区动态/投票等；Data API v3 的发布能力为视频上传，未找到图片/文字帖发布接口。
- 元数据可带标题、描述、标签、分类、隐私状态、缩略图（`thumbnails.set`）等。

### 1.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：可以（自己频道）**；工具面向公众需 OAuth 验证，默认 100 上传/天；**当前官方文档不再要求 API 合规审计才能公开上传**（默认配额内）。

---

## 2. TikTok

### 2.1 官方发布 API 与端点
- 产品：**Content Posting API**，两种模式：
  - **Direct Post**：`POST /v2/post/publish/video/init/`（视频）、`POST /v2/post/publish/content/init/`（图片，`post_mode=DIRECT_POST`、`media_type=PHOTO`），发布前须 `POST /v2/post/publish/creator_info/query/` 获取创作者信息。[TT1]
  - **Upload（草稿）**：`POST /v2/post/publish/inbox/video/init/`，内容进入用户 TikTok 收件箱，由用户在 TikTok 内编辑并发布。[TT2][TT3]
  - 状态：`POST /v2/post/publish/status/fetch/`，可用 `publish_id` 查询；也可用 webhook。[TT1]
- 授权：TikTok Login Kit，OAuth 2.0；Direct Post 用 `video.publish`，草稿用 `video.upload`；应用必须获批对应 scope。[TT1][TT2]

### 2.2 准入条件与审核
- 应用：在 TikTok for Developers 注册应用，添加 Content Posting API 产品；用 Direct Post 还必须在产品设置中打开 Direct Post。[TT1][TT2]
- **Direct Post 审计（关键）**：
  - 文档明确：“**Until your app passes the Content Posting API audit, every direct post is restricted to private viewing**”；通过审核后才按用户选择的隐私级别发布。[TT1]
  - 《Content Sharing Guidelines》进一步写明：未审核 API Client 最多允许 **5 个用户/24 小时**发帖，且账号/内容须为私享；已审核客户端仍受 24 小时活跃创作者上限约束，该上限按审计申请时提交的用量预估设定。[TT4]
  - 审计申请页为 `https://developers.tiktok.com/application/content-posting-api`，本次访问要求登录，具体表单字段/通过标准/SLA 未取得。[TT5]
- 草稿（Upload）：
  - 需要 `video.upload` scope获批；未要求 Direct Post 审核；每用户每 24 小时最多 **5 条未发布草稿**，超出报 `spam_risk_too_many_pending_share`。[TT2][TT3]
  - 用户必须在 TikTok 内手动完成发布；这不是“完全自动发布”。[TT3]
- 主体资质：官方文档未要求企业主体；但要求应用不是仅测试用途、面向广泛用户，且需符合 Content Sharing Guidelines（展示创作者昵称、用户手动选择隐私与互动设置、预览、明确同意、无推广水印等）。[TT4]
- 页面时间：Direct Post、概览、草稿页均更新于 2026-12-16；Content Sharing Guidelines 更新于 2026-11-30。[TT1][TT2][TT3][TT4]

### 2.3 配额、频控与费用
- 每日发帖上限：TikTok 对每用户、每应用设每日上限，但文档未给出通用数值；未审核 Direct Post 客户端最多 5 用户/24h；已审核客户端的 24 小时活跃创作者上限按审计时的用量预估。[TT2][TT4]
- 草稿：5 条待发布草稿/用户/24h。[TT3]
- 费用：未找到 API 收费说明（免费申请）。

### 2.4 支持的内容类型
- **视频**：`FILE_UPLOAD`（分块上传）或 `PULL_FROM_URL`（需验证域名/URL 前缀）；64 MB 以内可单块上传；`upload_url` 有效 1 小时。[TT1]
- **图片（照片）**：Direct Post 和草稿均支持；**只能 `PULL_FROM_URL`**，最多 35 张图片 URL，需设置封面索引 `photo_cover_index`，所有 URL 必须在已验证的域名/URL 前缀下；草稿照片要求用户 TikTok App ≥31.8。[TT1][TT2]
- 纯文字：不支持；视频/图片可带标题/描述。
- 其他：`post_info` 可设隐私、评论/合拍/拼接开关、封面时间、AI 生成内容声明（依文档字段）等；商业内容披露有额外 UX 要求。[TT1][TT4]

### 2.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核（公开 Direct Post）**；未审核时只能私享且最多 5 用户/24h；草稿上传可作为“半自动”官方路径，但用户需在 TikTok 内点发。

---

## 3. X（Twitter）

### 3.1 官方发布 API 与端点
- 产品：**X API v2**，`POST /2/tweets`（Create or Edit Post）；媒体先经上传接口（Upload Media / Initialize Media Upload 等）获得 `media_id`，再在 `media.media_ids` 中附加。[X4]
- 长文：**Articles API**，`POST /2/articles/draft` 创建草稿，`POST /2/articles/{article_id}/publish` 发布；支持富文本、嵌入帖子、链接和图片，正文为 DraftJS `content_state`。[X7]
- 授权：OAuth 2.0 Authorization Code Flow with PKCE（推荐；新应用禁用 OAuth 1.0a，后者计划 2027-03-31 退役）；发布需用户上下文 token 与 `tweet.write`，另需 `tweet.read`、`users.read`；如需刷新 token 则加 `offline.access`；无 `offline.access` 时 access token 默认 2 小时有效。[X2][X8][X4]

### 3.2 准入条件与审核
- **自助注册**：用 X 账号登录 Developer Console，接受 Developer Agreement，填写用途，创建应用并获取凭据；官方 Getting Access 页面未列出人工审核或企业资质要求。[X2]
- 付费：按量购买 credits；无订阅；无持续免费层（需先购买 credits）。[X1]
- 限制：引用他人帖子（`quote_tweet_id`）需要 **Enterprise** 方案，不可在自助 pay-per-use 档使用。[X4]

### 3.3 配额、频控与费用
- 费用（检索日 2026-12-24 官方定价页）：
  - `Post: Create`：**$0.015/请求**；
  - `Post: Create (with URL)`：**$0.200/请求**；
  - `Content: Manage`、`Media Metadata`：$0.005/请求；`User Interaction: Create` $0.015/请求。[X1]
  - 免费信用额：新账户添加合格卡并完成首次购买获 **$20**；首次自动充值成功再匹配，最高 **$50**（总计最高 $70）；90 天有效；官方注明该激励正在逐步推出。[X3]
  - 官方声明“无订阅、按量计费”，当前页面未列出旧 Free/Basic/Pro 月订阅档；定价可能变更，以 Developer Console 为准。[X1]
- 频控：`POST /2/tweets` 为 **10,000/24h/应用**、**100/15min/用户**；付费计划的读取上限为每月 300 万条 Post reads（与发帖无关）。[X5][X6]
- 页面未标注“Last updated”；检索日 2026-12-24。

### 3.4 支持的内容类型
- **文字**：Post 文本最多 280 字符，除非账号有 X Premium；支持投票、回复、引用（Enterprise）、社区发帖、AI 披露、付费合作披露等字段。[X4]
- **媒体**：最多 20 张照片、1 个 GIF 或 1 个视频；视频上限按发帖账号 Premium/认证状态：默认 20 分钟、512 MB；X Premium/认证 6 小时、16 GB。[X4]
- **长文**：Articles API（富文本、嵌入帖子、链接、图片）。[X7]
- 注：媒体上传本身的计费（各步骤是否均计费）未在定价页逐项列明，建议按 Console 实际账单核对（列入待核实）。

### 3.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：可以（自助付费）**；无审核但发帖按条收费，**含链接帖子 $0.20/条**，对以“带链接分发”为主的产品成本极高。

---

## 4. Instagram

### 4.1 官方发布 API 与端点
- 产品：**Instagram Platform — Content Publishing**：
  - 创建容器：`POST /<IG_ID>/media`（单图/视频/Reels/Stories/轮播子项）
  - 发布：`POST /<IG_ID>/media_publish`（传 `creation_id`）
  - 查询容器状态：`GET /<IG_CONTAINER_ID>?fields=status_code`
  - 查询配额：`GET /<IG_ID>/content_publishing_limit`[IG2][IG6]
- 媒体：必须托管在公开可访问服务器（Meta 会抓取 URL）；大视频可用 `rupload.facebook.com` 的 resumable upload（仅 Facebook Login for Business 支持）。[IG2]
- 授权：OAuth 2.0（Meta 登录/Instagram 登录/Facebook Login for Business）；不同登录方式对应不同权限：
  - Unified Login：`instagram_business_basic`、`instagram_business_content_publish`
  - Instagram Login：`instagram_business_basic`、`instagram_business_content_publish`
  - Facebook Login：`instagram_basic`、`instagram_content_publish`、`pages_read_engagement`[IG2][IG1]

### 4.2 准入条件与审核
- **账号**：必须是 Instagram **专业账号（Business 或 Creator）**；个人账号不能发布。[IG1][IG2]
- 三种接入方式（2026-10 官方概览）：[IG1]
  - **Instagram API with Unified Login**（推荐新集成）：可用 Instagram 或 Facebook 登录，**不要求 Facebook Page**；但要求应用由 **business portfolio** 拥有，面向无应用角色的客户需 Advanced Access + App Review + 应用处于 Live 模式；客户需能访问拥有该 Instagram 资产的 business portfolio。[IG1][IG5]
  - **Instagram API with Instagram Login**：不要求 Facebook Page；需 Business 类型应用；Advanced Access 需 App Review。[IG1][IG4][IG3]
  - **Instagram API with Facebook Login**：要求 Instagram 专业账号关联 Facebook Page；用户需具备 Page 管理员等效权限。[IG1]
- **Standard vs Advanced Access**：[IG1][IG3]
  - Standard Access：默认级别，仅服务自己或自己管理的账号/有应用角色的用户时足够，**不需要 App Review**。
  - Advanced Access：服务不归自己管理的 Instagram 专业账号、且用户没有应用/业务组合角色时必须；**需 App Review + Business Verification**。
  - App Review 需提供可外部测试的应用、隐私政策、用例说明、逐步测试指引、每个权限的录屏等。[IG3]
- 其他：若关联 Facebook Page 需要 Page Publishing Authorization（PPA），完成前不能发布；PPA 可能在接入后新增要求，建议提示用户预先完成。[IG2]
- 页面时间：概览 2026-10-29；Content Publishing 2026-10-20；App Review 2026-06-30；Instagram Login 入门 2024-12-02；Unified Login 资格页 2026-12-03。[IG1][IG2][IG3][IG4][IG5]

### 4.3 配额、频控与费用
- **发布配额冲突（官方文档自身不一致，按保守值规划）**：
  - Content Publishing 指南“Rate Limit”段落：每 Instagram 账号 **100 条 API 发布帖子/24 小时滚动窗口**，轮播算一条。[IG2]
  - 同一指南“Carousel”段：每账号 **50 条发布帖子/24 小时**。[IG2]
  - `content_publishing_limit` 参考（2024-07-23）：`quota_total` 当前为 **50**，`quota_duration` 为 86400 秒。[IG6]
  - 建议：按 50 条/24h 保守估算，并以 `GET /<IG_ID>/content_publishing_limit` 实际返回为准。
- 费用：未找到 API 收费说明（免费申请，成本在审核/资质）。

### 4.4 支持的内容类型
- 单图、视频、Reels、轮播（最多 20 张图片/视频混合）、Stories（`media_type=STORIES`）。[IG2]
- 限制：图片仅支持 JPEG；不支持滤镜、购物标签；不支持纯文字发帖；可设 AI 生成内容披露参数 `is_ai_generated`。[IG2]
- 支持 Trial Reels（先只推给非粉丝）。[IG2]

### 4.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核（服务外部创作者时）；仅自己/受管理账号可以（Standard Access）**。必须专业账号；工具化服务他人需 Company/Business Verification，这是个人开发者做通用工具的主要门槛。

---

## 5. Facebook Pages

### 5.1 官方发布 API 与端点
- 产品：**Pages API + Video API + Reels Publishing API + Facebook Stories API**：
  - 文本/链接/定时：`POST /<page_id>/feed`（`message`、`link`、`published`、`scheduled_publish_time`）。[FB2]
  - 照片：`POST /<page_id>/photos`。[FB2]
  - 视频：Video API（可本地文件上传/Resumable Upload 后发布到 Page）。[FB2][FB4]
  - Reels：`POST /<page_id>/video_reels`（初始化上传会话→上传→发布）。[FB5]
  - Page Stories：照片故事 / `POST /<page_id>/video_stories`（视频故事）。[FB6]
- 授权：Facebook Login / Facebook Login for Business，OAuth 2.0；获取 Page access token；用户需在 Page 上有 `CREATE_CONTENT`、`MANAGE`、`MODERATE` 任务（管理员拥有全部任务）。[FB1][FB2]
- 权限：`pages_manage_posts`、`pages_read_engagement`、`pages_show_list` 等；视频另需 `publish_video`；Page Stories 需要 `pages_manage_posts`、`pages_read_engagement`、`pages_show_list`（视频另需 `publish_video`）。[FB2][FB5][FB6]

### 5.2 准入条件与审核
- **只能发 Facebook Page，不能发个人主页**（Pages API 明确是“as the Page”）。[FB2]
- **App Review**：Pages API 概览写明“所有 Page 相关权限和功能在应用上线前必须通过 App Review”；处于 Development Mode 的应用可向有应用角色的用户请求任意权限。[FB1]
- 因此：只给自己的 Page 用、且仅应用角色用户使用，可在开发模式绕过审核；面向外部创作者的通用工具必须通过 App Review。
- Business Verification 是否额外强制：本次在 Pages 文档中未找到明文要求（列入待核实）。

### 5.3 配额、频控与费用
- Reels：**30 条 API 发布 Reels/24 小时滚动窗口**（在 `POST /{page_id}/video_reels` 发布时强制）。[FB5]
- 普通 Page 帖/照片/视频的 API 级限额：本次未取得官方具体数值（Meta Graph API rate limiting 页面本次无法正常读取/路径 404，列入待核实）。
- 定时帖：`scheduled_publish_time` 须在请求时间后 **10 分钟至 30 天**之间。[FB2]
- 费用：未找到 API 收费说明（免费申请）。

### 5.4 支持的内容类型
- 文本、链接、照片、视频、Reels、Page Stories（照片/视频；视频故事 ≤60 秒）；支持定时发布。[FB2][FB5][FB6]
- 无纯文本“短文”以外的个人社交帖；仅 Page 身份。

### 5.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核（面向外部 Page 生产使用）**；仅自己的 Page + 开发模式可自用；不适合作为“个人主页自动发布”方案。

---

## 6. Threads

### 6.1 官方发布 API 与端点
- 产品：**Threads API**：创建容器 `POST /{threads-user-id}/threads`，发布 `POST /{threads-user-id}/threads_publish`；域名可用 `graph.threads.com` 或 `graph.threads.net`。[TH1][TH3]
- 授权：OAuth 2.0，Threads user access token；short-lived token 1 小时，可换 long-lived token 60 天并可刷新；权限 `threads_basic`（所有端点）+ `threads_content_publish`（发布）；管理回复另需 `threads_manage_replies` 等。[TH2]
- 权限授予：公开资料用户的授权 90 天有效，可续期；私密资料用户授权不能延长，过期需重新授权。[TH2]

### 6.2 准入条件与审核
- Meta 应用选择 **Threads use case**；创建应用后有独立 Threads App ID/Secret。[TH2]
- 测试：可邀请 Threads Tester；测试者可随时授权。[TH2]
- **面向其他用户**：文档明确“对于没有应用角色的用户，每个权限必须先通过 App Review，且应用必须发布（published）”。[TH2]
- 账号要求：Threads 个人账号即可；未在文档中看到 Business 账号或 Facebook Page 要求。**2027-03-22 起，仅公开且 18+ 的 profiles 才能使用 Threads API**。[TH1]
- Business Verification 是否必需：Threads 文档未说明（列入待核实）。
- 页面时间：概览 2025-12-22；Get started 2026-06-30；Posts 与 Publishing 参考 2026-12-09。[TH1][TH2][TH3][TH4]

### 6.3 配额、频控与费用
- 发帖：**250 条 API 发布帖子/滚动 24 小时/账号**；轮播算一条。[TH1]
- 回复：1,000 条/24h/账号；删除：100 条/24h；位置搜索：500 次/24h。[TH1]
- API 调用量：按应用-用户对计算，24 小时内 `4800 × 曝光数`（曝光数最低按 10 计）；另有 CPU 时间限制。[TH1]
- 查询接口：`GET /{threads-user-id}/threads_publishing_limit`。[TH1]
- 费用：未找到 API 收费说明。

### 6.4 支持的内容类型
- 文字帖（≤500 字符）、图片（JPEG/PNG，≤8 MB）、视频（MOV/MP4，≤5 分钟、≤1 GB，推荐 9:16）、轮播（2–20 个子项）。[TH1][TH3]
- 其他：投票、剧透遮罩、文字附件、引用、转发、回复；媒体 URL 必须在公开服务器。[TH2][TH3]
- 无文本以外的“文章”长文能力（Threads 本身以短文为主）。

### 6.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核（服务非测试用户）**；个人账号可用，但需 App Review + 发布应用；250 条/24h；2027-03-22 起限制为公开 18+ 账号。

---

## 7. LinkedIn

### 7.1 官方发布 API 与端点
- 新产品：**Posts API**，`POST https://api.linkedin.com/rest/posts`；需请求头 `Linkedin-Version: YYYYMM` 与 `X-Restli-Protocol-Version: 2.0.0`；返回 `x-restli-id` 作为 Post ID。[LI1]
- 旧版但仍提供文档：**Share on LinkedIn**，`POST https://api.linkedin.com/v2/ugcPosts`（Posts API 文档称其替代 `ugcPosts`）。[LI5][LI1]
- 授权：OAuth 2.0（3-legged member permissions）；权限：
  - `w_member_social`：代表已认证会员发帖/评论/点赞。
  - `w_organization_social`：代表公司页发帖，限该会员拥有公司页角色；需 Community Management API。[LI1][LI2]

### 7.2 准入条件与审核
- **个人会员发帖**：Developer Portal 给应用添加 **Share on LinkedIn** 产品即可获得 `w_member_social`；官方将 Share on LinkedIn 列为“自助式（self-serve）API 产品，按申请提供”，未找到人工 App Review 的说明；OAuth 2.0 授权。[LI5][LI2]
- **公司页发帖**：Community Management API 是 **vetted product**，须申请，默认给 Development tier；升级 Standard tier 需单独申请并提交用例录屏；`w_organization_social` 要求会员在公司页有相应角色（如 ADMIN、CONTENT_ADMIN、DIRECT_SPONSORED_CONTENT_POSTER 等）。[LI2][LI4][LI1]
- 个人开发者是否能注册应用/是否必须关联公司 Page：本次官方文档未明确说明（列入待核实）。

### 7.3 配额、频控与费用
- Share on LinkedIn 日限额（UTC 日）：**150 次/成员**、**100,000 次/应用**。[LI5]
- Community Management API：
  - Development tier：**500 次 API 调用/应用/24h**、**100 次 API 调用/成员/24h**；所有 API 的 batch_get 不允许；Webhook 推送禁用；需在 12 个月内完成集成与测试。[LI2]
  - Standard tier：官方描述为“全功能、无限制”（仍可能受底层通用限流约束，列入待核实）。[LI2]
- 费用：未找到 API 收费说明（免费申请）。
- 页面时间：Posts API 2026-05-13；Increasing Access 2026-10-19；Marketing 概览与 Community Management 概览 2026-05-15；Share on LinkedIn 2025-02-05（较旧，需注意与新版 Posts API 的差异）。[LI1][LI2][LI3][LI4][LI5]

### 7.4 支持的内容类型
- Posts API 内容类型（Organic 支持）：纯文本、图片、视频、文档、文章链接（Article）、多图（MultiImage）、投票（Poll）、Celebration；**轮播（Carousel）仅支持赞助内容，Organic 不支持**。[LI1]
- Share on LinkedIn（`ugcPosts`）：文本、URL 分享（ARTICLE）、图片、视频（需先 register/upload 资产）。[LI5]
- 文章链接不会自动抓取 URL 预览，需自行提供缩略图、标题、描述。[LI1]

### 7.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：个人发帖可以（自助 Share on LinkedIn）；公司页需审核（Community Management API）**；个人发帖 150/成员/天，应用 100,000/天。

---

## 8. Pinterest

### 8.1 官方发布 API 与端点
- 产品：**Pinterest API v5**，创建 Pin：`POST /v5/pins`；`board_id` 或 `board_section_id` 必须为 operation user 拥有；字段包含 `title`（≤100）、`description`（≤800）、`link`（≤2048）、`alt_text`（≤500）、`media_source`、`ai_disclosures` 等。[PI4]
- 媒体：`media_source` 支持 `image_base64`、`image_url`、`video_id`（视频先上传获得 ID）、`multiple_image_base64`、`multiple_image_urls`（多图/轮播）；产品 Pin 的 `pin_url` 仅 beta 用户。[PI4]
- 授权：OAuth 2.0（`pins:read`、`pins:write`、`boards:read`、`boards:write`）或 `client_credentials`（参考中列出两种 security 方案）。[PI4][PI5]

### 8.2 准入条件与审核
- 管理员账号：官方 Getting Started 要求“登录或创建 **business account**”来管理应用，并验证邮箱、接受 Developer Terms。[PI1]
- 注册应用 → 提交 **Trial access** 请求 → Pinterest 人工审核（可能通过/拒绝）。[PI1]
- Standard access（面向生产/其他用户）：需先已获 Trial；提交应用完成 OAuth 流程的视频录屏（可用终端/Postman 录制）；Pinterest 审核。Trial 阶段创建的 Pin/Board **仅创建者可见（sandbox）**。[PI2]
- 页面未标注更新时间；检索日 2026-12-24。

### 8.3 配额、频控与费用
- Trial access：**1,000 次 API 请求/天/应用**（全部 API 通用限额）；分类限额如 `org_write` 300 次/天/应用。[PI3]
- Standard access：**100 次请求/秒/用户/应用**（全部 API）；分类如 `org_write` 100 次/分钟/用户/应用。[PI3]
- 费用：未找到 API 收费说明（主要门槛是审核与账号类型）。

### 8.4 支持的内容类型
- 图片 Pin（JPEG/PNG，URL 或 Base64）、视频 Pin（`video_id`）、多图/轮播；标题/描述/链接/替代文本/AI 披露；不支持纯文字 Pin。[PI4]
- 需要先有 Board 或 Board section。

### 8.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核**；必须先以 business account 注册应用并获 Trial；Trial 的 Pin 仅自己可见，公开生产需 Standard 审核（含 OAuth 视频演示），100 请求/秒/用户/应用。

---

## 9. Reddit

### 9.1 官方发布 API 与端点
- 产品：**Reddit Data API**，`POST /api/submit`；参数包括 `sr`（subreddit）、`title`（≤300 字符）、`kind`（`link`、`self`、`image`、`video`、`videogif`）、`url`、`text` 或 `richtext_json`、`video_poster_url`、`nsfw`、`spoiler`、`flair_id` 等。[RD1]
- 授权：OAuth 2.0；文档明确“Reddit 要求 OAuth 进行认证”；提交帖使用 `submit` scope；必须使用唯一、描述性的 `User-Agent`（格式建议 `<platform>:<app ID>:<version> (by /u/<username>)`）；未认证流量会被阻断。[RD2][RD1]
- 数据/接口：Data API 文档为旧文档但仍在线，官方页面提醒其中部分信息可能过时，以 Data API Terms、Developer Terms、Responsible Builder Policy 为准。[RD2]

### 9.2 准入条件与审核
- **审批**：Responsible Builder Policy 要求“**You must request access and get explicit approval before accessing any Reddit data**”；不得隐瞒访问方式或注册多个账号重复申请。[RD4]
- 应用开发：Responsible Builder Policy 要求应用开发者使用 Reddit 的 **Developer Platform（Devvit）**；“Devvit 之外的编程活动严格限于明确批准的用例（explicitly approved use cases）”。这意味着外部自动发帖工具不是默认允许的形态，需单独获批。[RD4]
- 商业用途：Data API Terms 要求商业用途、超出限流或条款未明确允许的用途必须与 Reddit 签单独协议；未经书面明确批准不得商业化、转售、出租或从 Data API 获利。[RD5][RD3]
- 非商业数据 API：官方指引为“非商业用途可在此注册”，但需通过 App Review 才能获批；研究仅限 Reddit for Researchers 项目。[RD3][RD4]
- 内容规则：禁止自动化 spam、跨 subreddit 重复/实质相似内容；发帖须遵守各 subreddit 规则（提交接口只负责投递，不代表会被允许）。[RD4]
- 页面时间：Developer Platform & Accessing Data 更新于 2026-12-18；Data API Wiki 更新于 2026-12-19；Responsible Builder Policy 更新于 2026-12-22。[RD3][RD2][RD4]

### 9.3 配额、频控与费用
- 免费获批访问：**100 queries per minute（QPM）/OAuth client id**，按约 10 分钟窗口取平均以支持突发；免费访问的 chat 另有 2,000 条/天/接收者、3,000 条/天总量限制。[RD2]
- 需监控响应头：`X-Ratelimit-Used`、`X-Ratelimit-Remaining`、`X-Ratelimit-Reset`。[RD2]
- 费用：Reddit 同时提供免费与付费访问；“使用是否付费取决于访问方式与用途”；商业用途需合同；未找到面向个人开发者的自助付费档位和公开报价。[RD3][RD5]

### 9.4 支持的内容类型
- 文字/自帖（`self`）、链接（`link`）、图片（`image`）、视频（`video`）、GIF 视频（`videogif`）；标题最长 300 字符；支持 markdown 或 `richtext_json`。[RD1]
- 不支持跨社区“一键批量群发”式 spam；每个 subreddit 规则与反自动化规则必须单独遵守。[RD4]

### 9.5 小结
- **个人创作者/个人开发者能否通过官方 API 自动发布：需审核（商业另需书面批准/合同）**；免费层 100 QPM/客户端，但外部自动发布工具能否获批高度不确定，合规风险高，建议不作为首批支持平台。

---

## 10. 速查表

| 平台 | 个人创作者/个人开发者能否通过官方 API 自动发布 | 成本/门槛一句话 |
| --- | --- | --- |
| **YouTube** | **可以**（自己频道；公开应用需 Google OAuth 验证） | 免费；默认 100 次上传/天、100 次/分钟/项目；公开/不公开视频在默认配额内无需 API 合规审计（官方页面 2026-11-23） |
| **TikTok** | **需审核**（公开 Direct Post）；草稿上传为半自动 | 免费；未过审 Direct Post 仅私享、最多 5 用户/24h；草稿最多 5 条/用户/24h 且用户在 TikTok 内点发 |
| **X（Twitter）** | **可以**（自助付费；官方页面未列人工审核） | 按量：$0.015/条；**含 URL $0.200/条**；新账户首购 $20 信用额 + 首次自动充值匹配最高 $50（90 天有效）；quote 需 Enterprise |
| **Instagram** | **需审核**（服务外部创作者）；仅自己/受管理账号可用 Standard | 免费；必须专业账号；服务他人需 Advanced Access = App Review + Business Verification；发布限额文档写 100/24h 但参考与轮播段写 50/24h（需按 API 实际 quota 核实） |
| **Facebook Pages** | **需审核**（生产使用）；仅 Page，不含个人主页 | 免费；Page 权限上线前需 App Review；Reels 30 条/24h；Page Stories/视频/图片/文字均可；普通帖 API 限额未取得 |
| **Threads** | **需审核**（服务非测试用户） | 免费；需 Threads use case 应用 + App Review + 应用发布；250 条/24h；2027-03-22 起仅公开 18+ 账号可用 API |
| **LinkedIn** | 个人会员发帖 **可以**（自助 Share on LinkedIn）；公司页 **需审核** | 免费；会员 150 次/天、应用 100,000 次/天；公司页走 Community Management API（Development tier 500 次/应用/24h、100 次/成员/24h） |
| **Pinterest** | **需审核** | 免费；须 business account + Trial 审核（Trial 的 Pin/Board 仅自己可见、1,000 请求/天）；生产用 Standard 需 OAuth 视频演示审核，100 请求/秒/用户/应用 |
| **Reddit** | **需审核**（商业另需书面批准/合同） | 免费层 100 QPM/OAuth 客户端（仅获批非商业）；外部自动化需明确获批（官方要求应用用 Devvit）；商业需单独合同 |

> 说明：没有任何一家平台在官方文档中明文写“个人开发者禁止申请”；上表“需审核/可以”指官方流程的实际可自助程度。Instagram/Facebook 的 Business Verification、Pinterest 的 business account、Reddit 商业合同、TikTok 审核在实操中可能要求企业/团队主体，需按具体申请表单核实。

---

## 11. 对一个面向个人创作者的海外多平台发布工具的可行性含义（推断）

> 以下为基于上述官方文档的产品判断，不是平台官方结论。

### 11.1 可行性分层

- **第一层：个人/小团队可自助接入（无企业资质要求；YouTube 公开应用另有 OAuth 验证）**
  - **X**：注册开发者账号、购 credits、OAuth 2.0 PKCE；但发帖按条计费，含链接 $0.20/条；`quote` 要 Enterprise。
  - **LinkedIn 个人会员发帖**：Share on LinkedIn 自助产品、`w_member_social`、150 条/成员/天；只能以会员本人身份，不能代公司页。
  - **YouTube**：Google OAuth + `youtube.upload`；默认 100 次上传/天/项目；公开应用需 Google OAuth 验证；只支持视频；当前官方页面说明默认配额内公开上传无需 API 审计。
- **第二层：需要 App Review / 审计，但无强制“企业”明文要求**
  - **Threads**：可先用 testers 验证，服务外部用户需 App Review + 应用发布；250 条/24h；2027-03-22 起需公开 18+ 账号。
  - **TikTok**：Direct Post 公开需 Content Posting API audit；未过审只能私享且最多 5 用户/24h；可先用草稿 Upload（用户在 TikTok 内点发）做半自动。
- **第三层：需要企业资质/商业验证或合同**
  - **Instagram**：服务外部创作者需 Advanced Access = App Review + Business Verification；Unified Login 还要求应用归属 business portfolio。
  - **Facebook Pages**：生产使用需 App Review；只支持 Page，不支持个人主页；Business Verification 要求本次未在 Pages 文档中明确看到（待核实）。
  - **Pinterest**：Trial/Standard 两级审核；Trial 的 Pin 对外不可见（仅创建者可见）；生产需 Standard + OAuth 视频演示。
  - **Reddit**：审批 + 外部自动化仅限明确获批 + 商业合同；自动发布合规风险最高。

### 11.2 对产品路线和成本的含义

1. **不能承诺“个人开发者一键接入全部海外平台”**：更现实的产品是“按平台能力显示可连接/待审批/仅草稿/不支持”，并把 Meta 系、TikTok、Pinterest、Reddit 的审核与资质作为单独的接入前置条件。
2. **MVP 可考虑的平台组合**：
   - **YouTube + X + LinkedIn 个人**：个人/小团队可自助跑通，覆盖视频、短文/链接、职业内容三类海外常用形态。
   - **TikTok 先做草稿/半自动**：用 `Upload`（`video.upload`）把视频送到用户 TikTok 收件箱，用户在 App 内完成发布；不要求 Direct Post 审计，但需清楚告知用户“最后一步在 TikTok 完成”，并遵守 5 条/24h 上限。
   - **Instagram / Facebook Pages**：若只服务工具方自己或受管理账号，可先用 Standard Access（IG）或 Development Mode（Pages）；要做“面向外部创作者的 SaaS”，需准备企业主体、Business Verification、隐私政策、录屏与用例材料，投入显著高于 X/LinkedIn/YouTube。**Threads** 可先用 testers 联调，面向外部用户需 App Review 并发布应用。
   - **Pinterest / Reddit**：建议后置；Pinterest 适合图文分发场景但审核路径长，Reddit 的审批与反自动化政策使其不适合作为通用“一键分发”卖点。
3. **单位经济性（推断）**：
   - X 的 $0.20/条含链接帖子意味着“链接分发”是可变成本，不是固定成本。按 19 元/月、汇率约 7.1–7.3 粗算（$2.6–$2.7），约 **13 条含链接 X 帖子/月**即可吃掉全部月费，尚未计其他平台/媒体上传/支付通道成本。因此若使用官方 X API，必须要么限制 X 链接帖配额、要么把 X 成本单独计费、要么不把“X 自动发布”放进 19 元包月无限量。
   - 其余平台大多无 API 调用费，成本主要是审核/资质/开发与维护；TikTok、Meta、Pinterest、Reddit 的审核不是“付钱就能过”，存在拒绝和持续合规风险（官方均保留审核/撤销权）。
4. **产品承诺边界**：
   - 不要宣传“自动发布到海外全平台”“过审保证”或“绝不限流”；平台可随时调整配额、审核与访问（本报告为 2026-12-24 快照）；Reddit 明确禁止 spam/跨 subreddit 重复内容，TikTok 有 pending share / spam 风险控制。
   - 对个人创作者产品，更可行的价值是“连接已获授权的平台、按平台规则校验内容、失败可解释、半自动兜底（草稿/确认发布）”，而不是“全自动黑盒发布”。
5. **对比本系列前几份报告的 A/B/C 分类（推断）**：
   - 官方 API 多平台发布工具天然落在 **C（企业资质官方 API）** 与 **B（非官方自动化）** 之间：若无企业资质/审核，能自助覆盖的平台有限（X、LinkedIn 个人、YouTube）；若坚持“所有平台自动发布”，个人开发者会被迫回到浏览器自动化等非官方路径，从而承担封号/合规风险。
   - 对“面向个人创作者的海外多平台发布工具”，如果目标客户是非技术的小创作者，最可行的切入不是“全平台自动发”，而是“官方 API 可连的平台自动发 + 未获批平台做合规草稿/人工确认 + 明确披露平台覆盖与费用”。

---

## 12. 未找到可靠来源 / 待核实

1. **YouTube 政策变化时间点**：本次官方页面（更新于 2026-11-23）明确“未验证 API 项目不再限制为私享、默认配额内公开/不公开上传无需 API Compliance Audit”；此前广泛流传的“未审核项目只能私享”政策何时、以何公告改变，本次未找到官方公告或历史版本。建议上线前向 Google 再次核实，并监控配额/审计页面。
2. **YouTube OAuth 验证细节**：公开应用使用 `youtube.upload` 是否必然要求 Google 验证、需要哪些材料/时长，官方 OAuth 文档仅说明须完成验证流程；具体审核周期未找到。
3. **TikTok 审核标准与配额**：审计申请页需登录，未取得表单细节、通过标准、审核时长；文档未给出已审核应用的每日发帖具体数值（仅说明有每用户/每应用每日上限及按审计时用量预估的 24h 活跃创作者上限）；未找到 API 收费说明。
4. **TikTok 草稿路径与审计边界**：文档只明确 Direct Post 未过审受限私享；草稿 Upload 是否在任何情况下都无需审核、照片草稿的域名验证细则，需以开发者后台为准。
5. **X API 定价细节**：“Post: Create (with URL) $0.200/request”的具体判定规则（任何 URL、回复中含 URL、引用是否计费、多 URL 是否叠加）、媒体上传各步骤计费、免费信用额激励是否已全量开放，官方页面未完全说明；“目前无订阅档”是检索日状态，X 定价历史上变动频繁，需上线前复核。
6. **X Articles 准入**：Articles API 存在且有端点文档，但使用资格（是否要求 X Premium、账号类型等）未在已读页面说明；未核实。
7. **Instagram 发布限额矛盾**：Content Publishing 指南写 100 条 API 发布帖子/24h，同页轮播段与 Content Publishing Limit 参考（2024-07-23）写 50 条/24h；实际以 `content_publishing_limit` 返回为准，需上线前实测确认。
8. **Instagram Unified Login 新流程**：该模式（2026 年）要求应用由 business portfolio 拥有且客户有 business portfolio 访问权；其对个人创作者/个人开发者的实际可行性、Business Verification 审核时长未找到；本次仅依据官方文档。
9. **Facebook Pages**：普通 Page 帖/照片/视频的 API 级 rate limit 未取得（Meta Graph API rate limiting 页面未能读取）；Pages 是否额外要求 Business Verification 未在 Pages 文档中找到明文；Page Stories 照片上传端点细节未在本报告展开。
10. **Threads**：App Review 是否额外要求 Business Verification、审核时长、地区可用性未在 Threads 文档中说明；2027-03-22 后对私密/未成年账号的具体执行方式待核实。
11. **LinkedIn**：Share on LinkedIn 文档更新于 2025-02-05、仍用 `/v2/ugcPosts`，而 Posts API（2026-05-13）已替代 ugcPosts；`/rest/posts` 的单独 rate limit 未找到；个人开发者创建应用是否必须关联公司 Page、Community Management API 对个人/小团队的审批通过率未找到官方说明。
12. **Pinterest**：页面未标注更新时间；Trial/Standard 审核时长、个人开发者通过率、视频上传的具体端点和上限（本报告只确认 `video_id` 媒体源存在）未取得；API 收费说明未找到。
13. **Reddit**：外部自动发布工具的具体申请路径、获批可能性、商业合同报价、媒体（图片/视频）上传流程未在本次可读页面中取得；Data API `/dev/api` 页面为旧文档，可能与 Responsible Builder Policy 存在执行差异；需以官方最新审批要求为准。
14. **平台主体要求**：没有平台在文档中明文写“个人开发者不得接入”；本报告的“需审核/需企业资质”部分基于审核流程（Business Verification、business portfolio、business account、商业合同）推断，具体是否接受个人主体需以各平台申请表单为准。
15. **未做实测**：未创建开发者应用、未调用任何 API、未执行发布、未测试审核流程；所有配额/费用/资格结论均为 2026-12-24 官方文档快照，平台可在不通知的情况下调整。
16. **翻译与访问方式**：部分官方页面通过 Google Translate 代理读取为中文；关键数字与英文术语已交叉检查，但存在翻译误差可能，正式决策前建议用原文 URL 复核。

---

## 13. 来源索引

> 全部为官方开发者文档/官方政策页面（一手）；访问日期均为 2026-12-24。中文页面名称为翻译，URL 为官方原始链接；部分站点通过官方镜像 `developers.google.cn`、Google Translate 代理或 Zendesk 公开 API 阅读（见 14 节）。

### 13.1 YouTube
- [YT1] `videos.insert` 参考（Last updated 2026-12-03）：<https://developers.google.com/youtube/v3/docs/videos/insert>（本次读取镜像：<https://developers.google.cn/youtube/v3/docs/videos/insert>）
- [YT2] Quota and Compliance Audits（Last updated 2026-11-23）：<https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits>（镜像：<https://developers.google.cn/youtube/v3/guides/quota_and_compliance_audits>）
- [YT3] Upload a Video 指南（Last updated 2026-11-23）：<https://developers.google.com/youtube/v3/guides/uploading_a_video>（镜像：<https://developers.google.cn/youtube/v3/guides/uploading_a_video>）
- [YT4] 配额计算与入门（`videos.insert` 配额成本等）：<https://developers.google.com/youtube/v3/determine_quota_cost>、<https://developers.google.com/youtube/v3/getting-started>（镜像同路径）
- [YT5] Using OAuth 2.0 for Web Server Applications（Last updated 2026-12-10）：<https://developers.google.com/youtube/v3/guides/auth/server-side-web-apps>（镜像：<https://developers.google.cn/youtube/v3/guides/auth/server-side-web-apps>）

### 13.2 TikTok
- [TT1] Content Posting API — Post Content Directly to TikTok（Last updated December 16, 2026）：<https://developers.tiktok.com/doc/content-posting-api-get-started>
- [TT2] Content Posting API — Overview（Last updated December 16, 2026）：<https://developers.tiktok.com/doc/content-posting-api-overview>
- [TT3] Upload Content as a Draft（Last updated December 16, 2026）：<https://developers.tiktok.com/doc/content-posting-api-get-started-upload-content>
- [TT4] Content Sharing Guidelines（Last updated November 30, 2026）：<https://developers.tiktok.com/doc/content-sharing-guidelines>
- [TT5] Content Posting API audit 申请页（需登录）：<https://developers.tiktok.com/application/content-posting-api>

### 13.3 X（Twitter）
- [X1] X API pay-per-usage pricing and credits：<https://docs.x.com/x-api/getting-started/pricing>
- [X2] Getting Access：<https://docs.x.com/x-api/getting-started/getting-access>
- [X3] Free credit incentives for X API pay-per-use accounts：<https://docs.x.com/x-api/getting-started/free-credits>
- [X4] Create or Edit Post（`POST /2/tweets`）：<https://docs.x.com/x-api/posts/create-post>
- [X5] X API Rate Limits：<https://docs.x.com/x-api/fundamentals/rate-limits>
- [X6] Usage and Billing：<https://docs.x.com/x-api/fundamentals/post-cap>
- [X7] Articles：<https://docs.x.com/x-api/articles/introduction>
- [X8] OAuth 2.0 Authorization Code Flow with PKCE：<https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code>

### 13.4 Instagram
- [IG1] Instagram Platform Overview（更新 2026-10-29）：<https://developers.facebook.com/documentation/instagram-platform/overview>
- [IG2] Content Publishing（更新 2026-10-20）：<https://developers.facebook.com/documentation/instagram-platform/content-publishing>
- [IG3] App Review for Instagram API（更新 2026-06-30）：<https://developers.facebook.com/documentation/instagram-platform/app-review>
- [IG4] Get started with Instagram API with Instagram Login（更新 2024-12-02）：<https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started>
- [IG5] Instagram API with Unified Login — Eligibility and troubleshooting（更新 2026-12-03）：<https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/eligibility-and-troubleshooting>
- [IG6] IG User Content Publishing Limit（更新 2024-07-23）：<https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit>

### 13.5 Facebook Pages
- [FB1] Pages API Overview（更新 2025-05-05）：<https://developers.facebook.com/documentation/pages-api/overview>
- [FB2] Pages API Posts（更新 2026-04-17）：<https://developers.facebook.com/documentation/pages-api/posts>
- [FB3] Get started with the Pages API（更新 2026-06-30）：<https://developers.facebook.com/documentation/pages-api/getting-started>
- [FB4] Video API — Publishing（更新 2024-06-21）：<https://developers.facebook.com/documentation/video-api/guides/publishing>
- [FB5] Reels Publishing API（更新 2026-07-30）：<https://developers.facebook.com/documentation/video-api/guides/reels-publishing>
- [FB6] Facebook Stories API（更新 2026-07-30）：<https://developers.facebook.com/documentation/video-api/page-stories-api>

### 13.6 Threads
- [TH1] Threads API Overview（更新 2025-12-22）：<https://developers.facebook.com/documentation/threads/overview>
- [TH2] Get started with the Threads API（更新 2026-06-30）：<https://developers.facebook.com/documentation/threads/get-started>
- [TH3] Threads API Posts（更新 2026-12-09）：<https://developers.facebook.com/documentation/threads/posts>
- [TH4] Threads API Publishing Reference（更新 2026-12-09）：<https://developers.facebook.com/documentation/threads/reference/publishing>

### 13.7 LinkedIn
- [LI1] Posts API（Last updated 2026-05-13）：<https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api>
- [LI2] Increasing Access（Last updated 2026-10-19）：<https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access>
- [LI3] LinkedIn Marketing API Overview（Last updated 2026-05-15）：<https://learn.microsoft.com/en-us/linkedin/marketing/overview>
- [LI4] Community Management Overview（Last updated 2026-05-15）：<https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview>
- [LI5] Share on LinkedIn（Last updated 2025-02-05）：<https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin>

### 13.8 Pinterest
- [PI1] Getting started：<https://developers.pinterest.com/docs/getting-started/>
- [PI2] Understanding our access tiers：<https://developers.pinterest.com/docs/key-concepts/access-tiers/>
- [PI3] Rate limits：<https://developers.pinterest.com/docs/reference/rate-limits/>
- [PI4] Create Pin API reference：<https://developers.pinterest.com/docs/api/v5/pins-create/>
- [PI5] Set up authentication and authorization：<https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/>

### 13.9 Reddit
- [RD1] Reddit Data API 文档：<https://www.reddit.com/dev/api/>
- [RD2] Reddit Data API Wiki（updated 2026-12-19）：<https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki>
- [RD3] Developer Platform & Accessing Reddit Data（updated 2026-12-18）：<https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Access-Process>
- [RD4] Responsible Builder Policy（updated 2026-12-22）：<https://support.reddithelp.com/hc/en-us/articles/42728983564564>
- [RD5] Reddit Data API Terms：<https://redditinc.com/policies/data-api-terms>
- [RD6] Reddit Developer Terms：<https://redditinc.com/policies/developer-terms>

---

## 14. 检索方法与局限

- **检索日期**：2026-12-24。所有数值（费用、配额、日期、版本号）均为该日页面快照；平台可随时调整。
- **访问方式**：
  - YouTube 官方文档：`developers.google.com` 本次网络不通，改读 Google 官方中国镜像 `developers.google.cn`（相同文档路径，页面显示 Last updated 时间）。
  - TikTok、X、Pinterest、Meta 的开发者文档：本次直接访问超时/连接重置，使用 Google Translate 的 `translate.goog` 代理读取官方页面（翻译为中文），通过指定可达的 Google 前端 IP 读取；Meta 文档使用其 2026 年迁移后的 `/documentation/...` 路径。
  - LinkedIn：Microsoft Learn 可直接访问。
  - Reddit：`reddit.com/dev/api` 通过 Google Translate 代理读取；`support.reddithelp.com` 的 Cloudflare 403，改用 Reddit 帮助中心公开 Zendesk API（`support.reddithelp.com/api/v2/help_center/en-us/articles/<id>.json`）取得正文。
- **未做的事**：未登录任何 TikTok/Meta/X/Pinterest/LinkedIn/Reddit 账号；未创建开发者应用；未调用发布 API；未做实际发帖测试；未验证各平台审核实际通过率或时长。
- **证据局限**：Meta/X/Pinterest/TikTok 页面通过中文翻译读取，存在翻译措辞偏差可能；关键数字保留原始格式并尽量以英文/代码术语呈现；正式合规/商务决策前请以原文页面和开发者后台为准。
- **二手资料**：本次未采用二手报道（官方文档已覆盖全部问题）；因此不涉及“官方 vs 二手”冲突判断。唯一与常见旧说法冲突的是 YouTube 未验证项目的私享限制，已按 2026-11-23 官方页面记录并列入待核实。
