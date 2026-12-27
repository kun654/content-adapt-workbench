# 架构与目录分层

本文约定仓库的模块分层、目录归属与依赖方向。新代码按此落位；尚未实现的目录在对应票据中创建，不提前建空目录。

本项目是**单用户、免登录的本地部署**（ADR 0003）：没有账号/会话/多用户隔离，所有数据属于本机唯一使用者；业务表不带 `user_id`。
路线采用**非 Agent 功能优先、Agent 可插拔**（ADR 0004）：平台版本编辑、规则检查、发布日历/回执、连接器只读同步、流量仪表盘、发布辅助等先在无模型 Key、无 Worker 的情况下独立可用；Agent 运行时与 AI 能力后续接入，复用同一套领域服务。

## 1. 进程形态

```
浏览器（用户本机）
  │
  ├─ 非 Agent 功能（票 04–09，不需要模型 Key / Worker）
  │      │
  │      ▼
  │  Next.js Web/BFF（页面、Server Actions、Route Handlers）
  │      │  参数收集、调用应用服务、渲染
  │      ▼
  │  应用服务层（lib/<领域>/service.ts）→ 领域纯函数 → SQLite
  │
  ├─ 本地创作浏览器连接器（票 07/09，可选、独立本地进程、非 Agent）
  │      │  仅监听 127.0.0.1；配对令牌 + 本机 API / ingest
  │      ▼
  │  connector/（npm run connector）→ Playwright → 系统 Edge/Chrome 持久 profile（可见窗口、非 headless）
  │      └→ 只读同步自己 4 平台创作后台数据；官方发布页预填（绝不提交）
  │
  └─ Agent 功能（票 10 起，可选）
         │
         ▼
     Next.js Web/BFF（创建运行、审批、SSE 事件）
         │  只通过 SQLite 账本/任务/事件表协作，不 HTTP 互调
         ▼
     Agent Worker（src/worker.ts）
         └─ lib/agent runtime → pi-agent-core 循环 → 工具注册表 → 同一套应用服务
                                                      └→ 模型经 lib/ai（pi-ai）
```

- **非 Agent 路径是主路径**：页面与 Server Action 直接调用 `lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector` 等领域服务；不 import `lib/agent`/`lib/ai`，不依赖模型环境变量或 Worker 进程。
- **本地连接器是可选的体验主入口**：连接器同步为主数据源，未启动/未登录时流量回退 CSV/演示数据、发布回退复制引导；连接器只读同步与预填，不自动提交，登录态仅在浏览器 profile，不写入工作台数据库。连接器只监听 `127.0.0.1`，使用连接器时 Web 必须与连接器同机回环运行（本机 Node 运行 Web，或 Linux 宿主 Compose 使用 host 网络）；默认 bridge 网络的 Docker Compose 不支持连接器。
- **Agent 路径可选**：Web 与 Worker 是两个入口、一套 lib；Worker 未启动或模型未配置时，非 Agent 页面和 E2E 照常可用；Agent 入口显示明确降级/错误状态。
- 依赖方向单向：`app/components → lib 应用服务 → lib 领域 → lib 基础设施`；`lib/agent` 只能作为入口侧的外层，调用领域服务，不能被领域服务反向依赖。基础设施不认识页面/React；领域不认识 Drizzle 之外的 Agent 类型；`connector/` 是独立进程边界，不进入 Next 构建。

## 2. 目录结构

```
src/
├── app/                       # 接入层：路由、页面、Server Actions、API
│   ├── actions/               #   表单/操作入口（projects.ts…）
│   ├── api/                   #   SSE 事件、health、连接器配对/ingest 等 Route Handlers
│   ├── projects/[id]/         #   项目页（主内容 + Agent 侧边栏）
│   ├── calendar/  reports/    #   日历、周报等非 Agent 页面
│   └── xray/                  #   运行可观测页
├── components/                # 表现层：只接收 props、不直接查库
│   ├── ui/                    #   shadcn 基础组件
│   └── projects/  content/  dashboard/  publish/  agent/  settings/
├── worker.ts                  # Worker 进程入口（npm run worker，可选）
└── lib/                       # 核心代码，按领域纵向切分
    ├── db/                    # 基础设施：schema、连接、迁移、备份
    ├── shared/                # 跨领域无依赖工具（format、forms）
    ├── projects/              # 领域：内容项目基础 CRUD
    ├── content/               # 领域：平台版本、规则检查、发布包（无 Agent）
    ├── assets/                # 基础设施：素材存储接口 + 本地实现
    ├── publish/               # 领域：日历/回执/库存/发布辅助/回执匹配（无 Agent）
    ├── traffic/               # 领域：连接器/CSV 导入、流量汇总
    ├── report/                # 领域：确定性周报构建与导出
    ├── connector/             # 领域：连接器 HTTP client、配对/同步状态与共享类型（无 Playwright）
    ├── data/                  # 领域：本地数据导出与清空
    ├── ai/                    # 基础设施：pi-ai 薄封装（配置、错误脱敏、结构化输出）
    ├── agent/                 # Agent 核心：runtime、worker loop、tools、permissions、prompt-plan、events
    ├── memory/                # 领域：偏好、记忆条目/版本、FTS5 检索、注入、run 后自动抽取
    ├── skills/                # 领域：技能解析、匹配、注入
    ├── mcp/                   # 基础设施：MCP 客户端与只读工具注册
    ├── observability/         # 基础设施：JSON 日志、成本计算、trace 导出器
    └── eval/                  # 工程质量：评测运行器、断言、报告
```

其他目录：

- `scripts/db/`：数据库脚本（`migrate.mjs`、`backup.mjs`）；后续 `scripts/eval.ts` 等放 `scripts/`。
- `evals/cases/`：Golden Cases（票 18）。
- `connector/`：本地创作浏览器连接器（票 07/09）：`npm run connector` 入口、Playwright launcher、4 平台固定适配器、本机 API/ingest；不进入 Next 构建，不放进 Docker 容器。
- `connector/` 的浏览器 profile（如 `data/connector-profile/`）只留在本机，不进入数据库导出、备份与清空。
- `docs/adr/`、`docs/research/`、`docs/career/`、`docs/architecture.md`、`docs/design-system.md`（界面设计规范与动效 token）、`docs/rules.md`（规格/合规规则种子与维护说明）。
- `drizzle/`：Drizzle 生成的 SQLite 迁移，只由 `npm run db:generate` 修改。
- `.scratch/`：spec 与票据（本地 Markdown issue tracker）。

## 3. 每个领域的文件形态

以 `lib/content/` 为例：

| 文件类型 | 职责 | 例子 |
|---|---|---|
| `validation.ts` | 输入 schema（Zod） | 平台、字段长度、标题候选 |
| 领域纯函数 | 无 I/O 的规则 | `spec-check.ts`、`compliance-check.ts`、`publish-pack.ts` |
| `service.ts` | 用例编排 + 资源校验 + 调 db/工具 | 版本编辑、发布包构建 |
| `*.test.ts` | 测试纯函数与用例 | 长度边界、词表命中、不存在 id 拒绝 |

## 4. 边界规则

1. **非 Agent 优先与解耦**
   - `lib/content`、`lib/assets`、`lib/publish`、`lib/traffic`、`lib/report`、`lib/connector` 不 import `lib/agent`、`lib/ai`、`pi-ai`、`pi-agent-core`；`connector/` 同样不 import 这些模块；
   - Playwright 依赖只留在 `connector/`，不进入 Next 构建；Web 侧只经 `lib/connector` HTTP client 访问连接器，连接器回写只经带令牌的本机 API/ingest；
   - 页面与 Server Action 直接调用这些领域服务，不经过 Agent 运行时；无模型环境变量、无 Worker 时功能完整可用（票 04–09）；
   - Agent 工具（票 15）只是薄适配层：校验参数、接入运行上下文/审批、调用已有服务；业务规则不写两份。
2. **接入层（app / components）**
   - 只调用 `lib/*/service`、`validation` 与基础设施只读查询；
   - 不直接写 SQL、不直接调用模型、不 import pi-agent-core；
   - 不实现登录/会话；项目 id 等资源参数由服务端校验存在性与格式；
   - Agent 入口在模型未配置或 Worker 不可用时显示明确中文状态，不影响同页非 Agent 功能区。
3. **应用服务层（`lib/*/service.ts`）**
   - 显式接收 `projectId` 等业务参数并校验资源存在；
   - 负责事务与编排；不依赖 Next.js 运行时 API，便于 Worker 与测试直接调用。
4. **领域层（纯函数）**
   - 规格检查、合规匹配、发布包构建、周报汇总、状态流转都是纯函数或可注入依赖；
   - 规则、技能、平台配置数据驱动，不写死在组件里。
5. **基础设施层**
   - `db`：只被 service 与 agent runtime 使用；单用户，业务表不带 `user_id`；
   - `ai`：复用 pi-ai，不重复造 provider 接口；只放配置、错误分类/脱敏、结构化输出与连接测试；pi-ai 类型限制在 `lib/ai` 内；
   - `assets` / `observability` / `mcp`：先定义接口，本地实现/假实现可替换。
6. **Agent 核心（`lib/agent/`）**
   - `runtime`：run/job 状态机、认领、租约、检查点、事件、预算；
   - `tools/`：工具注册表（名称、schema、风险级别、handler）；handler 调业务服务，不自己写 SQL；
   - `permissions`：Explore/Ask/Auto × 风险级别矩阵，`beforeToolCall` 拦截审批；
   - `prompt-plan`：系统规则 + 技能 + 偏好 + 检索记忆 + 项目摘要 + 工具清单；
   - 业务代码不反向依赖 Agent 核心；只有入口（Server Action / Worker）调用 runtime。

## 5. 模块与票据对应

| 模块 | 票据 |
|---|---|
| `lib/db` | 03 SQLite 切换 |
| `lib/content` + `lib/assets` | 04 版本/素材/发布包、05 检查、15 AI 适配 |
| `lib/publish`（日历/回执/库存/发布辅助） | 06 日历回执、09 发布辅助/回执识别、15 工具 |
| `lib/traffic` + `lib/report` + `components/dashboard` | 08 仪表盘/周报、15 AI 周报 |
| `connector/` + `lib/connector` + 连接器 API/设置页 | 07 本地创作浏览器连接器、09 发布预填 |
| `lib/ai` | 10 模型提供方与设置 |
| `lib/agent`（runtime、worker、tools） | 11 Runtime、12 审批、15 业务工具 |
| `app/projects/[id]` + `components/agent` | 13 侧边栏与对话 |
| `lib/memory` | 14 长期记忆与偏好 |
| `lib/skills` + `lib/mcp` | 16 技能与 MCP |
| `lib/observability` + `app/xray` | 17 可观测与成本 |
| `lib/eval` + `evals/` | 18 评测 |
| `lib/data` | 19 本地数据导出与清空 |
| `Dockerfile`、`compose.yaml`、CI | 20 开源部署 |
| `docs/career/` | 21 求职材料 |

## 6. 当前已落地（票 01–09）

- `src/app`（首页仪表盘 `/`、projects、workspace、calendar、reports、settings/connections、settings/data、单用户免登录）、`src/components`（projects、content、publish、connector、dashboard、data、reports、ui）。
- `src/lib/db`（SQLite + Drizzle + 迁移 + 备份脚本）、`src/lib/projects`、`src/lib/shared`（含 `time.ts` 本地时区解析/UTC 转换）。
- `src/lib/content`（平台版本、素材/发布包、规则规格与合规检查）、`src/lib/assets`、`src/lib/publish`（排期/日历边界、回执、库存状态、站内提醒、发布辅助 A 视图与核对清单 `assist.ts`、平台发布入口配置 `platform-config.ts`、预填编排/回执匹配窗口 `prefill.ts`；数据不依赖 Agent）。
- `src/lib/connector`（共享类型、配对/令牌、ingest 校验与幂等落库、连接器 HTTP client（含预填/回执检测）、回执回写服务 `receipt.ts`、回环校验）与 `/api/connector/pair`、`/api/connector/ingest`、`/api/connector/receipt`、`/settings/connections`、`src/app/actions/connector.ts`、`src/components/connector`。
- `connector/`：独立进程入口 `connector/index.ts`、CLI/风险确认、连接器本地状态文件与单实例锁、`browser.ts`（系统 Edge/Chrome 可见窗口持久 profile + 文档导航白名单）、`adapters/common/`（配置 schema、公共流程、归一化、错误分类、预填 `prefill.ts`、回执匹配 `receipt-match.ts`、夹具测试）、`adapters/<platform>/adapter.config.json` + 保存的 HTML 夹具（同步页与发布页）、调度器与同步编排；`connector_sync_batches` 与 `traffic_records` 迁移 `drizzle/0004_known_absorbing_man.sql`。说明见 `docs/connector.md`。
- `src/lib/traffic`（统一去重键 `keys.ts`、截点汇总 `summary.ts`、CSV 解析/列映射 `csv.ts`、CSV 批次与演示数据 `service.ts`；CSV 批次复用 `connector_sync_batches` 并标记 `adapter_version=csv-import`）与 `src/lib/report`（`weekly-report.ts` 确定性周报纯函数、`service.ts` 落库与查询）；`weekly_reports` 迁移 `drizzle/0005_nice_alex_wilder.sql`。
- 首页仪表盘 `/`：流量汇总卡片（总计与 4 平台，标注来源/数据时间，7/30 天趋势与空状态）、按平台内容/排期、近 7/30 天发布队列与即将到期提醒、最近内容；数据源状态与「高级 / 兜底导入」在 `/settings/data`（连接器立即同步、失败保留旧数据提示、CSV 导入预览/错误行/批次清除、演示数据）；`/reports` 生成/复制/导出 Markdown 周报（`/api/reports/[reportId]/markdown`）与历史列表。
- 发布能力：`/calendar` 月/周视图与新建/改期/删除排期，项目页按平台加入日历并维护回执，`/workspace` 展示逾期/24 小时内提醒与「标记已发布」快捷入口；项目状态独立于平台回执。
- 发布辅助（票 09）：项目详情页「发布辅助」卡片按已初始化平台版本展示。**辅助 A**：配置化「去发布」入口（缺失/非法回退平台主页）、按字段顺序的复制引导与「已复制」勾选、发布前核对清单（按 `publish_checklists` 表持久化，迁移 `drizzle/0007_volatile_purple_man.sql`，可重置）。**辅助 B**：点击「打开发布页并预填」经 `src/lib/publish/prefill.ts` 复用票 05 规则阻断硬错误并检查连接器风险确认/配对/令牌，调用连接器 `POST /prefill`（只 `fill`/`setInputFiles`，绝不点击/提交）；逐字段结果、需手动项、适配器版本与 `verifiedAt` 展示，失败回退辅助 A；「检测发布结果」调用连接器 `POST /detect-receipt`，唯一命中时连接器带令牌调用工作台 `POST /api/connector/receipt` 写入 `publish_receipts`（来源 `connector`，幂等，可手动改回 `manual`），未命中/歧义不写。
- `scripts/db/`、`e2e/`（启动前 `reset-db.mjs` 清空 E2E 库，`fake-connector.mjs` 假连接器驱动连接器与发布辅助 E2E）、`drizzle/`、`docs/adr/0002-sqlite-and-durable-agent-runtime.md`、`docs/adr/0003-single-user-local-no-auth.md`、`docs/adr/0004-non-agent-first-and-agent-decoupling.md`、`docs/connector.md`、`docs/rules.md`、`docs/design-system.md`、`docs/status.md`（功能状态清单）、`docs/development-workflow.md`（开发/交接流程）、`README.md`。
- 下一步：票 10（模型提供方与设置，M1 起点）；票 07/09 真实平台页面核对仍保持暂停，四平台 `verifiedAt` 为 `null`（`adapterVersion` 1.1.0）。
