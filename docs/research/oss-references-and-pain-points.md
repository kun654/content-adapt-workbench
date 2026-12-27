# 开源/本地参考仓库调研：可复用设计、同赛道亮点与待解决痛点

- 检索/整理日期：2026-12-26
- 范围：① 同赛道开源项目（跨平台发布、排期、数据分析、社媒 Agent）；② 本地参考仓库（OpenDot、miniclaw、craft-agents-oss、AiNativeDianping）的工程机制；③ 前序调研 `creator-pain-points.md`、`creator-voices.md`、`official-publish-apis.md`、`oss-competitors.md` 的结论。
- 证据分级：**仓库一手**（README/LICENSE/设计文档/GitHub API）＞**社区反馈**（issue 自述）＞**推断**。星标为快照值，会变动；竞品能力来自 README/官方文档，未逐项运行验证。
- 本文为调研结论与建议；其中可复用设计已反馈并落到对应票据（票号为 2026-12-26 二次调整后编号：新增票 07 本地创作浏览器连接器，原 07–20 顺延为 08–21）。

---

## 0. 一眼结论

1. **同赛道已经卷透“排期 + 自动发布 + 数据看板”，而且头部项目大多依赖浏览器登录态、Cookie 或 RPA**。平台规则（抖音、视频号、微信公众平台 3.27）明确限制未经许可的自动化接入/替代真人发布，小红书自动化上传存在封号个案。继续做“一键自动发布”既没有差异化，也有账号安全风险。
2. **开源项目没有覆盖的空白，正好是我们的非 Agent 主路径（票 04–09）**：本地创作浏览器连接器（票 07，本机可见浏览器、只读自己账号数据，不自动提交）只解决“数据获取与减少复制”，核心价值仍是“同一母稿 → 各平台原生版本 → 素材/发布包 → 规格与合规预检 → 人工发布回执 → 确定性复盘”。同赛道没有项目把这条链路做成“合规交付包 + 人工发布引导 + 本地只读同步”。
3. **工程上最值得复用的设计不在发布器里，而在 Agent 工作台类仓库**：审批不可变 intent / 单赢家 dispatch / uncertain 不自动重试（OpenDot）；记忆 revision + CAS + 幂等 + 服务端 provenance（miniclaw）；权限矩阵配置化（craft-agents-oss）；声明式策略/预算与不确定态对账（AiNativeDianping）；元数据白名单观测（OpenDot）。分别对应票 12、14、12、11/12、17。
4. **目标人群（1 万–50 万粉腰部创作者、1–3 人小工作室、需要合规交付的代运营/品牌）最值得解决且我们能落地的痛点排序**：
   1) 一稿多平台**原生适配 + 发布包**（不是同稿群发）；
   2) 发布前**规格与合规预检**（硬上限/软建议双档、规则有来源和日期）；
   3) **统一回执 + 确定性周报**（数据诚实，不编造）；
   4) **可控透明的人机协作**（草稿优先、人工确认、失败原因可追溯）；
   5) 账号/风格画像与素材资产复用；
   6) **T+N 复盘与“发布前判断 → 结果 → 经验规则”**（见舟已验证，建议 M2 后再单独评估，不扩当前范围）。
5. **不抄**：自动发布/RPA/爬虫/矩阵群控；AGPL/GPL/NC/无根 LICENSE 项目的代码；不把“绝不封号”写进文案。

---

## 1. 同赛道开源项目盘点

| 项目 | 许可 | Stars（快照） | 定位与亮点 | 对我们的参考价值 / 不能照搬的点 |
| --- | --- | --- | --- | --- |
| [Postiz](https://github.com/gitroomhq/postiz-app) | AGPL-3.0 | 44.5k | 自称 agentic social media scheduling；多平台 provider、日历/队列、AI、分析、团队、API/n8n | 产品信息架构（日历/队列/分析）可学；**AGPL 不拷代码**；西方平台为主 |
| [Mixpost](https://github.com/inovector/mixpost) | AGPL-3.0 | 4.1k | Laravel/Vue；每平台单独版本、日历日/周/月、媒体库、模板/标签/变量、RSS 自动发、队列；Pro 有审批、团队、AI、分析 | “每平台版本 + 素材库 + 模板/变量 + 日历”与我们的 04/06 同构；**AGPL 不拷代码** |
| [Wechatsync](https://github.com/wechatsync/Wechatsync) | GPL-3.0 | 6.8k | Chrome 扩展，复用浏览器登录 Cookie 调平台 Web API，无第三方服务器；30+ 中文平台；草稿优先；网页转 Markdown、图片自动上传；支持 MCP/CLI | 草稿优先、适配器隔离、Markdown 导入可参考；**Cookie/自动化 + GPL 不抄** |
| [MultiPost](https://github.com/leaperone/MultiPost-Extension) | Apache-2.0（商店版含闭源 Agent 模块） | 4.0k | 浏览器扩展，50+ 平台适配器；部分只填不发、部分可自动；AI 智能发布付费（¥9.9/月） | 适配器分层与变换思路可学；issue 显示平台改版、自动/手动语义混淆是长期痛点；不依赖其闭源模块 |
| [麦田](https://github.com/CzzzzzzJ/mdldm-maitian) | MIT | 3.4k | 本地 Node 守护进程 + SQLite + 专用 Chrome CDP + 扩展；7+ 平台；飞书卡片通知 + 数据大屏；国内平台只填、人工发 | 本地优先、SQLite、专用 Chrome profile 只读同步自己数据、填表后由人点发布、发布前校验可参考（对应我们票 07/09 的本地连接器方向，但改为系统 Edge/Chrome 持久 profile + 固定适配器 + 绝不提交）；会员/团队收费；社区有“AI 托管”处置争议（未证因果） |
| [social-auto-upload](https://github.com/dreammis/social-auto-upload) | MIT | 17.8k | Playwright + Cookie，批量/定时上传抖音/小红书/视频号/TikTok/YouTube/B 站；CLI + Agent Skills | 自动化/RPA 风险高；它的 CLI/结构化语义说明“可编程接口”有需求，但路线与我们相反 |
| [xiaohongshu-mcp](https://github.com/xpzouying/xiaohongshu-mcp) | Apache-2.0 | 17.9k | MCP 操作小红书（登录/发布图文/搜索/评论） | 证明 Agent-native 工具需求真实；自动发布风险 → 我们只参考“只读 MCP”，不做写型 MCP |
| [Easel](https://github.com/ZJU-REAL/Easel) | Apache-2.0 | 5.6k | OpenClaw 驱动的私人生成/进化社媒助手；发现→策划→创作→发布→归因五工作流；账号画像、113 Skills、内容日历、趋势雷达、多平台版本、发布前检查、数据回收、画像记忆；10 个中外平台 | **最接近“全链路”**，重点借鉴：账号画像、多平台版本、发布前检查、复盘归因；README 自警小红书自动发布有风控 |
| [见舟媒体工作台](https://github.com/tangchengjiao/jianzhou-media-workbench) | Apache-2.0 | 356 | FastAPI + SQLite + Vue 本地优先；工作总台、IP 档案、账号运营、内容雷达、内容拆解、创作工坊、视觉工厂、内容计划、渠道运营、数据复盘、资料中心、系统设置（成本预算） | 借鉴“发布前判断 → T+1/T+3/T+7 快照 → 可审核经验规则”“内容母题—素材关系”；成本预算意识 |
| [langchain social-media-agent](https://github.com/langchain-ai/social-media-agent) | MIT | 3.1k | URL → Twitter/LinkedIn 帖子；LangGraph；HITL 处理平台认证与 accept/reject；cron 定时 | 人工审核流 UX（接受/拒绝/修改）可参考票 12/13 |
| [Beav](https://github.com/Jamailar/Beav) | MIT-NC | 2.8k | 小红书 AI 运营工作台；20+ 平台素材包、采集/评论下载/素材库/选题/AI 写作/封面/图文/剪辑、本地优先、长期记忆 | 产品形态可看；**非商业许可，不复用代码**；采集类功能不碰 |
| [OpenCreator](https://github.com/krillinai/OpenCreator) | Apache-2.0 | 15.2k | 创作者 AI workspace & Skills（脚本/视频/图片/配音/翻译/剪辑） | 与发布工作台相邻；参考 Skills 的组织方式，不做重内容生产 |
| [MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) | —（已 archived，代码删除） | 71.7k | 平台内容采集 | **反面证据**：爬虫路线法律/平台风险高，已永久停更 |
| [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | MIT | 150.9k | 主题一键生成短视频 | 邻接内容生产，不在范围 |

**小项目信号**：[qianjin-content-repurposer](https://github.com/ZOORO-NEW/qianjin-content-repurposer)（MIT，~21 stars）做“一篇内容 → 6 平台改写”；说明“一稿多平台改写”是独立需求，但成熟供给仍缺。

---

## 2. 同赛道真正的功能亮点

1. **每平台版本 + 素材库 + 模板/变量 + 日历队列**（Mixpost、Postiz）：不是“一份内容复制 N 次”，而是每平台独立版本、独立素材、独立排期。我们票 04/06 已覆盖核心。
2. **草稿优先 + 人工确认**（Wechatsync、麦田、MultiPost 的“只填不发”）：把“填写”和“发布”分开。我们的发布辅助 A（复制引导/跳转/核对）与 B（本地连接器只填不提交）是同一方向，但更彻底：A 路径完全不接触账号，B 用户亲手点发布。
3. **适配器隔离与降级**（MultiPost、麦田、Wechatsync）：平台改版只影响单个 adapter；找不到选择器要有明确失败与回退。我们票 09 已有“选择器缺失 → 回退复制引导”。
4. **多平台版本 + 发布前检查**（Easel、见舟）：Easel 有发布前检查；见舟有“对照发布前判断沉淀可审核经验规则”。我们票 05 用数据驱动规则，比写死在代码里更可审计。
5. **账号画像 / IP 档案**（Easel、见舟）：把“我是谁、面向谁、语气如何、历史表现”沉淀下来。我们已有项目/风格卡（02）与记忆（13），不必另起“画像”大模块。
6. **发现 → 策划 → 创作 → 发布 → 归因闭环**（Easel、见舟）：亮点在闭环与复盘归因，不在某个单点 AI 功能。我们把闭环拆成非 Agent 可先用的 04–09，再用 15 的 AI 增量增强，正是这个思路。
7. **HITL 审核 UX**（langchain social-media-agent）：accept / reject / 修改再执行。票 12/13 的审批卡片与“批准前可编辑参数、拒绝后不能复用旧审批”可以借用。
8. **可编程与结构化失败原因**（social-auto-upload CLI、Wechatsync MCP、创作者自述 C3）：登录过期 / 参数错误 / 平台拒绝 / 网络要分开。我们票 12/17 的错误分类与事件记录可对齐。
9. **明确缺口**：上述项目**没有一个**做“零账号接触的原生多平台适配 + 合规预检 + 可复核发布包 + 手动回执 + 复盘”的组合；麦田 issue #24 明确“一期只支持一条成片，做不了 9:16 与 16:9 多版本”；MultiPost/ social-auto-upload 只是把已有文案/文件填进各平台。

---

## 3. 本地参考仓库：可复用设计 → 对应票

### 3.1 OpenDot（MIT）

- **审批状态机**（`docs/mcp-approvals.md`）
  - 不可变 intent：绑定 owner/workspace/session/tool/catalog/schema/arguments/grant/deadline/cancel generation；参数变化即旧审批作废。
  - 状态：`pending → approved → dispatching → completed`；拒绝/过期/取消不能回到审批。
  - **单赢家 dispatch**：发出副作用前用持久化条件更新抢占 dispatch 标记，保证同一 intent 只执行一次。
  - 发出后丢 ACK/错误 → `uncertain`，**不自动重试**；无回滚声明则如实记录。
  - 取消 generation：取消后即使旧审批送达也不能执行。
  - 测试覆盖：进程在 dispatch 前 / 后 / effect 后被杀。
- **可观测性**（`docs/langfuse-node-observability.md`）
  - 仅管理员显式配置后导出；密钥不进入浏览器/Runner/模型/span。
  - metadata-only 白名单 + 哈希标识 + 确定性 sampling。
  - 导出失败不影响业务；区分 admission wait 与 provider latency；未定价记为 unknown 而非 0；队列字节上限/重试/关闭预算。
- **产品形态**：对话优先，工作/审批/上下文按需展开，移动端审批 Sheet，高级运行细节放 Workspace/Runtime。
- **落到我们**：票 12（状态机、dispatch 标记、uncertain 不重试、取消 generation、幂等）；票 17（元数据白名单、密钥隔离、导出非阻塞、延迟拆分、unknown）；票 13（审批卡片按需展开、移动端可用）。单人本地项目**不需要**照搬它的 AES-GCM/AAD 加密与多租户授权，取状态机与幂等思想即可。

### 3.2 miniclaw（MIT）

- **Workspace Memory v2**（`docs/workspace-memory-v2.md`）
  - 分层：平台身份 / Home Owner Profile / Session 历史 / Workspace Memory。
  - kind：`fact / decision / lesson / open_loop`；带 `validFrom / validUntil / expiresAt`、`importance / confidence`（0–1）。
  - item revision + store revision；`expectedRevision` CAS 冲突返回 409 并**保留用户草稿**。
  - 版本/审计/tombstone；`idempotencyKey` 重放与冲突；provenance 的 sourceType 由服务端生成、不可伪造。
  - 不同运行上下文收紧写权限；Workspace 边界；旧文件迁移单一真相。
- **落到我们**：票 14（修订号 + 乐观并发、冲突保留草稿、幂等键、provenance 服务端生成、kind/有效期/重要度/置信度、tombstone）。不需要平台/Home 多层；单用户、单工作区，保留“事实/决策/经验/待办”四类即可。

### 3.3 craft-agents-oss（Apache-2.0）

- 权限模式：Explore / Ask / Execute（内部 safe / ask / allow-all）；`packages/shared/src/agent/mode-types.ts`、`mode-manager.ts`、`permissions-config.ts`。
- 配置项：`allowedMcpPatterns`、`allowedApiEndpoints`、`allowedBashPatterns`、`blockedTools`、`allowedWritePaths`、`blockedCommandHints`；source 级 MCP pattern 自动限定作用域；有大量权限测试。
- **落到我们**：票 12 的 Explore/Ask/Auto × read/draft/write/irreversible/external 权限矩阵可继续细化，但我们的工具面窄（无 bash、无任意 HTTP、无写型 MCP），只需对工具名与项目范围做白名单，不要引入通用沙箱。

### 3.4 AiNativeDianping（本地参考副本无根 LICENSE，仅架构参考）

- `docs/ARCHITECTURE_AND_PLAN.md`：统一 AI 基座；声明式 `SceneManifest`；五种策略 `fast_tool_route / grounded_agent_loop / guarded_hitl_tx / async_event_pipeline / multi_agent_orchestrator`；`allowedTools`；policy（`requireHitlFor / maxTurns / maxToolCalls / maxTokens / timeoutMs`）；memory recall/writeMode/decay；outputSchema；降级。
- `GuardedHitlTx`：`pending / awaiting_confirmation → approved → executed / failed / effect_may_have_completed` + 对账。
- Model Gateway 基于 pi-ai + deterministic mock（与我们票 10 决定一致）。
- UsageLedger：读回合快照防重复累加；三级记忆（in_flight → confirmed、时效/锁定、版本哈希、诚实缺口）。
- 外部 UGC 当**不可信 Data** 防 prompt injection；Langfuse PII 脱敏；49 条 Golden Cases + self-test；`/xray` 支持 runId 与路径对比。
- **落到我们**：票 11（回合预算/超时/工具次数上限配置化、无进展保护）；票 12（`effect_may_have_completed` 与对账，等价于 OpenDot 的 uncertain）；票 15（外部导入文本/UGC 标记为不可信数据）；票 17（UsageLedger 读回合快照、未定价 unknown）；票 18（golden cases 与自测）。**不照搬**五策略与多 Agent 编排——当前只有单 Agent + 少量工具，不需要 SceneManifest 框架。

### 3.5 pi-coding-agent（已有 spec 已吸收）

Core/Runtime 分离、事件日志、幂等重放、无进展保护、预算/错误分类、确认门清单——已进入 spec 的 Durable Runtime 与权限章节，不重复展开。

---

## 4. 目标群体与仍未被满足的痛点（按痛感 × 频率 × 可落地性排序）

**目标群体（推断，基于前序调研）**：1 万–50 万粉的腰部创作者；1–3 人小工作室/代运营；需要合规交付与留痕的品牌内容岗。不是矩阵号灰产玩家，也不是追求全自动的极客。

| 优先级 | 痛点 | 现有方案的问题 | 我们能落地的解法 | 票 |
| --- | --- | --- | --- | --- |
| 1 | 一条内容 × N 平台 × N 版本，重复劳动 30–60 分钟；各平台标题/标签/比例/封面要求不同 | 开源工具只是把同一份文案/文件填进各平台；麦田明确做不了多比例版本；格式/尺寸要手动改 | 母稿 → 每平台独立版本（3 标题候选、正文/口播、标签、简介、封面文案）；素材排序；发布包 Markdown/JSON 导出与逐字段复制 | 04（核心）、09（发布辅助/连接器预填）、15（AI 生成/重写） |
| 2 | 怕限流/违规/封号，但不知道哪里会出问题 | 规则散落、未核实；工具宣称“合规”却依赖 RPA | 数据驱动规格检查（hard/soft 双档、未核实按 soft、标注来源与日期）+ 确定性合规词表 + AI 标识/水印/版权提示 | 05（规则版）、15（AI 建议） |
| 3 | 发布后要逐平台看反馈，数据分散不会复盘 | 通用数据大屏多，但缺乏与内容/发布的关联；AI 周报容易编数字 | 手动/连接器识别的回执（待发/已发/部分发 + 时间 + 链接）+ 发布日历/提醒 + 连接器只读同步自己账号流量（票 07；CSV/演示数据兜底）+ 确定性周报（无数据明确提示） | 06、07、08（manual）、15（agent 叙述） |
| 4 | 不敢把账号交给“一键自动发布”；登录态过期、平台拒绝没有明确说明 | 自动化工具把“填写”和“发布”混在一起；失败原因不可追溯 | 草稿优先、人工确认、去发布/复制引导、本地连接器只读同步与预填（绝不提交）+ 回执识别、风险告知；登录过期/参数/平台/网络错误分类 | 07、09、12、17 |
| 5 | 风格与素材每次重来，账号人设不稳定 | 聊天记忆不可控、不可删；采集类工具不受信任 | 项目/风格卡 + 可编辑可删除的长期记忆（事实/决策/经验/待办、来源可追溯、修订冲突保留草稿）+ 素材库 | 14（在 04 素材库与 02 风格卡之上） |
| 6 | 发布前判断靠感觉，发布后不知道为何好/坏 | Easel/见舟有归因雏形，但需要大量平台数据，合规与工程量都重；我们不做通用爬虫 | 先用连接器只读同步自己账号的数据（或兜底导入）与发布记录做“发布前判断 → 结果”对照；后续可加 T+N 复盘 | **未立票，建议 M2 后评估** |
| 7 | 高阶用户想把工作台接进 n8n / Claude Code / 自己的 Agent | 现有工具要么封闭，要么是自动发布器 | 内部工具注册表 + 只读 MCP 参考（不做写型 MCP）；CLI/JSON 输出可作后续增强 | 14、16（只读数据源） |
| — | 选题雷达/低粉爆款拆解 | 获客钩子好，但依赖爬平台数据，法律/平台风险高 | 不做自动采集；最多手动导入参考素材 | Out of scope |
| — | 评论/私信聚合、商单/财务、视频剪辑、矩阵群控 | 范围重、合规风险高、非简历核心亮点 | 不做 | Out of scope |

**证据说明**：痛感排序来自前序 `creator-pain-points.md` 的机会粗排与 `creator-voices.md` 的创作者原话；本表新增的竞品缺口（发布包、多比例、合规预检）来自本次仓库一手材料与 `oss-competitors.md`。付费意愿未做访谈验证，不据此下商业结论。

---

## 5. 哪些不要抄 / 风险与许可

| 类型 | 项目 | 处理 |
| --- | --- | --- |
| AGPL-3.0 | Postiz、Mixpost | 只学产品设计，不拷贝/不改写其代码；若未来引入需评估 AGPL 传染性 |
| GPL-3.0 | Wechatsync | 同上 |
| MIT-NC（非商业） | Beav | 不能复用代码 |
| 无根 LICENSE / 许可不明 | AiNativeDianping 本地副本、MultiPost 商店版闭源模块、MultiPost Desktop Release | 只参考架构与产品思路，不拷代码，不依赖 |
| 浏览器自动化/Cookie/RPA | Wechatsync、MultiPost、麦田、social-auto-upload、xiaohongshu-mcp | 不采用其浏览器扩展/导出 Cookie/批量自动发布/云端或无头做法。仅票 07/09 采用受限的本地创作浏览器连接器：本机可见窗口、系统 Edge/Chrome 持久 profile（登录态只留 profile）、单账号、只读同步自己 4 平台数据 + 官方发布页预填、绝不提交/发布、配对令牌哈希可撤销、风险告知与失败停用；不做代理/指纹伪装/验证码绕过/自动互动，不承诺不封号。风险依据：抖音协议 5.1、视频号规范 4.3、微信公众平台 3.27 限制自动化接入/替代真人发布；小红书有自动化上传封号个案（非发生率统计）；官方 API 对个人创作者基本不存在（`official-publish-apis.md`） |
| 爬虫/采集 | MediaCrawler（已 archived、代码删除） | 不做；选题/爆款拆解改为手动导入或不提供 |
| 过度设计 | OpenDot 加密审批/AAD、AiNativeDianping 五策略/多 Agent | 只取状态机、幂等、来源、白名单与对账，不照搬基础设施 |
| 绝对化文案 | 各工具“绝不封号”“官方授权” | 不写；表述为“降低工具侧风险，不承诺平台不处置” |

---

## 6. 已反馈到票的建议（票号为二次调整后编号）

0. **票 07/09 本地创作浏览器连接器（2026-12-26 体验优先决策，替代原小红书扩展）**：连接器作为独立本机进程（`connector/`，不进 Next 构建/容器），Playwright 驱动系统 Edge/Chrome 持久 profile、可见窗口；只读同步自己 4 平台数据（`traffic_records`/`connector_sync_batches`）作为主入口，CSV/演示数据兜底；官方发布页逐字段预填 + 绝不提交 + 回执唯一匹配；配对码一次性换令牌（哈希/可撤销）、仅监听 `127.0.0.1`、风险告知、失败不循环重试并回退手动；CI 只用夹具与假连接器。
1. **票 12 权限与审批**：加入“不可变 intent + 单赢家 dispatch 标记 + uncertain 不自动重试 + 取消 generation + 幂等键 + 进程被杀测试（dispatch 前/后/effect 后）”；外部 UGC/导入内容标记为不可信数据。审批参数快照后任何修改需重新审批（拒绝/过期/取消不能复用）。
2. **票 14 记忆**：加入 `expectedRevision` CAS 冲突保留草稿并提示；`idempotencyKey`；provenance 服务端生成不可伪造；kind 四类 + 有效期/重要度/置信度；删除用 tombstone；单工作区不做多层。
3. **票 17 可观测**：metadata-only 白名单、哈希标识、确定性采样；导出失败不影响业务；admission wait 与 provider latency 分开；未定价记 `unknown`；密钥不进入 span/事件。
4. **票 11 / 15**：`maxTurns / maxToolCalls / maxTokens / timeoutMs` 配置化；无进展保护；AI 失败降级到规则/手动路径；工具调用前校验项目归属。
5. **票 08 或后续小票（待定）**：是否把“T+N 复盘 + 发布前判断对照”纳入非 Agent 路径。见舟已验证这种闭环有价值，但会扩范围；建议先完成 04–09 主线，M2 后再评估是否单开一票。
6. **票 16 Skills**：见舟/Easel 的“上百个 Skills”说明技能数量不是壁垒，少量可验证、可降级的声明式技能 + 只读 MCP 更符合本项目体量。
7. **票 21 求职材料**：本次调研本身可作为“同赛道分析 + 差异化定位 + 设计取舍”的面试素材，并保留“为什么不做自动发布/爬虫”的证据链。

---

## 7. 来源

- 前序调研：`docs/research/creator-pain-points.md`、`creator-voices.md`、`official-publish-apis.md`、`oss-competitors.md`（2026-12-24）
- 同赛道仓库（GitHub API/README，2026-12-24 至 2026-12-26）：
  - https://github.com/gitroomhq/postiz-app
  - https://github.com/inovector/mixpost
  - https://github.com/wechatsync/Wechatsync
  - https://github.com/leaperone/MultiPost-Extension
  - https://github.com/CzzzzzzJ/mdldm-maitian
  - https://github.com/dreammis/social-auto-upload
  - https://github.com/xpzouying/xiaohongshu-mcp
  - https://github.com/ZJU-REAL/Easel
  - https://github.com/tangchengjiao/jianzhou-media-workbench
  - https://github.com/langchain-ai/social-media-agent
  - https://github.com/Jamailar/Beav
  - https://github.com/krillinai/OpenCreator
  - https://github.com/NanmiCoder/MediaCrawler
- 本地参考仓库（仅阅读，未复制代码）：
  - https://github.com/helsome/OpenDot （`docs/mcp-approvals.md`、`docs/langfuse-node-observability.md`、README）
  - https://github.com/helsome/miniclaw （`docs/workspace-memory-v2.md` 等）
  - https://github.com/lukilabs/craft-agents-oss （权限模式与 `permissions-config.ts`）
  - AiNativeDianping 本地副本（`docs/ARCHITECTURE_AND_PLAN.md`；无根 LICENSE，仅架构参考）

---

## 8. 未核实 / 待确认

- 各项目星标与最近提交为快照；竞品功能以 README/文档为准，未逐项实测。
- 小红书对第三方插件的具体条款未取得正文；封号个案不等于因果或发生率。
- 目标人群付费意愿、T+N 复盘需求强度未做访谈验证；本文排序为推断。
- MultiPost 商店版/闭源 Agent 模块、麦田发布助手 0.7.x 的具体行为不在公开源码内。
