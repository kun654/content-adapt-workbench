# 开源/社区多平台发布项目竞品核实：MultiPost、麦田、social-auto-upload

- 检索日期：2026-12-24（GitHub 数据为 2026-12-24 09:05 UTC 左右快照；星标、issue 数会变动）
- 核实对象：**MultiPost**、**麦田 / 麦田发布助手**、**social-auto-upload**
- 证据分级：**项目一手**（仓库源码、README/LICENSE、GitHub API/Releases、官方网站与官方文档）＞**项目方自述**（README/官网/定价页声明，未独立验证）＞**社区反馈**（GitHub issue/评论中的用户自述，未核实、非随机样本）＞**推断**（单独标注）
- 本报告为新建文件，未修改 `creator-pain-points.md`、`creator-voices.md`、`official-publish-apis.md`
- 读表提醒：issue 分类是对标题+正文的关键词粗分，会互相重叠；“未在 issue 中检索到封号/限流”只代表该仓库 issue 的可见范围，不等于风险不存在

---

## 0. 一眼结论

| 项目（准确仓库） | 开源协议 | Stars（2026-12-24 快照） | 最近更新/活跃度 | 支持平台与内容形态 | 技术机制 | 计费/商业模式 | 赛道归类 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **MultiPost** `leaperone/MultiPost-Extension` | Apache-2.0（公开源码快照；官方发行包另含闭源 Agent 模块） | 4,013（fork 478） | 创建 2024-11-12；push 2026-12-13；默认分支最近提交 2026-10-24；最新 Release v1.5.0（2026-09-28） | 文章/视频/动态/播客；源码按目录约 42 个文章、30 个视频、31 个动态（含 webhook）、7 个播客适配器；官网称 50+ 平台 | 浏览器扩展：打开平台后台标签页，`chrome.scripting.executeScript` 注入适配器，操作 DOM / 页面同源接口，复用浏览器已登录态；动态/部分文章可自动发布，公开源码的视频表单固定只填不发 | 普通发布免费（扩展、桌面端、Extension API、REST API）；AI“智能发布”订阅 ¥9.9/月起 | **B（非官方自动发布；未开自动发布时是半自动）** |
| **麦田 / 麦田发布助手** `CzzzzzzJ/mdldm-maitian` + `CzzzzzzJ/mdldm-maitian-publisher` | 主仓库 MIT；发布助手源码仓库 GitHub 识别为 Apache-2.0（README 文字称 0.5.1 为 MIT，存在不一致） | 主仓库 3,322（fork 759）；发布助手 176（fork 120，已归档） | 创建 2026-11-14；push 2026-12-24；最新 Release v0.5.0（2026-12-03）；发布助手停在 0.5.1（2026-11-21） | 视频为主 + X 长文（Obsidian 笔记）；README 主线 7 平台：B站/抖音/小红书/视频号/YouTube/X/Instagram；快手可选；Threads 已合入 | 本地 Node 守护进程 + SQLite + 专用 Chrome（CDP 9333）+ Chrome 扩展 `chrome.debugger`；国内四家只填写、人工点发布；X/YouTube/Instagram 等回读后自动提交；另采各平台数据 | 开源版免费；会员版 ¥499/年；团队版 ¥16,800/年起；企业方案 ¥30,000 起 | **介于 A 与 B 之间的半自动辅助** |
| **social-auto-upload** `dreammis/social-auto-upload` | MIT | 17,770（fork 3,005） | 创建 2023-12-04；push 2026-11-27；最新 Release v1.0.0-skills.2（2026-10-22）；默认分支最近提交 2026-11-27 | README 能力表 18 个平台条目；视频为主，另有图文（抖音/快手/小红书/Meta 系等）与文章（大鱼号/雪球/知乎/微信公众号） | Python CLI + `patchright` 浏览器自动化 + 本地 cookie/`storage_state`；自动填写并点发布；B 站经 `biliup`；本地运行 | MIT 免费；README 有赞助商与 Buy Me a Coffee 打赏；未找到官方付费版 | **B（非官方自动发布 / RPA）** |

**共同点**：三者都没有走官方发布 API（没有企业资质 API，也没有使用抖音 OpenAPI / 公众号接口 / B 站开放平台）；都依赖用户已登录的浏览器会话（cookie/登录态）或专用浏览器 profile，均称不保存平台密码；三者都未提供 A 赛道的“合规发布包 / 手动复制导出”核心形态。

---

## 1. MultiPost

### 1.1 身份与基础数据

- 准确名称：**MultiPost**（仓库名 **MultiPost-Extension**）。同名项目较多，本报告锁定 `leaperone` 组织下的项目；官网和文档均指向它。[MP1][MP2][MP10]
- 链接：
  - GitHub：<https://github.com/leaperone/MultiPost-Extension>
  - 官网：<https://multipost.app/>；文档：<https://docs.multipost.app/>（实际读取入口为 <https://multipost.app/docs/zh/user-guide>）
  - 文章编辑器：<https://md.multipost.app/>
  - Chrome 扩展：<https://chromewebstore.google.com/detail/multipost/dhohkaclnjgcikfoaacfgijgjgceofih>；Edge 扩展见 README；Chrome 商店页面本次网络不可达，未取得安装量/评分。[MP2]
- 开源协议：**Apache-2.0**。README 明确说明：本仓库只包含 Apache-2.0 的开源部分，Chrome/Edge 商店包由主仓库构建并包含未在仓库公开的 **Agent 模块**；本仓库只维护源码、不运行发布流水线。[MP1][MP2]
- Stars/活跃度（GitHub API，2026-12-24 09:05 UTC）：**4,013 stars**、478 forks、13 watchers；创建于 2024-11-12；最近 push 2026-12-13；默认分支最近提交 2026-10-24；最新 Release `extension-v1.5.0`（2026-09-28）；贡献者 7 人（API 返回的前 100 条内）；issue 148 条、其中 25 条 open（GitHub `open_issues_count` 为 28，含 PR）。[MP1][MP9][MP14]
- 活跃度判读：公开仓库在 2026-09 后提交减少，且 2026-09-28 的提交 `keep extension repository source-only for 1.5.1`、`transfer store credentials to a private release workflow` 表明商店版继续在私有流程发布；公开仓库是“源码快照”，可能滞后于商店版。[MP9]
- 支持平台与内容形态：
  - 官方 README/文档：支持知乎、微博、小红书、抖音、B站、YouTube、TikTok、Instagram、Facebook、X/Twitter、LinkedIn 等十多个平台；Desktop README 称 50+ 平台。[MP2][MP3][MP13]
  - 公开源码按适配器目录统计：文章 42 个、视频 30 个、动态 31 个（含 `webhook` 通用入口）、播客 7 个；账户信息适配器 16 个（含 x）。覆盖长文、视频、动态与播客等内容形态。[MP1]
- 关联产品：**MultiPost Desktop** 的 Release 仓库为 `leaperone/MultiPost-Desktop-Release`（19 stars，最新 Release v0.5.2，2026-10-11，6 个开放 issue）；主仓库 `leaperone/MultiPost-Desktop` 本次 GitHub API 返回 404（未公开）；Release README 自称 MIT，但未找到可核对的源码/LICENSE 文件。[MP13]

### 1.2 技术机制

- 形态：Plasmo 构建的 Chrome/Edge Manifest V3 浏览器扩展（`package.json` 版本 1.5.1）；manifest 权限含 `activeTab`、`tabs`、`scripting`、`tabGroups`、`sidePanel`、`clipboardWrite`、`clipboardRead`，`host_permissions` 为 `https://*/*`；**未申请 `cookies` 权限**，源码中未检索到 `password` 或 `cookies` 访问逻辑。[MP8][MP1]
- 发布链路（公开源码）：
  1. 为每个选中的平台建标签页（`chrome.tabs.create({ url: injectUrl })`）并分组；等页面加载完成后调用 `chrome.scripting.executeScript({ target: { tabId }, func: info.injectFunction, args: [data] })` 注入平台适配器。[MP4]
  2. 平台适配器在平台后台页面内运行：等待元素、用 `DataTransfer` 把文件塞进 `input[type=file]` 并派发 `change`/`input` 事件、填标题/正文/标签/封面、设定时；很多适配器根据 `data.isAutoPublish === true` 决定是否点击发布按钮。[MP6]
  3. 自动发布在公开源码中按内容类型不同：动态发布表单有 `autoPublish` 开关（默认 `false`）；视频发布表单 `VideoTab.tsx` 固定 `isAutoPublish: false`（即公开源码的视频只填不发）；文章适配器多处检查 `isAutoPublish`，为 true 时点发布。官方文档称“动态发布已全面支持自动发布”。商店版/私有 Agent 模块是否改变视频自动发布，本次未核实。[MP5][MP11]
- 登录态与账号信息：
  - 不要求用户输入平台密码；直接复用浏览器中该平台的已登录 cookie。公开源码中 `account/x.ts` 等通过扩展的 `fetch(平台地址, { credentials: "include" })` 读取当前登录账号的昵称/ID/头像等，解析结果存入 `chrome.storage.local` 的 `multipost_account_info`。即：**Cookie 留在浏览器，扩展只读取账号信息和页面数据**。[MP6]
  - 不是“导出 Cookie 再调用 Web API”的独立脚本，而是“在已登录的平台页面/页面同源 fetch 中执行适配器”的浏览器扩展方式。[MP4][MP6]
- 是否经过第三方服务器：
  - 手动使用（扩展面板/网页编辑器）不要求登录、注册或 API Key（README）；但它会打开 `multipost.app` 的安装引导页。[MP2]
  - 配置了 API Key 后，后台 `starter(30000)` 每 30 秒 `POST https://multipost.app/api/extension/ping`，携带扩展版本、`extensionClientId`、平台列表；`refreshAccountInfo` 后还会带上平台账号元数据（`accountId`、`username`、`description`、`profileUrl`、`avatarUrl`，`extraData` 被去掉）。未配置 API Key 时 `ping()` 直接返回，不发请求。[MP7]
  - RESTful API 的服务端地址为 `https://api.multipost.app`，使用 Bearer Token；Extension API 是网页与扩展的本地联动（`window.postMessage`）；两者与浏览器内手动发布不同。官方文档将普通发布与这两类 API 列为免费。[MP7][MP11][MP12]
  - “MultiPost 内置 AI / 智能发布”需要登录工作台并使用官方模型服务（见 1.3），不属于手动发布链路；Desktop 端智能发布暂用用户自己的模型 Key。[MP12]

### 1.3 计费 / 商业模式

- **开源 + 商业增值（open-core + 订阅）**：
  - 公开源码 Apache-2.0；官方发行包（商店版/桌面版）包含未公开的 Agent 模块；v1.5.0 Release 说明写明“adds the official Agent and hybrid publishing package and moves model access to UnderSky”。[MP2][MP9]
  - 官方文档 Pricing 页（标题标注 `Pricing | 定价 (WIP)`，检索日期 2026-12-24）列出：[MP12]
    - **普通发布：免费**（浏览器扩展、桌面客户端、Extension API、RESTful API）。
    - **基础版（智能发布）**：月付 **¥9.9/月**（Stripe $1.99/月）；季付 **¥26.8**（$5.49）；年付 **¥88/年**（$17.99），标注“较月付省 26%”。Stripe 自动续费；支付宝单次购买；首购多送 7 天；注册 7 天内可领 7 天基础版体验。
    - 智能发布包含：脚本先填、AI 检查并补齐漏填字段/素材；AI 全程填写；MultiPost 内置 AI（每月有公平使用额度，超出可切换自己的模型 Key）；要求扩展 **1.5.4 或更高版本**（公开仓库快照为 1.5.1，说明商店版已更新）。
    - 站内余额系统：2025-04-14 上线；注册送 $0.5、GitHub 首次注册额外 $1；主要用于 Seede AI 海报生成（**$0.04/poster**，仅用付费余额）等按量项目。
  - 文档同时说明“MultiPost 浏览器扩展是免费的”，免费多平台发布不受余额限制；余额可充值（支付宝 ¥10 起，固定 7 CNY = 1 USD）。[MP12]

### 1.4 社区反馈与已知问题

- Issue 总量：**148 条 issue、25 条 open**（2026 年新建 32 条；GitHub `open_issues_count` 28 含 PR）；标签以 `good first issue`(19)、`enhancement`(18)、`help wanted`(18)、`stale`(18)、`customer`(8)、`needs-info`(8)、`bug`(5) 为主。[MP1][MP14]
- 按标题+正文关键词粗分（会重叠）：平台支持/新增 53；API/插件/回调/版本 29；发布失败、“显示发布完成但仍是草稿/未真正发布” 19；页面改版/找不到元素/超时 18；登录/cookie/掉线 7；验证码/风控/封号/限流 3（检索到的命中不是明确的用户封号/限流报告）。[MP14]
- 常见问题：**平台请求最多**（置顶式 issue #24“Support new platforms”有 36 条评论，用户不断要求新增平台/适配）。[MP14]
- 典型 issue（均为社区自述，未独立核实）：
  - [#225](https://github.com/leaperone/MultiPost-Extension/issues/225)（2026-08-15，已关闭）：纯文本显示“发布完成”，但各平台仍是草稿；回复指出“没有开启自动发布”，即默认只填写、需人工确认或显式开启自动发布。
  - [#198](https://github.com/leaperone/MultiPost-Extension/issues/198)（2025-12-03，已关闭）：X 显示 `Publishing complete` 但实际只填了内容、还需手动点发送；评论称 Facebook 同样如此；维护者建议传 `isAutoPublish:false`，反映自动/手动语义容易混淆。
  - [#205](https://github.com/leaperone/MultiPost-Extension/issues/205)（2026-01-27，已关闭）：小红书提示“浏览器异常，请尝试关闭/卸载风险插件或重启试试”，即“限制访问”；维护者测试未复现，建议检查其他扩展插件。这是在本仓库 issue 中检索到的唯一与平台反自动化提示相关的报告。
  - [#217](https://github.com/leaperone/MultiPost-Extension/issues/217)（2026-06-22，open）：上传图片异常、停留在发布步骤；评论判断与小红书页面结构改版有关。
  - [#245](https://github.com/leaperone/MultiPost-Extension/issues/245)（2026-10-12，open）：小宇宙播客 `injectUrl` 变成“页面不存在”，`input#upload` 超时，发布失败。
  - [#250](https://github.com/leaperone/MultiPost-Extension/issues/250)（2026-11-02，open）：通过 REST API 建 ARTICLE 任务时 `htmlContent` 未透传，草稿正文为空/`undefined`。
  - [#178](https://github.com/leaperone/MultiPost-Extension/issues/178)（2025-06-08，open）：`MUTLIPOST_EXTENSION_PUBLISH` 没有 response 回调，用户无法串行批量发布；维护者回复“要等等社区的智慧”。
  - [#252](https://github.com/leaperone/MultiPost-Extension/issues/252)（2026-11-26，open）：上传速度慢时窗口会被直接关闭，建议先确认上传成功/失败再关窗。
- 风险类反馈小结：issue 中**未检索到明确的封号/限流用户报告**；但有 1 条小红书“风险插件/浏览器异常”提示（#205）及多处因页面改版导致的只填不发、假成功、草稿残留。issue 跟踪器不是全量风险样本，不能据此认为“零风险”。

### 1.5 赛道归类

- **B（非官方自动发布）**。
- 一句话理由：不调用平台官方发布 API，而是用浏览器扩展在已登录的平台后台页面中注入脚本、模拟上传和填写，并在 `isAutoPublish` 为 true 时点击发布；只是视频表单在公开源码中默认只填不发（半自动），整体仍属 B。[MP4][MP5]

---

## 2. 麦田 / 麦田发布助手

### 2.1 身份与基础数据

- 准确名称：**麦田（Maitian）**；配套 Chrome 扩展 **麦田发布助手**。作者 **麦当mdldm**（GitHub `CzzzzzzJ`；知识站 mdldm.club；B站/小红书/抖音/视频号同名）。[MT1][MT2]
- 链接：
  - 主仓库：<https://github.com/CzzzzzzJ/mdldm-maitian>
  - 官网：<https://maitian.mdldm.club/>；作者知识站：<https://www.mdldm.club/>
  - 发布助手源码仓库：<https://github.com/CzzzzzzJ/mdldm-maitian-publisher>（已归档）
  - Chrome 扩展：<https://chromewebstore.google.com/detail/eaaipbilkhibicihiollecmbpneikpnj>（来源 README；商店页本次网络不可达）
- 开源协议：
  - 主仓库：**MIT**。[MT1]
  - 发布助手源码仓库：GitHub API 识别为 **Apache-2.0**，仓库 `LICENSE` 文件为 Apache License 2.0；但 README 正文写“本仓库停在 0.5.1（MIT，继续可用）”，README 底部又写 Apache License 2.0 —— **存在不一致**，本报告按 LICENSE 文件记录为 Apache-2.0 并标注此矛盾。[MT4]
- Stars/活跃度（GitHub API，2026-12-24 09:05 UTC）：
  - `mdldm-maitian`：**3,322 stars**、759 forks、14 watchers；创建于 2026-11-14；最近 push 2026-12-24 06:17 UTC；最新 Release **v0.5.0**（2026-12-03）；贡献者 9 人；issue 26 条、其中 4 条 open（`open_issues_count` 6 含 PR）。最近提交包括 2026-12-24 更新群二维码、2026-12-22 发布/登录同步修复。[MT1][MT7][MT8]
  - `mdldm-maitian-publisher`：**176 stars**、120 forks；创建于 2026-10-29；最近 push 2026-11-30；最新 Release **v0.5.1**（2026-11-21）；已归档（archived=true）；issue 1 条（open）。README 称商店版继续免费更新，0.7.0 起“AI 写文案”需连接知识站账号；issue 评论提及商店版已到 **0.7.1**，新版本源码在会员仓库更新。[MT4][MT8]
  - 项目很新：主仓库从创建到 3.3k stars 仅约 40 天，更新频率高（同日/隔日提交），但也意味着 issue 较少、稳定性仍在快速变化。[MT1][MT7]
  - 官网页面顶部当时显示约“1.7k star”，与 GitHub API 的 3,322 不一致（疑似静态缓存）；本报告以 GitHub API 为准。[MT5]
- 支持平台与内容形态：
  - README 主线（2026-12-24 版本）：一期视频填 **B站、抖音、小红书、视频号、YouTube、X、Instagram**，支持分发计划/定时、取链接、数据采集；**快手**为可选平台（在 `batches` 写上 `kuaishou` 才启用）。[MT2]
  - **Threads** 已在 main 合入（issue #14 评论与 README 的查重列表均提及 Threads）。知乎视频、微信公众号等有社区 issue/示例，但不在 README 主线 7 平台内，本次未核实其稳定支持状态。[MT2][MT8]
  - 内容形态：视频为主；另有 **X 长文**（Obsidian 笔记一键插入 X Articles 草稿，X Articles 需要 X 付费订阅）。未见通用图文/播客/文章多平台发布。[MT2]
  - 发布助手的独立功能：视频多平台填写（B站/小红书/抖音/视频号/YouTube/X/Instagram）；X 长文；AI 写文案（需连接知识站账号）。[MT4]

### 2.2 技术机制

- 整体架构（README 架构图与说明）：[MT2]
  - 跑在用户自己常开的 Mac 或 Windows 电脑上；要求 Node.js ≥ 22.5（使用 `node:sqlite`）和 Google Chrome；主入口 `hub.mjs` 守护进程 + SQLite 数据库 `data/hub.db` + 本地网页 `web.mjs`（默认监听 `127.0.0.1:8787`，带 `web.key` 口令或飞书验证码登录）+ **专用 Chrome**（远程调试端口 9333，`chrome-profile/` 保存各平台登录态）。
  - Chrome 扩展“麦田发布助手”从 Chrome 应用商店安装进这个专用 Chrome；麦田在 Node 里通过 `src/plugin.mjs` 加载扩展的发布引擎，`src/chrome-shim.mjs` 在 Node 中模拟 `chrome.tabs` / `chrome.debugger`。
  - 平台适配器在插件 `lib/platforms/*.js` 中；发布助手调用 **Chrome DevTools Protocol（CDP）**：用 `DOM.setFileInputFiles` 把本地绝对路径交给上传框（支持 1.5GB 大文件、不经过 JS 内存），`Input.insertText` 与真实按键输入文字，需要悬停的按钮用真实鼠标事件。[MT2][MT4]
- 发布流程与“半自动”边界：
  - 一期视频的发布工程包含成片、封面、`publish.json`（各平台标题/正文/标签/封面/定时）；发布 skill 让 AI 助手看片、写各平台文案、生成并校验 `publish.json`（字数、禁词、封面比例、成片 faststart 等）；`hub plan` 登记进分发计划，`hub run` 分批填写。[MT2]
  - **B站、抖音、小红书、视频号**：填好就停，**等用户自己点“发布 / 定时发布”**；启用快手时同样只填不发；守护进程巡检提醒“待你点发布”。[MT2]
  - **X、YouTube、Instagram、自有站点**：回读文案和定时一致后**自动提交，只点一次**；Threads 也在该列表/查重中被提及。[MT2][MT8]
  - **防重**：本库已到位平台不再跑；同一期同一时间只允许一个进程上传；X 定时列表、YouTube Studio、Instagram、Threads、站点后台已有同名的不再传；查重失败则停在“待你点发布”，不当作没重复继续上传。[MT2]
  - 数据侧：每天采各平台播放/互动、各平台粉丝；新一期头三天每 6 小时采一次；可读账号作品；发布后第 1/3/7 天复盘、每周周报；可选接自有站点（转化漏斗：播放→注册→会员→收入）和小鹅通销售看板；可选飞书卡片通知、Cloudflare 隧道、手机小组件、ESP32 小屏。[MT2]
- 账号/密码/服务器：
  - README 明确“用你自己登录好的浏览器操作各平台，**不存任何平台密码**”；登录态保存在专用 Chrome 的 profile（`chrome-profile/`，不进 git）。[MT2]
  - 默认本地运行、网页只监听 `127.0.0.1`；README 称“麦田本身不上报任何数据”，不读取别人的账号，不做互动自动化；安装向导/出错通知中带 utm 的作者知识站链接可用 `learnLinks: false` 关闭。[MT2]
  - 会经过第三方的部分（均为显式可选或增值功能）：飞书群机器人（通知/验证码登录）、Cloudflare 隧道（远程访问）、用户自己的站点/小鹅通（转化/销售数据）、**知识站 mdldm.club**（发布助手的 AI 写文案需连接知识站账号；插件 manifest 的 `host_permissions` 含 `https://www.mdldm.club/*` 与本地 87xx 端口）。[MT2][MT4]
  - 插件源码仓库公开版本为 0.5.1；商店版 0.7.x 仅通过 README/issue 评论了解，未做源码级核实。[MT4][MT8]

### 2.3 计费 / 商业模式

- **开源免费 + 会员 + 企业服务**（不是按工具的纯 SaaS 订阅）：
  - 麦田主仓库 MIT，官网写“开源版 ¥0 … 自己装，免费用”；Chrome 商店版发布助手免费、持续更新。[MT2][MT5]
  - 官网“会员版”：**¥499/年**（页面同时显示限时优惠 ¥449、原价 ¥499，优惠码截至 11 月 30 日；检索日 2026-12-24 页面上该活动文案仍在）；包含：发布助手完整源码、“适配新平台”skill（让 AI 帮你写）、部署/商业化/私有化接单方法、会员群答疑 + 每周直播。[MT5]
  - 作者知识站 `mdldm.club` 年度 VIP 也是 **¥499/年**（系统录播、会员直播、交流答疑）；说明会员/社群是作者知识付费业务的一部分。[MT6]
  - 商业服务（官网报价）：**团队版 ¥16,800/年起**（2–3 周交付；团队 AI 使用培训、远程部署、接好各平台账号、转化看板、30 天服务）；**企业方案 ¥30,000 起**；**FDE 工程师驻场/远程定制 ¥10,000 起/月**（按需）。[MT5]
  - 发布助手 README：本仓库源码停在 0.5.1，“商店版免费、持续更新；之后新版本的源码在会员仓库更新”。这意味着免费用户可用商店版插件，但**最新源码/自改/接新平台**被放在付费会员权益里。[MT4]
  - 未找到按账号/按月的纯工具订阅价格；“会员+咨询/部署服务”是主要变现方式。[MT5]

### 2.4 社区反馈与已知问题

- Issue 总量：主仓库 **26 条 issue、4 条 open**（全部创建于 2026 年）；标签含 `enhancement` 5、`bug` 4、`help wanted` 4、`good first issue` 4、`新平台` 2、`documentation` 1。发布助手仓库 1 条 open issue。[MT8]
- 大量早期 issue 是交流群二维码过期/群满（2–9 群）、安装向导（Windows/Mac）、平台扩展请求、README 错别字等，不是产品故障；这与项目极新、社群增长快有关。[MT8]
- 风险与封号相关（社区自述，未独立核实）：
  - [#77](https://github.com/CzzzzzzJ/mdldm-maitian/issues/77)（2026-11-26，open，5 条评论）：用户称“第一次用就被小红书发现了，被限流了”。截图/评论进一步显示该笔记被处置为“已不可被他人查看”，理由为“利用 AI 托管进行发文/互动”“利用 AI 工具托管运营账号”；并非账号被封。用户补充：只有这一篇不可见、最终发布是本人点的、填好到发布约隔 20–30 分钟、内容未标注 AI 生成。维护者回复“风险能降低，但不是零……最后一下是你自己点的，也有可能被判”，并称在做更像真人的输入方式（插件 0.7.1）与 FAQ。原因是否由麦田插件直接导致，无法从 issue 证明。
  - [#75](https://github.com/CzzzzzzJ/mdldm-maitian/issues/75)（2026-11-24，closed）：问“会不会封号”；答复：风险降低但不是零；国内四家只填写、不点发布；同一条视频每个平台只上传一次；小红书只读页面已渲染内容、不在页面里直接调接口；不保证不被平台处理。
  - [#30](https://github.com/CzzzzzzJ/mdldm-maitian/issues/30)（2026-11-18，closed）：问“走官方 API 发布时有没有 0 播放”；维护者明确**麦田本身不走平台官方上传 API**，国内平台由插件在创作者后台网页填表、最终发布由用户点，YouTube/X 也走网页端；作者日常未遇到系统性 0 播放。
  - 官方 FAQ 的已知风险/运维点：视频号登录态短、靠 `keepAlive` 定时保活；专用 Chrome 中若装了篡改猴/抓包/拦截请求等其他插件，抖音会提示“检测到高危插件”并暂停页面，因此专用 Chrome 只保留麦田发布助手；需要电脑常开；发布前查重失败会停在“待你点发布”，不会当作没重复继续上传。[MT3]
- 稳定性/兼容性（平台改版是主要故障源）：
  - [#108](https://github.com/CzzzzzzJ/mdldm-maitian/issues/108)（2026-12-18，open）：X 新版发帖器移除 `data-testid`，导致 `doctor` 固定超时误报“未登录”，也无法自动填写；后续观察 X 对账号回滚到旧版后恢复，说明该问题为灰度/A-B 兼容问题，仍保留 issue 待适配。
  - [#43](https://github.com/CzzzzzzJ/mdldm-maitian/issues/43)（2026-11-20，closed）：Windows 11 下封面识别不到、`validate` 误报、本地扩展加载失败（已修复/合入）。
  - [#84](https://github.com/CzzzzzzJ/mdldm-maitian/issues/84)、[#91](https://github.com/CzzzzzzJ/mdldm-maitian/issues/91)（2026-11-27/11-30，closed）：抖音作品管理页取消分页改滚动加载，导致采集器报“分页控件未识别/空列表”，随后修复。
  - [#103](https://github.com/CzzzzzzJ/mdldm-maitian/issues/103)（2026-12-08，open）：用户遇到发布报错 `{"code":-32000,"message":"Not allowed"}`，涉及小红书/抖音/视频号；维护者要求确认插件版本，根因在 issue 中未定论。
  - 发布助手仓库 [#24](https://github.com/CzzzzzzJ/mdldm-maitian-publisher/issues/24)（2026-11-28，open）：一期视频目前只支持一条成片，做不了“抖音/小红书/视频号发 9:16、B站发 16:9”的同一期多比例成片；维护者回复该限制在麦田主仓库。[MT8]
- 社区互动与演进：作者在多个 issue 中直接回答/修 bug；社区 PR 活跃（例如 Threads 由社区 PR 合入）。PR [#99](https://github.com/CzzzzzzJ/mdldm-maitian/pull/99)（open，未合入）是社区提出的“发布工作台”：抓原帖/写稿/存草稿/登记发布请求但不对外发布，评审中因“平台扩展不拆出、PR 只做一件事”等被要求修改；说明社区也在向“排稿/草稿工作台”方向探索。[MT8]

### 2.5 赛道归类

- **介于 A 与 B 之间的半自动辅助**。
- 一句话理由：国内四家（B站/抖音/小红书/视频号）及可选快手只填写、不点发布，最终由用户确认，带有 A 的“人工把关”特征；但实现方式是 Chrome 扩展 + CDP 自动打开后台上传、填写、设定时，X/YouTube/Instagram 等还会回读后自动提交，因此不是纯 A，也不是全自动的 B，归为 A/B 之间的半自动辅助最准确。[MT2]

---

## 3. social-auto-upload

### 3.1 身份与基础数据

- 准确名称：**social-auto-upload**；仓库 `dreammis/social-auto-upload`；README/仓库主页指向文档站 <https://sap-doc.nasdaddy.com/>。作者/维护者 `dreammis`（GitHub 同名）。[SAU1][SAU2]
- 链接：<https://github.com/dreammis/social-auto-upload>；文档站：<https://sap-doc.nasdaddy.com/>；Agent Skill 市场：<https://www.skills.sh/dreammis/social-auto-upload/douyin-upload>（README 给出）。[SAU1][SAU2]
- 开源协议：**MIT**；README 说明仓库主体 MIT，纳入版本控制的 Agent Skills 按各自 frontmatter 声明（当前 18 个产品 Skill 为 MIT-0）。此前仓库缺少 LICENSE，社区在 2026-07-04 提 issue #236 询问闭源商业使用，维护者 2026-08-19 回复“已补充 MIT License”。[SAU2][SAU9]
- Stars/活跃度（GitHub API，2026-12-24 09:05 UTC）：**17,770 stars**、3,005 forks、99 watchers；创建于 2023-12-04；最近 push 2026-11-27；最新 Release **v1.0.0-skills.2**（2026-10-22）；贡献者 44 人（API 前 100 条内）；issue 185 条、其中 57 条 open（`open_issues_count` 107 含 PR）；2026 年新建 issue 58 条。[SAU1][SAU7][SAU8]
- 活跃度判读：项目已两年、17.7k stars，体量大；但维护者在 2026-03-22 的 #183 中自述“个人也在创业，主要是海外平台……对该项目关注度不高”，并征集重构建议；近期提交仍来自维护者和社区 PR（2026-11-27 仍有合并）。社区 PR/需求活跃，维护注意力有限。[SAU8][SAU7]
- 支持平台与内容形态（README 能力表，2026-12-24 读取）：[SAU2]
  - 共 18 个平台条目：抖音、Bilibili、小红书（浏览器版）、快手、视频号、百家号、大鱼号、支付宝生活号、微博、虎扑、TikTok、雪球、YouTube、知乎、微信公众号、Facebook、Facebook Page、Instagram。
  - 视频：绝大多数平台支持；TikTok 为 Chrome 版实现（没有 `sau` CLI）；YouTube 定时“开发中”；知乎“实验性”。
  - 图文：抖音、快手、小红书、Facebook、Facebook Page、Instagram。
  - 文章：大鱼号、雪球、知乎、微信公众号（微信公众号发表末步需管理员扫码验证）。
  - CLI + Agent Skills：统一 `sau` 命令；支持 skills.sh 安装各平台 Skill；面向 Codex、OpenClaw、Claude Code 等 Agent。[SAU2]

### 3.2 技术机制

- 形态：Python（要求 Python ≥3.10,<3.13）CLI + 平台适配器；`pyproject.toml` 的关键依赖是 **`patchright==1.58.2`**（Playwright 的修补/反检测分支）、`qrcode`、`requests` 等；文档要求 `patchright install chromium`；还打包 `utils/stealth.min.js`。[SAU3]
- 登录与会话：
  - 每个平台/账号先登录一次（扫码或浏览器中人工输入密码/验证码），随后保存 `storage_state`（cookie 等）到本地文件 **`cookies/<platform>_<account>.json`**；部分平台另有 `<account>.identity.json` 绑定真实用户 ID。[SAU4]
  - 公开文档/Skill 均要求“账号密码、验证码由用户在打开的浏览器中完成，不索取或保存密码”；登录态失效时重新 `login`。[SAU2][SAU5]
  - 默认 `LOCAL_CHROME_HEADLESS = True`（无头模式），可用配置/`--headed` 切换有头；抖音发布可能触发短信二次验证，程序读根目录 `verify_code.txt` 或交互式终端输入；登录可用二维码/二维码图片。[SAU3][SAU5]
- 发布链路：
  - 多数平台：`patchright` 启动 Chromium，加载该账号的 `storage_state`，打开创作者上传页，自动填标题/正文/标签/封面、上传视频/图片、设定时并点击发布（自动完成，无需人工点“发布”）。例如抖音上传器使用 `async_playwright`（来自 `patchright.async_api`）、`browser.new_context(storage_state=account_file)`、`context.storage_state(path=...)`，并带反检测参数 `--disable-blink-features=AutomationControlled` 与 init script；图文发布也走浏览器。[SAU4]
  - B 站：CLI 首次运行自动从 GitHub Release 下载 `biliup` 到 `~/.social-auto-upload/tools/biliup/`，基于 biliup 能力投稿；也支持定时/封面等。[SAU2][SAU6]
  - 其他：仓库保留旧版小红书直连适配器（`uploader/xhs_uploader/`，`XHS_SERVER` 默认 `http://127.0.0.1:11901`，仅旧流程相关）；主线已切到 `uploader/` + `sau_cli.py` + `skills/`，旧 Web 版（`sau_backend.py`、`sau_frontend/`）不承诺可运行、不是主线。[SAU3][SAU6]
  - README 明确说明 YouTube 选择浏览器自动化而非官方 API：未通过 Google 合规审核的 API 项目上传视频会被强制锁为私享，对个人/单频道不实用；浏览器自动化可直接发布公开视频。[SAU2]
- 是否经过第三方服务器：源码检索未发现项目方中转服务器或遥测；CLI 直接在本机与平台交互，会话文件保存在本地 `cookies/`；会访问 GitHub（下载 biliup、`utils/article_renderer` 的 Node 依赖经 npm）、平台域名；代理为可选（YouTube/`--proxy` 等）。未发现保存平台密码或把 cookie 上传到项目服务器的代码。[SAU3][SAU4][SAU6]

### 3.3 计费 / 商业模式

- **MIT 免费开源 + 赞助/打赏**：
  - 仓库 MIT；README 列出 3 个赞助商（Sublyx、DolOffer、chilltion）及“成为赞助商”微信联系；另有 Buy Me a Coffee 打赏入口和公众号/交流群。[SAU2]
  - 未找到官方付费版本、订阅套餐或功能付费墙的可靠来源；README 也未提商业授权/企业版。维护者自述个人精力主要在其他创业方向（#183），项目靠社区 PR 演进。[SAU8]
- 与 MultiPost/麦田不同，它没有“免费基础版 + 付费增值”的产品化收费结构，直接以 MIT 全量开放 + 赞助为主。

### 3.4 社区反馈与已知问题

- Issue 总量：**185 条、57 条 open**；2026 年新建 58 条；标签仅 `enhancement` 8 条（大多数 issue 未打标签）；无专门 bug 标签。[SAU8]
- 按标题+正文关键词粗分（会重叠）：平台支持/新增 61；登录/cookie/掉线 59；页面改版/找不到元素/超时 44；API/插件/回调/版本 27；发布失败/未真正发布/草稿 24；验证码/风控/封号/限流 22；收费/许可 17。**登录态失效与平台改版是最高频的两类技术问题**。[SAU8]
- 封号/限流/风控相关（社区自述，未独立核实；项目无官方统计数据）：
  - [#289](https://github.com/dreammis/social-auto-upload/issues/289)（2026-09-18，open，6 评论）：小红书“风控太严格了，被判定疑似 AI/自动化工具发布笔记”；评论称“我就发了一条测试视频，也被提示了”“我用有头也会触发风控”“我直接被封了 15 天”。
  - [#188](https://github.com/dreammis/social-auto-upload/issues/188)（2026-03-28，open）：维护者称小红书平台风控严格，建议小批量、有头模式发布，并提示不要制造 AI 低质内容。
  - [#154](https://github.com/dreammis/social-auto-upload/issues/154)（2025-11-17，closed）：问“通过当前项目发布有被限流、警告或者封号的吗？”维护者回复大意：看账号数量，10 个以内问题不大（办公室同一 WiFi 同 IP、多人上问题不大），几十上百个建议独立 IP——属经验之谈，不是平台官方规则。
  - [#160](https://github.com/dreammis/social-auto-upload/issues/160)（2025-12-02，closed）：连续发布几条导致账号掉线、cookie 失效；维护者称“正常风控，新环境抖音自然风控，稳定之后概率会少很多”。
  - [#210](https://github.com/dreammis/social-auto-upload/issues/210)（2026-05-29，open）：B 站 `code 21566`“投稿过于频繁”，冷却 18 小时和重新登录均无效；评论称改用有头模式可发，无头容易被 ban（未证实因果）。
  - [#102](https://github.com/dreammis/social-auto-upload/issues/102)（2025-04-21，closed）：用户建议加 AI 内容审查，“不然容易变成一键封号小助手”；回复认为没办法做到和平台一致。
  - [#215](https://github.com/dreammis/social-auto-upload/issues/215)（2026-05-31，open）：社区分享多账号指纹浏览器/代理隔离方案，称多账号同环境批量上传“轻则限流重则封号”；内容偏资源分享，需自行判断。
- 登录态/cookie/验证码问题（最常见）：
  - [#224](https://github.com/dreammis/social-auto-upload/issues/224)（2026-06-11，open，5 评论）：CLI `--headless` 登录抖音/快手被识别为自动化，二维码扫码后提示“二维码异常”/超时；且 CLI 写的 cookie 不同步到旧 Web UI 账号表。评论中多人称“我也被提醒违规了”。
  - [#124](https://github.com/dreammis/social-auto-upload/issues/124)（2025-07-31，open，12 评论）：抖音登录/发布触发验证码，问怎么跳过；评论区给出有头、轮询验证码等临时做法。
  - [#226](https://github.com/dreammis/social-auto-upload/issues/226)（2026-06-13，closed）：小红书 `creator.xiaohongshu.com` 海外登录已被 ban，建议支持 `creator.rednote.com` 作为可配置域名/回退（CLI 后来支持 `SAU_XHS_CREATOR_BASE_URL`）。
  - [#303](https://github.com/dreammis/social-auto-upload/issues/303)（2026-10-31，open）：YouTube 无头模式下 cookie 检查停在“不受支持的浏览器”页，误判登录态失效；[#78](https://github.com/dreammis/social-auto-upload/issues/78)、[#70](https://github.com/dreammis/social-auto-upload/issues/70)、[#106](https://github.com/dreammis/social-auto-upload/issues/106) 等视频号反复要求重新登录。
  - [#230](https://github.com/dreammis/social-auto-upload/issues/230)（2026-06-16，open）：抖音 2026 Q2 创作者中心改版后 `sau douyin login` 端到端失败；[#333](https://github.com/dreammis/social-auto-upload/issues/333)（2026-12-12，open）微信公众号登录不上；[#283](https://github.com/dreammis/social-auto-upload/issues/283)（2026-09-03，open）抖音登录不成功。
- 页面改版/自动化失效（与登录问题并列高频）：
  - [#307](https://github.com/dreammis/social-auto-upload/issues/307)（2026-11-06，open，2 评论）与 [#325](https://github.com/dreammis/social-auto-upload/issues/325)（2026-12-08，open）：抖音上传卡在“文件解析中 0%”，定位为 `patchright 1.58.2` 改写 CSP / `stealth.min.js` 干扰 blob Worker，需升级 patchright 或调整注入；说明浏览器自动化与平台反自动化持续对抗。
  - [#200](https://github.com/dreammis/social-auto-upload/issues/200)：抖音发布新增“作者声明”步骤导致脚本无法自动完成；[#275](https://github.com/dreammis/social-auto-upload/issues/275)：抖音图文发布标题 placeholder 改版后超时；[#252](https://github.com/dreammis/social-auto-upload/issues/252)：视频号登录二维码 iframe 改为 qrconnect，提取逻辑失效；[#262](https://github.com/dreammis/social-auto-upload/issues/262)：视频号横版封面误选隐藏弹窗导致失败。
  - 维护/安全类： [#183](https://github.com/dreammis/social-auto-upload/issues/183) 维护者征集重构；[#214](https://github.com/dreammis/social-auto-upload/issues/214) 安全审计指旧 Web 后端缺少鉴权/路径遍历/CSRF；[#329](https://github.com/dreammis/social-auto-upload/issues/329)（2026-12-09，open）`bilibili_uploader` 的 tarfile 解压/路径穿越风险；[#336](https://github.com/dreammis/social-auto-upload/issues/336)（2026-12-24，open）独立代码审计帖（提到 star 数约 17,752）。
- 正面信号：17.7k stars、3k forks、44 贡献者，说明需求真实；但 issue 中大量“登录/改版/风控”表明其维护成本高、账号风险不可忽视，且维护者自述精力有限。

### 3.5 赛道归类

- **B（非官方自动发布 / RPA）**。
- 一句话理由：用 `patchright` 驱动本地浏览器、以登录后的 cookie/`storage_state` 自动完成上传与点击发布（B 站经 biliup，部分旧流程走本地直连接口），不走官方发布 API，且 README 明确选择浏览器自动化而非官方 API；属于典型的非官方自动发布。

---

## 4. 横向对比（机制与风险）

| 维度 | MultiPost | 麦田 / 麦田发布助手 | social-auto-upload |
| --- | --- | --- | --- |
| 交付形态 | Chrome/Edge 扩展（另有 Desktop 客户端） | 本地 Node 守护 + 网页大屏 + 专用 Chrome + Chrome 扩展 | Python CLI + Agent Skills（另有已不主推的旧 Web） |
| 自动化方式 | 扩展在平台页面内注入适配器；DOM + 页面 fetch | 扩展 `chrome.debugger`/CDP 操作专用 Chrome；Node 守护调度 | `patchright` 浏览器自动化 + `stealth.min.js`；B 站 biliup |
| 是否自动点发布 | 动态/部分文章可自动（`isAutoPublish`）；公开源码的视频表单固定只填不发 | 国内四家只填不发（人工点）；X/YouTube/Instagram 等回读后自动提交 | 默认自动填写并点发布（全自动） |
| 凭据/账号 | 不存密码；复用浏览器登录态；账号元数据存 `chrome.storage.local` | 不存平台密码；专用 Chrome profile 保存登录态 | 不存密码；本地 `cookies/<平台>_<账号>.json` 保存 `storage_state` |
| 是否经过第三方服务器 | 手动发布本地执行；配置 API Key 后每 30s ping multipost.app（带平台/账号元数据）；REST API 与 AI 智能发布经 multipost.app/UnderSky | 发布与数据本地执行；可选飞书/Cloudflare/自有站点/小鹅通；AI 写文案需连知识站 mdldm.club | 未发现项目方服务器或遥测；直连平台；依赖从 GitHub/npm 下载 |
| 排期/数据 | 有排期/定时字段与适配器；未见完整数据看板证据 | 排期、防重、数据采集/大屏/复盘/转化/飞书通知 | 定时发布；无统一数据看板（CLI/脚本为主） |
| 收费 | 普通发布免费；AI 智能发布 ¥9.9/月起；海报按量 | 开源版免费；会员 ¥499/年；团队 ¥16,800/年起；企业 ¥30,000 起 | MIT 免费 + 赞助/打赏 |
| 主要风险 | 平台改版失效、只填不发/假成功、自动发布语义混乱、REST API 字段 bug；未检索到封号报告 | 平台改版、小红书 AI 托管/AI 工具处置风险（#77）；维护者承认风险非零 | 封号/限流/掉线报告最多；headless 被识别、验证码、平台改版；维护者精力有限 |
| 对非技术用户门槛 | 低–中（装扩展即可；自动发布/API 需理解开关） | 中–高（Node ≥22.5、专用 Chrome、守护进程、Agent/Skill、配置） | 中–高（Python 环境、patchright 浏览器、CLI、cookie/登录排障） |

---

## 5. 对我们产品的含义（以下为推断，需用访谈/付费测试验证）

### 5.1 它们覆盖了规划的哪些价值

- **直接覆盖**：
  - 「多平台分发执行」：三家都能把一条内容送到多个平台；MultiPost 覆盖文章/视频/动态/播客，social-auto-upload 覆盖 18 个平台条目（含文章/图文），麦田覆盖 7 个视频平台 + 可选快手 + Threads。
  - 「排期/定时」：三家均有；「数据」：麦田覆盖最完整（播放/互动/粉丝、复盘、周报、转化归因、飞书通知），MultiPost/social-auto-upload 以发布/填写为主。
  - 「AI 辅助」：MultiPost 已有 ¥9.9/月 的 AI 智能发布（AI 填表/补齐/内置 AI），麦田有发布 skill + 插件 AI 写文案；说明 AI 写文案/填表本身不是稀缺能力。
  - 「Agent/API 集成」：social-auto-upload 提供 CLI + Agent Skills；MultiPost 提供 Extension API + REST API；麦田提供发布 skill 与本地网页/飞书；三者都照顾到了自动化/Agent 用户。
- **未覆盖 / 覆盖很弱**：
  - **A 赛道核心「合规发布包 / 手动复制导出」**：三者都没有“只生成各平台可复制的原生版本与手动发布清单、完全不接触账号”的交付形态；它们都建立在浏览器登录态或 cookie 上，属于工具自动化（麦田偏半自动）。
  - **平台原生内容适配**：麦田 #24 明确“一期只支持一条成片，做不了 9:16 与 16:9 多版本”；MultiPost/social-auto-upload 也是把用户已有文案/文件填进各平台，不做多比例视频、字幕、剪辑、封面/标题的系统化重制。
  - **合规预检/规则解释/审计**：麦田只有发布前校验（字数、禁词、封面比例、faststart 等）和平台“坑”的文档；三家均无合规规则库、违规风险解释、审计/审批流。
  - **非技术用户开箱即用**：MultiPost 扩展门槛最低；麦田需要 Node/专用 Chrome/Agent；social-auto-upload 需要 Python/CLI/cookie 排障。都不是面向“不会装环境的小白”的托管式交付。
  - **服务/责任**：开源项目不提供 SLA/合规责任；麦田提供会员群/咨询，但明说“不保证不被平台处理”。

### 5.2 我们的差异化还剩什么

1. **零自动化、零账号接触的安全边界**：不保存 cookie、不装扩展、不注入页面、不模拟操作、不自动点发布；在当前平台打击“AI 托管运营”（麦田 #77 引用的 2026-03-10 小红书治理公告）的环境下，这是可讲清楚的差异点。需要诚实表述为“降低工具侧风险、不承诺平台不处置”，而不是“绝不封号”。
2. **原生适配而非“同稿群发”**：把 1 条内容生成为各平台原生版本（多比例成片/封面、标题、正文、标签、字幕/剪辑、平台调性），这正是麦田 #24、MultiPost/social-auto-upload 未覆盖、且前序调研列为首要痛点的部分。
3. **合规交付包 / 可审计流程**：导出包、复制清单、发布确认、规则解释、违规预检、审批/留痕；适合对“账号安全 + 品牌合规”敏感的腰部创作者、工作室与企业，而非追求批量矩阵的极客。
4. **低门槛 + 服务**：无需 Node/Python/专用 Chrome/Agent；中文界面/人工交付/售后；开源工具没有服务责任，麦田的服务偏“教你搭/私有化”，并非合规发布服务。
5. **数据/转化**：麦田已免费覆盖大量数据能力，纯“数据看板”不是我们的差异化；差异化应是“合规发布 + 原生适配”产生的结构化数据（哪版内容在哪个平台表现好），而不是再做一个通用大屏。

### 5.3 定价 19 元/月是否会被免费开源替代？

- **若价值主张是“一键分发 / 自动发布 / 排期 / 数据看板”**：**会被免费开源直接替代，且 19 元/月处于劣势**。
  - 麦田开源版免费（MIT），且其数据大屏/复盘/转化/排期是免费核心；social-auto-upload 全量 MIT 免费；MultiPost 普通发布免费、AI 智能发布月付仅 **¥9.9**（低于 19 元）。
  - 麦田会员 ¥499/年（约 ¥41.6/月）还包含完整源码、适配新平台 skill、社群与咨询；说明“工具功能”本身很难收高价，付费点更可能在服务/源码/社群。
  - 这些开源工具的获取成本主要是“时间与技术门槛”，对技术型创作者几乎为零；对非技术用户，MultiPost 扩展已把门槛降到很低（普通发布免费）。
  - 前序 `creator-pain-points.md` 也指出个人创作者价格敏感、免费/低价分发工具已内卷；纯“发布自动化”不是好的溢价点。
- **若价值主张是 A 赛道的「合规发布包 / 手动复制导出 + 原生适配 + 合规预检 + 零自动化」**：**这三家开源工具不直接替代**，19 元/月可作为低门槛尝鲜价，但能否成立取决于：
  - 用户是否愿意为“更安全但不自动发布”付费：手动复制粘贴本身免费，用户付费买的是**省时（多平台原生版本）＋质量（适配）＋安心（合规/不碰账号）**；如果只是“把同一份文案复制到 6 个平台”，19 元/月会被免费工具/手工流程替代。
  - 目标人群：非技术、怕封号、需要合规交付的腰部创作者/小工作室更匹配；追求全自动矩阵的用户会直接选免费开源。
  - 产品边界：不承诺“绝不封号”，而是明确“工具零接触账号 + 发布前风险提示 + 人工确认”；把合规责任边界写清，避免麦田 #77 式的归因争议。
- **定价建议（推断）**：19 元/月适合作为“合规导出/原生适配”个人版入门价，但建议把免费版做成基础手动导出钩子，19 元版卖多平台原生版本、合规模板/预检、批量导出与模板复用；不要与开源比“平台数量/自动发布”。若 19 元版只包含填表和排期，获客后会被 MultiPost（9.9 元 AI 版）或免费麦田/social-auto-upload 分流。
- **一句话判断（推断）**：开源项目已经免费覆盖了“发布自动化 + 数据大屏”的基础能力，19 元/月卖这些会被替代；它们没有覆盖的是“合规、安全、原生适配、非技术可用”的组合，19 元/月只有在明确卖这套组合时才站得住。

---

## 6. 未找到可靠来源 / 待核实

1. **Chrome Web Store 安装量/评分**：`chromewebstore.google.com` 在本次环境网络不可达，MultiPost 与麦田发布助手的安装量、评分、商店版具体版本未能从商店页核实；仅能引用 README 中的商店链接及 issue 评论中的版本号（如麦田商店版 0.7.1）。
2. **MultiPost 商店版真实行为与公开源码的差异**：公开仓库是“source-only snapshot”，官方发行包包含未公开的 Agent 模块；商店版 1.5.4+ 是否已改变视频自动发布、是否新增自动发布，不在公开仓库中，无法核实。
3. **MultiPost Desktop**：主仓库 `leaperone/MultiPost-Desktop` 本次 API 返回 404，无法核实其源码与许可证；Release README 自称 MIT，但 Release 仓库没有 LICENSE 文件；桌面端是否收费/功能边界仅有 Release 说明与定价页“Desktop 智能发布暂用自己的模型 Key”可参考。
4. **MultiPost 的封号/限流案例**：issue 中未检索到明确封号/限流用户报告，仅 #205 有小红书“风险插件/浏览器异常”提示（且维护者未复现）；无法据此判断真实处罚率。
5. **麦田发布助手 0.7.x 源码与许可证**：公开仓库停在 0.5.1 且已归档，0.7.1 的 AI 写文案、自动提交等行为只能依据 README/issue 评论，未见源码；README（MIT）与仓库 LICENSE（Apache-2.0）不一致。
6. **麦田 #77 的因果**：用户报告小红书笔记被处置为“已不可被他人查看”，理由是“AI 托管发文/互动”“AI 工具托管运营账号”；但最终发布由用户点击、时间间隔 20–30 分钟，无法证明处置由麦田插件导致，应视为社区反馈而非因果结论。
7. **麦田官网价格时效**：会员 ¥499/年、团队 ¥16,800/年起、企业 ¥30,000 起、FDE ¥10,000 起/月为官网检索日页面；会员页同时留有“优惠码 REPLAY50 减 50 年度会员 ¥449（原价 ¥499），11 月 30 日 24 点截止”的文案，当前是否仍可购买/价格是否调整未核实。
8. **social-auto-upload 全平台是否完全不用官方 API**：主线以 `patchright` 浏览器自动化为主；B 站经 biliup；旧版小红书有本地直连适配器；本次未逐平台、逐适配器核实是否混用官方 OpenAPI。README 明确 YouTube 使用浏览器自动化而非官方 API（原因：未审核 API 项目的视频被锁私享），可确认 YouTube 路径不是官方 API。
9. **封号/限流的量化数据**：三家均无平台官方数据或系统调查；本报告只能列出 issue/评论中的零散自述，不能计算发生率，也不能证明“有头/半自动就一定安全”。
10. **第三方审计/隐私实测**：未对三家工具做网络抓包、权限审计或第三方安全审计；关于“不存密码/不上报数据/不经过第三方服务器”的结论来自源码检索与项目自述，不等于完整安全证明；social-auto-upload 已有社区安全 issue（#214、#329、#336）。
11. **2026 年后的平台规则/页面变化**：本报告只反映 2026-12-24 的仓库/文档/issue 状态；各平台 DOM、风控策略、API 政策随时变化，需在实施前复核。
12. **二手媒体报道**：本次未找到可靠二手报道（今日头条搜索本次返回 0 条结果，检索日期 2026-12-24）；报告主要依据项目一手仓库/网站与 GitHub issue 社区反馈。

---

## 7. 来源索引

> 类型说明：**一手-仓库/API**＝GitHub API 或仓库源码/文档；**一手-官方**＝项目官网/官方文档；**社区**＝GitHub issue 用户自述（未核实）。全部访问/检索日期：2026-12-24。

### 7.1 MultiPost

- [MP1] GitHub 仓库首页与元数据（`GET /repos/leaperone/MultiPost-Extension`，GitHub REST API 快照 2026-12-24）：<https://github.com/leaperone/MultiPost-Extension>
- [MP2] README.md（含开源快照说明、官网/文档/商店链接、联系方式）：<https://github.com/leaperone/MultiPost-Extension/blob/main/README.md>
- [MP3] docs/README-zh.md：<https://github.com/leaperone/MultiPost-Extension/blob/main/docs/README-zh.md>
- [MP4] src/sync/common.ts（标签页创建、`chrome.scripting.executeScript` 注入）：<https://github.com/leaperone/MultiPost-Extension/blob/main/src/sync/common.ts>
- [MP5] src/components/Sync/VideoTab.tsx、DynamicTab.tsx（`isAutoPublish` 行为）：<https://github.com/leaperone/MultiPost-Extension/blob/main/src/components/Sync/VideoTab.tsx>、<https://github.com/leaperone/MultiPost-Extension/blob/main/src/components/Sync/DynamicTab.tsx>
- [MP6] src/sync/account.ts、src/sync/account/x.ts、src/sync/video/douyin.ts（账号信息读取、DOM 操作）：<https://github.com/leaperone/MultiPost-Extension/blob/main/src/sync/account.ts>、<https://github.com/leaperone/MultiPost-Extension/blob/main/src/sync/account/x.ts>、<https://github.com/leaperone/MultiPost-Extension/blob/main/src/sync/video/douyin.ts>
- [MP7] src/background/index.ts、src/background/services/api.ts（30 秒 ping、API Key、platformInfos）：<https://github.com/leaperone/MultiPost-Extension/blob/main/src/background/index.ts>、<https://github.com/leaperone/MultiPost-Extension/blob/main/src/background/services/api.ts>
- [MP8] package.json（版本 1.5.1、manifest 权限）：<https://github.com/leaperone/MultiPost-Extension/blob/main/package.json>
- [MP9] GitHub Releases / Commits：<https://github.com/leaperone/MultiPost-Extension/releases>、<https://github.com/leaperone/MultiPost-Extension/commits/main>
- [MP10] 官方网站：<https://multipost.app/>
- [MP11] 官方文档 Quick Start（自动发布、FAQ）：<https://multipost.app/docs/zh/user-guide/quick-start>
- [MP12] 官方文档 Pricing（WIP）：<https://multipost.app/docs/zh/user-guide/pricing>
- [MP13] MultiPost Desktop Release 仓库与 README：<https://github.com/leaperone/MultiPost-Desktop-Release>、<https://github.com/leaperone/MultiPost-Desktop-Release/blob/main/README.md>
- [MP14] GitHub Issues（列表与关键词检索；具体 issue 链接见正文）：<https://github.com/leaperone/MultiPost-Extension/issues>

### 7.2 麦田 / 麦田发布助手

- [MT1] GitHub 主仓库与元数据（`GET /repos/CzzzzzzJ/mdldm-maitian`，2026-12-24）：<https://github.com/CzzzzzzJ/mdldm-maitian>
- [MT2] 主仓库 README.md（架构、平台、自动/手动边界、隐私、FAQ 入口）：<https://github.com/CzzzzzzJ/mdldm-maitian/blob/main/README.md>
- [MT3] docs/faq.md（常见问题：封号、Windows、掉线、高危插件等）：<https://github.com/CzzzzzzJ/mdldm-maitian/blob/main/docs/faq.md>
- [MT4] 发布助手源码仓库、README、manifest、LICENSE：<https://github.com/CzzzzzzJ/mdldm-maitian-publisher>、<https://github.com/CzzzzzzJ/mdldm-maitian-publisher/blob/main/README.md>、<https://github.com/CzzzzzzJ/mdldm-maitian-publisher/blob/main/manifest.json>、<https://github.com/CzzzzzzJ/mdldm-maitian-publisher/blob/main/LICENSE>
- [MT5] 麦田官网（开源版/会员版/团队/企业报价）：<https://maitian.mdldm.club/>
- [MT6] 作者知识站年度 VIP 页：<https://www.mdldm.club/ai-course-promotion>
- [MT7] 主仓库 Releases / Commits / Contributors：<https://github.com/CzzzzzzJ/mdldm-maitian/releases>、<https://github.com/CzzzzzzJ/mdldm-maitian/commits/main>
- [MT8] 主仓库 Issues（具体 issue/PR 链接见正文）与发布助手 issue：<https://github.com/CzzzzzzJ/mdldm-maitian/issues>、<https://github.com/CzzzzzzJ/mdldm-maitian-publisher/issues>

### 7.3 social-auto-upload

- [SAU1] GitHub 仓库与元数据（`GET /repos/dreammis/social-auto-upload`，2026-12-24）：<https://github.com/dreammis/social-auto-upload>
- [SAU2] README.md（平台能力表、登录/验证码、许可证、赞助、Agent Skills）：<https://github.com/dreammis/social-auto-upload/blob/main/README.md>
- [SAU3] docs/install.md、pyproject.toml、conf.example.py：<https://github.com/dreammis/social-auto-upload/blob/main/docs/install.md>、<https://github.com/dreammis/social-auto-upload/blob/main/pyproject.toml>、<https://github.com/dreammis/social-auto-upload/blob/main/conf.example.py>
- [SAU4] uploader/douyin_uploader/main.py、sau_commands/arguments.py（patchright、`storage_state`、cookie 路径）：<https://github.com/dreammis/social-auto-upload/blob/main/uploader/douyin_uploader/main.py>、<https://github.com/dreammis/social-auto-upload/blob/main/sau_commands/arguments.py>
- [SAU5] docs/CLI.md（登录、验证码、平台参数）：<https://github.com/dreammis/social-auto-upload/blob/main/docs/CLI.md>
- [SAU6] uploader/bilibili_uploader/runtime.py、docs/legacy-web.md（biliup 下载、旧 Web 定位）：<https://github.com/dreammis/social-auto-upload/blob/main/uploader/bilibili_uploader/runtime.py>、<https://github.com/dreammis/social-auto-upload/blob/main/docs/legacy-web.md>
- [SAU7] Releases / Commits / Contributors：<https://github.com/dreammis/social-auto-upload/releases>、<https://github.com/dreammis/social-auto-upload/commits/main>
- [SAU8] GitHub Issues（列表与关键词检索；具体 issue 链接见正文）：<https://github.com/dreammis/social-auto-upload/issues>
- [SAU9] LICENSE（MIT）：<https://github.com/dreammis/social-auto-upload/blob/main/LICENSE>
- [SAU10] 文档站入口（仓库主页指向）：<https://sap-doc.nasdaddy.com/>

### 7.4 检索方法与局限

- GitHub 元数据（stars/forks/pushed_at/创建时间/许可/归档状态）通过 GitHub REST API 读取（2026-12-24 09:05 UTC 左右快照）；issue 列表通过 GitHub API 分页拉取后本地统计，关键词分类为粗分。
- 公开源码通过 GitHub API/`codeload` 下载到本地 `.tmp/research/oss/` 后检索（MultiPost 全仓库；social-auto-upload 浅克隆）；麦田源码级核对有限，主要依赖 README/FAQ/API/issue。
- 官方网站通过 HTTP 直接抓取文本（multipost.app/docs、maitian.mdldm.club、mdldm.club）；Chrome Web Store 页面抓取失败，未使用其数据。
- 未使用任何浏览器登录态或私有数据；未执行仓库中的代码，仅做文本检索；未对任何平台进行实际发布测试。
- 星标/issue 数据随日期变化；本报告数值是检索日快照，不构成对项目未来活跃度或安全性的保证。
