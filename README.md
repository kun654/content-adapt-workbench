# 自媒体内容运营 Agent 工作台

开源（MIT）、完全免费、单用户本地部署（免登录/注册/会话）的自媒体内容运营工作台：把「写作 → 多平台适配 → 发布前检查 → 排期与发布辅助 → 回执与库存 → 流量数据与周报」串成一条本地工作流；同时作为后端 / Agent 应用开发岗位的开源作品集，按 **非 Agent 功能优先、Agent 可插拔** 的路线迭代。

- 四个平台：小红书、公众号、抖音、视频号。
- 当前已完成 **M0 非 Agent 独立可用（票 01–09）**：不需要模型 Key、不需要 Worker，Web 端即可完整使用；Agent 能力（票 10–21）尚未开始。
- 详细功能状态见 [`docs/status.md`](docs/status.md)，架构见 [`docs/architecture.md`](docs/architecture.md)，连接器说明见 [`docs/connector.md`](docs/connector.md)。

## 当前已可用的功能（票 01–09）

- **内容项目**：新建/查看/删除内容项目（母稿标题 + 正文/口播稿）、项目状态（草稿/待发布/已发布）。
- **平台版本与素材**：4 平台手动初始化/编辑（标题候选 ×3 与选定标题、正文/口播稿、标签、简介、封面文案）、图片素材上传/排序/删除；按平台汇总发布包，单字段/整版本复制，Markdown/JSON 导出与素材清单。
- **规格检查与合规预检**：平台规格硬上限拦截与软建议、合规规则命中（违禁词、广告法极限词、站外联系方式等），规则数据驱动（`docs/rules.md`）。
- **发布日历与回执**：按平台加入日历、月/周视图、站内提醒与逾期提示；手动维护待发布/已发布/部分发布回执（时间、链接、来源 manual/connector），可回退修改。
- **本地创作浏览器连接器（只读同步）**：独立本机进程 `npm run connector`，用系统 Edge/Chrome 可见窗口持久 profile 登录 4 平台创作后台，只读同步自己账号的作品与流量数据；一次性配对码换令牌、仅监听 `127.0.0.1`、风险告知确认、保守失败（不写空数据/不覆盖旧数据）、定时/手动同步；登录态只留在本机浏览器 profile，不进入工作台数据库。
- **首页仪表盘与周报**：流量汇总卡片（来源/数据时间/7 天与 30 天趋势）、内容与排期概览、发布队列提醒；`/reports` 生成确定性基础周报并导出 Markdown；连接器不可用时可用 CSV 导入或演示数据兜底（`/settings/data`）。
- **发布辅助（票 09）**：
  - **A（兜底，不依赖连接器）**：4 平台配置化「去发布」入口（失效回退平台主页）、按字段顺序复制引导与已复制勾选、发布前核对清单（按项目持久化、可重置）。
  - **B（连接器）**：复用票 05 规则做预填前置校验，通过本机连接器在官方发布页预填标题/正文/标签/简介/封面文案并上传素材；**绝不点击发布/提交/回车**，由用户检查后亲手发布；失败给出中文原因并回退 A；发布后可点「检测发布结果」，连接器按链接或「标题 + 时间窗口」唯一匹配后回写回执与链接（歧义/未命中不写，可手动修正）。

## 技术栈

- Next.js 16.5.3（App Router、Server Actions、Route Handlers）+ React 19.3.1 + TypeScript 5
- Tailwind CSS 4.3.3 + shadcn/ui（base-nova）+ lucide-react，设计中立玻璃风格见 `docs/design-system.md`
- Zod 4.6.7；Drizzle ORM 0.45.4 + drizzle-kit 0.31.11；SQLite（better-sqlite3 13.2.0，WAL）
- Playwright 1.66.1（连接器可见窗口系统浏览器；E2E 使用系统 Edge + 本机假连接器）
- Vitest 5.1.2
- 规划中的 Agent 栈（票 10 起）：pi-ai / pi-agent-core、独立 Worker 进程

## 快速开始

环境要求：Node.js 24（含原生 TypeScript 执行，供 `npm run connector` 使用）；本机安装 Microsoft Edge 或 Google Chrome（仅连接器需要图形界面浏览器）。

```bash
npm install
cp .env.example .env      # 可选：按需修改 DATABASE_PATH / UPLOAD_DIR
npm run db:migrate        # 应用 Drizzle 迁移（默认 data/workbench.db）
npm run dev               # 启动工作台 http://127.0.0.1:3000 （仅监听 127.0.0.1，免登录）
```

可选启动本地连接器（另开一个终端，需图形界面）：

```bash
npm run connector         # 首次需阅读风险告知并输入「确认」；随后在 /settings/connections 配对
```

连接器的配对、登录、同步、发布预填、回执检测、平台字段与安全边界详见 [`docs/connector.md`](docs/connector.md)。

### 环境变量

参考 `.env.example`：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATABASE_PATH` | `./data/workbench.db` | SQLite 数据文件路径 |
| `UPLOAD_DIR` | `./data/uploads` | 素材上传目录（工作台） |
| `CONNECTOR_URL` | `http://127.0.0.1:17890` | 工作台访问连接器本地 API 的地址 |
| `WORKBENCH_URL` | `http://127.0.0.1:3000` | 连接器访问工作台的地址 |
| `CONNECTOR_PORT` | `17890` | 连接器本地 API 端口（只监听 `127.0.0.1`） |
| `CONNECTOR_UPLOAD_DIR` | `./data/uploads` | 连接器校验预填素材路径的上传根目录，需与 `UPLOAD_DIR` 一致 |
| `CONNECTOR_BROWSER_CHANNEL` | `msedge` | 系统浏览器通道：`msedge` 或 `chrome` |
| `CONNECTOR_SCHEDULED_SYNC` | 开启 | 设为 `off` 关闭每日定时同步 |
| `CONNECTOR_STATE_PATH` / `CONNECTOR_PROFILE_DIR` / `CONNECTOR_LOCK_PATH` | `data/` 下 | 连接器本地状态、浏览器 profile 与锁文件；不进 Git/备份/导出 |

`data/`、`.env`、测试临时目录已在 `.gitignore` 中忽略。连接器浏览器 profile 只留在本机，不进入数据库备份或数据导出。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` / `npm run start` | 开发 / 生产启动 Next 工作台（监听 `127.0.0.1`） |
| `npm run connector` | 启动本地创作浏览器连接器（可选） |
| `npm run db:generate` | 修改 `src/lib/db/schema.ts` 后生成 Drizzle 迁移 |
| `npm run db:migrate` | 应用 SQLite 迁移 |
| `npm run db:backup` | 使用 `VACUUM INTO` 备份数据库 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` / `npx vitest run` | Vitest 单元/集成测试（不联网、不访问真实平台） |
| `npm run build` | Next 生产构建 |
| `npm run test:e2e` / `npx playwright test` | Playwright E2E（系统 Edge + 假连接器，不联网） |

### 验证门禁

每次开发完成后运行并通过：

```bash
npm run typecheck
npm run lint
npx vitest run
npm run build
npx playwright test
```

## 架构与目录概览

- `src/app`：页面、Server Actions、Route Handlers（`/`、`/workspace`、`/projects/*`、`/calendar`、`/reports`、`/settings/connections`、`/settings/data`、`/api/connector/*` 等）。
- `src/components`：表现层组件（ui、projects、content、publish、connector、dashboard、data、reports）。
- `src/lib`：按领域纵向切分（`db`、`shared`、`projects`、`content`、`assets`、`publish`、`traffic`、`report`、`connector`；规划中 `ai`、`agent`、`memory`、`skills`、`mcp`、`observability`、`eval`、`data`）。
- `connector/`：独立本机连接器进程（入口、浏览器启动、适配器公共层、4 平台配置与夹具、本地 API、同步/预填/回执匹配），不进入 Next 构建。
- `drizzle/`：迁移 SQL 与元数据；`scripts/db/`：迁移/备份脚本。
- `e2e/`：Playwright E2E、`fake-connector.mjs` 假连接器、`reset-db.mjs` E2E 数据库重置。
- `.scratch/content-adapt-workbench/`：spec 与 01–21 票据（本地 Markdown issue tracker）。
- `docs/`：架构、连接器、功能状态、设计系统、规则、开发流程与交接提示词、ADR、调研。

分层与依赖方向见 [`docs/architecture.md`](docs/architecture.md)：`app/components → lib 应用服务 → lib 领域 → 基础设施`；非 Agent 领域模块（`lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector`）与 `connector/` 不依赖 `lib/agent`、`lib/ai`、pi 包；Playwright 只留在 `connector/`。

## 安全与约束

- **不自动发布/提交**：连接器只读同步与发布页预填；预填只做 `fill` 与文件输入，不点击发布/提交/确认、不触发回车、不调用平台发布接口；用户检查后亲手发布。
- **不做高风险自动化**：不绕过验证码/风控，不自动保活登录态，不使用代理/指纹伪装，不做无头/云端浏览器，不做批量点赞/评论/关注/私信。
- **本机回环**：连接器本地 API 只监听 `127.0.0.1` 并校验 Host/Origin；工作台连接器接口校验回环 Host 与 Bearer 令牌。使用连接器时 Web 必须与连接器同机回环运行（或 Linux 宿主 Compose `network_mode: host`）。
- **凭证与隐私**：平台登录态只在连接器本地浏览器 profile；工作台不保存 Cookie/密码；风险确认与访问令牌只在连接器本地状态文件；工作台只存令牌哈希。
- **保守失败**：未登录/验证码/页面改版/选择器缺失/上传超时/页面已有陌生内容时停止并提示，不写空数据、不覆盖旧数据、不猜测字段位置、不自动重试。
- **素材路径**：预填只接受上传根目录内的相对路径与受控 MIME，拒绝穿越/绝对路径/符号链接/缺失文件；不把大文件读入 JS 内存。
- **回执唯一命中才写**：链接或「标题 + 时间窗口」唯一匹配才写回；歧义/未命中不写，交用户手动确认；可手动改回 `manual`。
- **真实页面核对**：平台页面可能改版；`verifiedAt` 只在真实页面核对通过后手工更新，自动化测试只使用本地夹具/假连接器，不访问真实平台。

## 已知限制

- **票 07/09 真实平台页面核对保持暂停**：4 平台 `adapterVersion` 为 `1.1.0`，`verifiedAt` 为 `null`（界面显示「未实测核对」）。发布页 URL、选择器与发布配置为待核对初始配置；使用前请按 `docs/connector.md` 维护流程在本机真实页面冒烟并手工更新。`data/connector-profile/` 保留但未登录、未采集数据。
- **Agent 功能尚未开始**：票 10–21（模型提供方、Durable Runtime/Worker、审批、侧边栏对话、长期记忆、业务工具、技能/MCP、xray/成本、评测、数据导出、Docker/CI、求职材料）尚未实现；当前无模型 Key/Worker 需求。
- **未提供 Docker Compose 一键部署**：计划在票 20 完成；当前使用本机 Node 运行。
- **E2E 不验证真实平台/真实浏览器连接器**：E2E 仅用系统 Edge 驱动工作台与 `e2e/fake-connector.mjs` 假连接器；连接器适配器用保存 HTML 夹具做单元测试。

## 开发流程与交接

每次开发**先改文档，再改代码**（详见 [`CLAUDE.md`](CLAUDE.md) 与 [`docs/development-workflow.md`](docs/development-workflow.md)）：

1. 阅读 `.scratch/content-adapt-workbench/spec.md`、对应票据、`docs/architecture.md` 与相关 ADR/说明。
2. 动手前把范围、实现决策、边界/安全约束、验收与测试计划更新到 spec（如涉及全局）与票据（实现决策/进度），并在票据 `## Comments` 追加带日期说明。
3. 实现代码与测试。
4. 完成后更新 `docs/architecture.md`、`docs/status.md`、`README.md`、`docs/connector.md` 等说明，勾选验收项、追加完成评论并按 `docs/agents/triage-labels.md` 将票据 `Status:` 更新为已完成（仅验证通过后）。
5. 跑完整验证门禁；不要自动 commit，不要自动开始下一张票。

- 票据清单与状态：[`docs/status.md`](docs/status.md)
- Markdown issue tracker 约定：[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)、状态标签：[`docs/agents/triage-labels.md`](docs/agents/triage-labels.md)
- 新窗口快速上手提示词：[`docs/handoff-prompt.md`](docs/handoff-prompt.md)

## 许可证

[MIT](LICENSE)
