# 架构与目录分层

本文约定仓库的模块分层、目录归属与依赖方向。新代码按此落位；尚未实现的目录在对应票据中创建，不提前建空目录。

## 1. 进程形态

```
浏览器
  │
  ▼
Next.js Web/BFF（页面、Server Actions、Route Handlers、SSE）
  │  鉴权取 userId、参数收集、调用应用服务、渲染
  ▼
应用服务层（lib/<领域>/service.ts）
  │  用例编排、事务、归属校验、调用领域函数与基础设施
  ▼
领域层（规则检查、发布包构建、记忆打分、状态机、周报汇总）
  │  纯函数/纯数据转换，无数据库无网络，Vitest 直接测
  ▼
基础设施层（db、ai provider、文件存储、日志/导出、MCP、扩展配对）
  ▲
  │  共用同一套 lib 服务，不重复实现业务
Agent Worker（src/worker.ts）
  └─ 轮询 SQLite 的 agent_jobs → agent runtime → 工具注册表 → 调用应用服务
```

- Web 与 Worker 是**两个入口、一套 lib**；二者只通过 SQLite 的账本/任务/事件表协作，不通过 HTTP 互调。
- 依赖方向单向：`app/components → lib 应用服务 → lib 领域 → lib 基础设施`。基础设施不认识页面/React；领域不认识 Drizzle。

## 2. 目录结构

```
src/
├── app/                       # 接入层：路由、页面、Server Actions、API
│   ├── actions/               #   表单/操作入口（auth.ts、projects.ts…）
│   ├── api/                   #   SSE 事件、health、扩展取数等 Route Handlers
│   ├── (auth)/                #   登录/注册
│   ├── projects/[id]/         #   项目页（主内容 + Agent 侧边栏）
│   └── xray/                  #   运行可观测页
├── components/                # 表现层：只接收 props、不直接查库
│   ├── ui/                    #   shadcn 基础组件
│   └── projects/  dashboard/  agent/  publish/  settings/
├── worker.ts                  # Worker 进程入口（npm run worker）
└── lib/                       # 核心代码，按领域纵向切分
    ├── db/                    # 基础设施：schema、连接、迁移、备份
    ├── shared/                # 跨领域无依赖工具（format、forms）
    ├── auth/                  # 领域：注册登录、会话、密码、限流、校验
    ├── projects/              # 领域：内容项目基础 CRUD
    ├── ai/                    # 基础设施：ModelProvider 接口 + pi-ai 适配 + fake
    ├── agent/                 # Agent 核心：runtime、worker loop、tools、permissions、prompt-plan、events
    ├── memory/                # 领域：偏好、记忆条目/版本、FTS5 检索、注入
    ├── skills/                # 领域：技能解析、匹配、注入
    ├── mcp/                   # 基础设施：MCP 客户端与只读工具注册
    ├── content/               # 领域：平台版本、规则、规格/合规检查、发布包
    ├── assets/                # 基础设施：素材存储接口 + 本地实现
    ├── publish/               # 领域：发布辅助、日历、回执、库存、扩展配对
    ├── traffic/               # 领域：CSV 导入、流量汇总
    ├── report/                # 领域：周报生成与导出
    ├── observability/         # 基础设施：JSON 日志、成本计算、trace 导出器
    ├── eval/                  # 工程质量：评测运行器、断言、报告
    └── account/               # 领域：数据导出、账号/项目清理
```

其他目录：

- `scripts/db/`：数据库脚本（`migrate.mjs`、`backup.mjs`）；后续 `scripts/eval.ts` 等放 `scripts/`。
- `evals/cases/`：Golden Cases（票 15）。
- `extension/`：Chrome/Edge MV3 扩展源码（票 16），不进入 Next 构建。
- `docs/adr/`、`docs/research/`、`docs/career/`、`docs/architecture.md`。
- `drizzle/`：Drizzle 生成的 SQLite 迁移，只由 `npm run db:generate` 修改。
- `.scratch/`：spec 与票据（本地 Markdown issue tracker）。

## 3. 每个领域的文件形态

以 `lib/content/` 为例：

| 文件类型 | 职责 | 例子 |
|---|---|---|
| `validation.ts` | 输入 schema（Zod） | 平台、字段长度、标题候选 |
| 领域纯函数 | 无 I/O 的规则 | `spec-check.ts`、`compliance-check.ts`、`publish-pack.ts` |
| `service.ts` | 用例编排 + 归属校验 + 调 db/工具 | 生成版本、编辑字段、建发布包 |
| `*.test.ts` | 测试纯函数与用例 | 长度边界、词表命中、跨用户拒绝 |

## 4. 边界规则

1. **接入层（app / components）**
   - 只调用 `lib/*/service`、`validation` 与基础设施只读查询；
   - 不直接写 SQL、不直接调用模型、不 import pi-agent-core；
   - 从 session 取 `userId` 后传给服务；组件不接收可伪造的 `userId` 参数。
   - `lib/auth/session.ts` 是 Next 适配器（cookies/redirect），只允许 app 引用；Worker 只能用 `lib/auth/service.ts`。
2. **应用服务层（`lib/*/service.ts`）**
   - 显式携带 `userId`，所有查询带归属条件；
   - 负责事务与编排；不依赖 Next.js 运行时 API，便于 Worker 与测试直接调用。
3. **领域层（纯函数）**
   - 规格检查、合规匹配、发布包构建、记忆打分/排序、状态流转、周报汇总都是纯函数或可注入依赖；
   - 规则、技能、平台配置数据驱动，不写死在组件里。
4. **基础设施层**
   - `db`：只被 service 与 agent runtime 使用；所有业务表按 `user_id` 归属；
   - `ai`：业务只依赖内部 `ModelProvider` 接口，pi-ai 是适配器，测试注入 `fake`；
   - `assets` / `observability` / `mcp`：先定义接口，本地实现/假实现可替换。
5. **Agent 核心（`lib/agent/`）**
   - `runtime`：run/job 状态机、认领、租约、检查点、事件、预算；
   - `tools/`：工具注册表（名称、schema、风险级别、handler）；handler 调业务服务，不自己写 SQL；
   - `permissions`：Explore/Ask/Auto × 风险级别矩阵，`beforeToolCall` 拦截审批；
   - `prompt-plan`：系统规则 + 技能 + 偏好 + 检索记忆 + 项目摘要 + 工具清单；
   - 业务代码不反向依赖 Agent 核心；只有入口（Server Action / Worker）调用 runtime。

## 5. 模块与票据对应

| 模块 | 票据 |
|---|---|
| `lib/db` | 03 SQLite 切换 |
| `lib/ai` | 04 模型提供方 |
| `lib/agent`（runtime、tools、permissions） | 05 Runtime、06 审批 |
| `app/projects/[id]` + `components/agent` | 07 侧边栏与对话写作 |
| `lib/memory` | 08 长期记忆与偏好 |
| `lib/content` + `lib/assets` | 09 适配与发布包、10 检查 |
| `lib/publish` | 11 日历/回执/库存、16 发布辅助 |
| `lib/traffic` + `lib/report` + `components/dashboard` | 12 仪表盘/流量/周报 |
| `lib/skills` + `lib/mcp` | 13 技能与 MCP |
| `lib/observability` + `app/xray` | 14 可观测与成本 |
| `lib/eval` + `evals/` | 15 评测 |
| `extension/` | 16 小红书扩展 |
| `Dockerfile`、`compose.yaml`、CI | 17 开源部署 |
| `lib/account` | 18 数据导出与删除 |
| `docs/career/` | 19 求职材料 |

## 6. 当前已落地（票 01–03）

- `src/app`（auth、projects、workspace）、`src/components`（auth、projects、ui）。
- `src/lib/db`（SQLite + Drizzle + 迁移 + 备份脚本）、`src/lib/auth`、`src/lib/projects`、`src/lib/shared`。
- `scripts/db/`、`e2e/`、`drizzle/`、`docs/adr/0002-sqlite-and-durable-agent-runtime.md`。
