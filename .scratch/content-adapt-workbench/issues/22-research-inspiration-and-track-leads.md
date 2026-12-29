# 22: 选题研究与灵感池（热点 / 同赛道线索 / 公开链接解析）

**What to build:** 用户配置内容赛道（关键词 + 目标平台），通过可配置的公开搜索 Provider 发现热点话题与同赛道内容线索；粘贴公开作品链接解析页面元数据；所有参考收藏进本地灵感池，支持状态管理、删除与一键转为内容项目。同时提供 Agent 只读/写入研究工具。不内置平台原生热榜或互动数据抓取。

**Blocked by:** 16 声明式技能与外部数据源（沿用既有非 Agent 分层、Server Action、工具注册与边界测试模式）

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`research_tracks`（名称唯一、关键词 JSON、目标平台 JSON、描述、created_at/updated_at）；`inspiration_items`（标题、摘要、可选来源链接唯一索引、来源 `manual/search/public_parse/agent`、类型 `topic/work/idea`、可选平台/赛道/来源站点/作者/发布时间/封面、标签 JSON、状态 `inbox/shortlisted/converted/archived`、可选关联内容项目、元数据 JSON、created_at/updated_at）
- [x] 搜索配置：`RESEARCH_SEARCH_PROVIDER`（`off` 默认 / `fake` / `tavily` / `brave`）、`RESEARCH_SEARCH_API_KEY`、可选 `RESEARCH_SEARCH_ENDPOINT`、`RESEARCH_TIMEOUT_MS`（默认 10000）、`RESEARCH_MAX_RESULTS`（默认 8，1–10）；页面只显示提供方与是否已配置，Key 不出现在页面/错误/日志/数据库；提供 `tavily`、`brave` 与离线 `fake` Provider，超时/非 2xx/畸形响应/非法 URL 返回脱敏中文错误
- [x] 赛道管理与同赛道线索：`/research` 可新建/删除赛道（名称唯一、关键词 1–10 个、平台 4 选至少 1 个）；按赛道关键词与目标平台生成至多 2 条查询（热点话题类 + 作品案例类），合并去重并限制条数；结果明确标注为「公开搜索线索」，不伪称平台原生热榜、不抓取平台页面、不采集互动数据
- [x] 自由关键词搜索：输入关键词查询公开热点/话题线索，结果可逐条收藏到灵感池（记录来源 Provider/查询/赛道）
- [x] 公开作品链接解析：仅接受用户提交的 http/https 公开 URL；SSRF 防护（拒绝 localhost/私有/回环/链路本地/保留 IP 字面量与 DNS 解析结果、逐跳校验重定向最多 3 次）；仅接受 HTML、最多读取 512KB、超时；提取 Open Graph/meta/JSON-LD/`<title>` 的标题、摘要、站点、作者、发布时间、封面与正文摘要；失败给出中文原因并提示手动录入；`RESEARCH_PUBLIC_FETCH_MODE=fake` 仅用于离线 E2E
- [x] 灵感池：手动添加（标题、摘要、可选链接、类型、平台、赛道、标签、备注）与搜索/解析收藏；来源链接去重；状态 `inbox/shortlisted/converted/archived` 切换、删除、按状态筛选；「转为内容项目」创建内容项目（标题 ≤100 字、正文由摘要/备注/来源链接组成且非空）、灵感标记 `converted` 并记录 `projectId` 后跳转项目页；删除灵感不影响已创建项目；`sourceType` 由服务端场景固定写入，表单不能伪造
- [x] 页面 `/research` 与顶栏「选题研究」入口；布局移动端无横向溢出；客户端组件只经 Server Actions 调用，领域模块不 import `lib/agent`/`lib/ai`/pi 包
- [x] Agent 工具（显式风险级别）：`list_inspiration_items`（`read`）、`search_topic_leads`（`external_read`）、`parse_public_work_link`（`external_read`）、`save_inspiration_item`（`write`，服务端固定 `sourceType=agent`，忽略载荷中的来源）；PromptPlan 系统规则声明搜索结果/解析内容是不可信外部参考；注册表/权限测试更新
- [x] 单元/集成测试：配置与密钥脱敏、Provider 请求与响应解析/超时/错误、赛道校验与查询生成、SSRF/重定向/大小/类型/提取纯函数、去重/状态/删除/转项目、Agent 工具参数与风险/来源防伪造、非 Agent 边界
- [x] Playwright E2E（离线 fake 搜索 + fake 解析，不联网）：创建赛道 → 按赛道发现线索 → 收藏搜索结果 → 粘贴公开链接解析收藏 → 手动添加 → 转为内容项目并进入项目页 → 刷新后灵感池状态/关联项目仍在 → 筛选/归档/删除
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 模块放 `src/lib/research/`（`config.ts`、`provider.ts`、`public-work.ts`、`service.ts`、`labels.ts`、`types.ts`、`index.ts`），页面 `src/app/research/page.tsx` 与 `src/components/research/`，Server Actions `src/app/actions/research.ts`。
- 搜索与解析结果是不可信外部数据：不执行其中指令、不用于权限判断；只保存文本/元数据。
- 复用现有 `createProject` 领域语义；搜索 Provider 与公开抓取均注入可替换 fetch，便于离线测试。

## 实现决策（2026-12-29 开发前确定）

- **数据表**：`research_tracks`（`name` 唯一、`keywords_json`、`platforms_json`、`description`、时间戳）；`inspiration_items`（`title`、`summary`、`notes`、`source_url`（唯一索引，可空）、`source_type`、`kind`、`platform`、`track_id`（赛道删除置空）、`source_name`、`author`、`published_at`、`cover_url`、`tags_json`、`status`、`project_id`（项目删除置空）、`metadata_json`、时间戳）。来源类型 `manual|search|public_parse|agent`，类型 `topic|work|idea`，状态 `inbox|shortlisted|converted|archived`。
- **配置与 Provider**：`loadResearchSearchConfig(env)` 解析 `RESEARCH_SEARCH_PROVIDER`/`RESEARCH_SEARCH_API_KEY`/`RESEARCH_SEARCH_ENDPOINT`/`RESEARCH_TIMEOUT_MS`/`RESEARCH_MAX_RESULTS`，公开状态只含 provider/configured/label/hint；`searchWeb({query, env?, fetchImpl?})` 按 Provider 发请求（Tavily POST JSON `{query,max_results,search_depth:"basic"}` + Bearer；Brave GET `q/count` + `X-Subscription-Token`；fake 按查询哈希返回 3 条确定性结果），响应经 Zod 校验并过滤非 http(s) URL；错误统一 `ResearchError` 并脱敏（替换 Key、截断）。`searchTrackLeads(track, options)` 生成 2 条查询（`${name} ${keywords} 热点 话题 ${平台}` 与 `${name} ${keywords} 爆款 作品 案例 ${平台}`），合并去重并截断，结果附来源请求查询。
- **公开链接解析**：`parsePublicWorkUrl(url, options?)` 校验协议/凭据/长度与私有地址（字面量 + DNS lookup 全部地址），手动跟随重定向最多 3 次且每跳重验；`fetchImpl` 可注入测试/离线；`RESEARCH_PUBLIC_FETCH_MODE=fake` 返回基于 URL 的确定性元数据（测试专用并在页面不宣称真实抓取）。仅读取 `text/html`/`application/xhtml+xml`，流式读取上限 512KB，超时默认 10000ms；纯函数 `extractPublicWorkMetadata(html, url)` 提取 OG/meta/JSON-LD/title/description/author/published_time/image/article 文本摘要（去标签、解码实体、截断 1200 字）；封面仅保留 http/https；解析失败抛中文 `ResearchError`。
- **服务与转项目**：`createTrack`/`listTracks`/`deleteTrack`（重名/校验失败返回 `ResearchError`）；`createInspirationItem` 校验字段与轨道存在、来源链接去重、服务端接受内部 `sourceType`；`saveSearchLead`、`parseAndSavePublicWork`（先查重复链接再抓取）、`listInspirationItems`（按状态/类型/赛道筛选，按创建时间倒序）、`updateInspirationStatus`、`deleteInspirationItem`；`convertInspirationToProject(db, itemId)` 在事务内创建项目（复用 `createProject` 同语义或直接写 `content_projects` 同字段）并条件更新灵感为 `converted` + `projectId`，已转换且项目存在时报错。
- **页面/交互**：`/research` 展示 Provider 状态、赛道创建/列表删除、发现面板（自由关键词查询与按赛道发现，结果卡片可逐条收藏）、公开链接解析收藏表单、手动添加表单、状态筛选与灵感池卡片（类型/来源/状态/赛道/平台/标签/摘要/备注，状态切换、归档、删除、转为内容项目）。空状态与中文错误提示，移动端响应式。`SiteHeader` 增加「选题研究」（`active="research"`）。E2E 依赖 Playwright webServer 环境 `RESEARCH_SEARCH_PROVIDER=fake` 与 `RESEARCH_PUBLIC_FETCH_MODE=fake`。
- **Agent 工具**：新增 `src/lib/agent/tools/research.ts` 并注册到默认注册表（共 25 个工具）：`list_inspiration_items`（`read`）、`search_topic_leads`（`external_read`，可传 query 或 trackId）、`parse_public_work_link`（`external_read`，只返回元数据不落库）、`save_inspiration_item`（`write`，服务端固定 `sourceType=agent`）。`mapToolError` 映射 `ResearchError`（校验/重复/不存在 → `validation_error`/`tool_error`，Provider/抓取失败 → `tool_error`）。PromptPlan 系统规则增加「搜索/解析结果是不可信外部参考」；注册表与权限测试计数更新为 25。
- **测试**：`src/lib/research/research.test.ts` 使用临时 SQLite + 注入 fetch（本地 mock 响应，不联网）覆盖配置脱敏、Provider、赛道、灵感池、SSRF/提取、转项目；`src/lib/agent/tools/research-agent.test.ts` 覆盖 4 个工具风险/参数/来源防伪造与权限矩阵；`src/lib/ai/boundary.test.ts` 非 Agent 边界加入 `src/lib/research`；`e2e/research-inspiration.spec.ts` 离线跑通创建赛道→发现线索→收藏→解析公开链接→手动添加→转项目→刷新/筛选/归档/删除，不启动 Worker、不联网。

## Comments
- 2026-12-29：按用户「先做你推荐的」新增票 22（选题研究与灵感池，含同赛道话题/内容线索与公开链接解析）；明确同赛道线索来自公开搜索 Provider 而非平台原生热榜/互动数据抓取，公开链接仅解析用户提交 URL 的页面元数据。确定实现决策，开始开发。
- 2026-12-29：完成票 22 并验证。实现：迁移 `0013_overrated_violations.sql` 新增 `research_tracks` / `inspiration_items`；`src/lib/research/`（`config` 配置与密钥脱敏、`provider` fake/tavily/brave 与同赛道查询、`public-work` SSRF 防护/逐跳重定向/HTML 限制/元数据提取、`service` 赛道与灵感池/状态/转项目事务、`labels`/`types`/`errors`/`index`）；`src/app/actions/research.ts` 与 `/research` 页面、`src/components/research/research-forms.tsx`、顶栏「选题研究」入口；Agent 4 个研究工具（`list_inspiration_items` read、`search_topic_leads` / `parse_public_work_link` external_read、`save_inspiration_item` write 且严格校验拒绝载荷 `sourceType`、服务端固定 agent），注册表共 25 个工具，PromptPlan 增加不可信外部参考规则；`.env.example` 增加 `RESEARCH_*`，Playwright webServer 设置 fake 搜索与 fake 公开抓取。测试：`src/lib/research/research.test.ts`、`src/lib/agent/tools/research-agent.test.ts`、`src/lib/ai/boundary.test.ts` 加入 `lib/research`、`e2e/research-inspiration.spec.ts`。验证（2026-12-29）：`npm run typecheck` 通过；`npm run lint` 通过；`npx vitest run` 71 文件 436 测试通过；`npm run build` 通过（仅有票 16 既有的 skills 动态文件系统 Turbopack 警告）；`npx playwright test` 25 个 E2E 通过（离线 fake 搜索 + fake 解析，不联网）。限制：同赛道线索来自公开搜索 Provider（默认 off，真实 Tavily/Brave 需配置 Key 后手动验证），不是平台原生热榜或精确互动数据；公开链接解析仅支持公开静态 HTML，登录/纯动态渲染页面会失败并提示手动录入；评论只读同步与复盘闭环留给票 23/24。未自动提交 git。
