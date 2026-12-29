# 20: 开源发布、Docker 一键部署与 CI

**What to build:** 把项目整理成可开源、可自托管的作品集仓库：MIT LICENSE、中文 README 与架构文档、Dockerfile + Compose（web + worker + SQLite 卷；连接器运行在有图形界面的本机，不在容器内）、健康检查、启动迁移、优雅停机、备份、CI 流水线、环境变量模板与安全清理；确保未配置模型或未启动 Worker 时非 Agent 功能仍可独立使用（连接器可选，缺失时 CSV/复制引导兜底），模型/Worker 仅 Agent 功能需要。

**Blocked by:** 19 本地数据导出与清空

**Status:** 已完成

## 验收标准

- [x] `LICENSE` 为 MIT（版权人使用用户指定名称/占位，实施时确认）；仓库内不包含真实 API Key、`.env`、本地数据库、上传素材或测试产物；检查 `.gitignore`
- [x] `README.md`（中文为主）：项目定位（自媒体内容运营 Agent 工作台）、功能列表、架构图（文字/Mermaid）、快速开始（本地开发 + Docker Compose + 可选本地连接器 `npm run connector`）、环境变量表、模型配置、单用户本地部署（免登录，默认不直接暴露公网）、非 Agent 功能（无需模型 Key/Worker 即可使用；连接器未启动时 CSV/复制引导兜底）与 Agent 功能说明、数据备份/恢复、评测运行、连接器启动与登录说明、已知限制与风险声明、开源协议与参考项目归属
- [x] 架构文档（`docs/architecture.md` 或 README 链接）：本地连接器（浏览器/平台适配/配对/只读同步/发布预填）、Web/BFF、Worker、SQLite Run Ledger、Durable Runtime 状态机与恢复、权限/审批、记忆检索、工具/技能/MCP、可观测与评测的数据流；与代码一致
- [x] `Dockerfile`（多阶段构建，生产运行 Web 与 Worker 共用镜像或分目标）+ `compose.yaml`：`web` 与 `worker` 服务共享 `/data` 卷（`workbench.db` + `uploads`）；启动时执行迁移；`/api/health` 健康检查（检查数据库可用）；Web 默认绑定本机/受信网络；非 root 用户运行；依赖层缓存合理；未配置模型或未启动 worker 时 web 仍可启动，非 Agent 功能可用，Agent 入口显示未启用提示；worker 在 openai-compatible 配置缺失时输出明确中文错误并退出
- [x] 连接器部署边界：连接器（Playwright + 系统 Edge/Chrome 持久 profile）不在容器内运行，只监听 `127.0.0.1`；使用连接器时 Web 必须与连接器同机回环——本机 Node 运行 Web，或 Linux 宿主 Compose 使用 `network_mode: host`；默认 bridge 网络的 Docker Compose 下连接器不可用，回退 CSV/复制引导。README 明确说明在带图形界面的本机执行 `npm run connector` 并配置 `WORKBENCH_URL`；CI 只用假连接器与夹具，不启动真实浏览器、不联网访问平台
- [x] Worker 支持 `SIGTERM` 优雅停机（完成当前步骤或安全释放租约，不丢失已完成检查点）；Web 迁移在多个进程启动时并发安全（SQLite 迁移可重复执行；若可能同时迁移，使用锁/单服务 migrate 或幂等保护并说明）
- [x] 备份/恢复：`npm run db:backup` 可在容器内执行（`docker compose run --rm backup` 或脚本）；README 给出 `VACUUM INTO` 备份与恢复步骤；上传目录备份说明；明确连接器 profile 不进入备份/导出包
- [x] `.env.example` 完整列出所需/可选变量（`DATABASE_PATH`、模型提供方、Worker 轮询、上传限制、预算/限流、可选 OTel/Langfuse、连接器地址与配对相关配置）并注释默认值，标注模型变量仅在启用 Agent 时需要；不提交真实密钥
- [x] CI（GitHub Actions 或仓库实际托管平台的工作流）：安装依赖 → typecheck → lint → Vitest → build → Playwright E2E（安装浏览器/使用可用的 Edge/Chromium 方案）→ `npm run eval`；在 PR/push 上运行并全部通过
- [x] 本地验证：`docker compose up --build` 启动后 `/api/health` 可用；不配置模型/不启动 worker 时非 Agent 路径可走通（创建项目、版本编辑、检查、发布包、日历/回执、仪表盘；默认 bridge 网络下连接器不可用，CSV 兜底；连接器路径用本机 Node 运行 Web 或 Linux host 网络验证同步数据）；假模型/真实模型下 Agent 路径可走通（记录验证结果；若环境无法运行 Docker，如实说明）
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright、`npm run eval` 通过

## 技术说明

- 镜像内 Node 版本与本地一致（Node 24+）；`better-sqlite3` 需在目标平台编译/安装，Docker 构建注意构建工具；native 模块缓存与多阶段复制 `node_modules` 要验证。
- 连接器不进 Docker 镜像依赖：Playwright 与系统浏览器由本机提供；CI 不访问真实平台，只跑夹具与假连接器。
- SQLite 卷单实例假设写入 README：不要为同一数据库文件启动多个 worker；不要挂载网络文件系统作为数据库卷。
- 不在 CI 里放任何真实密钥；真实模型冒烟仅本地手动执行。
- 非 Agent 功能不依赖 `worker` 进程与模型环境变量；Compose 同时提供 worker 是为了完整体验，不是 Web 启动前置条件。
- 演示部署文档可选（平台无关），不绑定具体云厂商。

## 实现决策（开发前先定，2026-12-30）

- 镜像：`Dockerfile` 多阶段 Node 24 bookworm-slim；生产依赖阶段保留 `tsx`/`better-sqlite3` 原生产物；最终镜像非 root 用户 `nextjs`，`/data` 卷归其所有；`docker/entrypoint.sh` 先执行迁移再 `exec` 目标命令；`.dockerignore` 排除 `connector/`、`.env*`、`data/`、测试与临时产物。
- 迁移并发：`src/lib/db/migrations.ts` 的 `withMigrationLock` 用 `<db>.migrate.lock` 原子文件锁（重试、持锁进程已退出/过期清理、超时中文报错）保护打开连接、pragma 与 Drizzle `migrate`，由 `openDatabase` 与 `scripts/db/migrate.mjs` 共用；迁移本身幂等，可重复执行。
- 健康检查：新增 `GET /api/health`（`SELECT 1`、`no-store`，200/503 仅返回状态字段，不泄露路径/异常）。
- Compose：`compose.yaml` 的 `web`/`worker` 共享 `/data` 命名卷，`backup` 为一次性服务；默认宿主端口绑定 `127.0.0.1`；`.env` 可选 `env_file`；`web` 健康检查；`worker` 独立启动、`stop_grace_period: 30s`；连接器不进镜像/Compose，bridge 网络下回退 CSV/复制引导。
- 备份：`scripts/db/backup.mjs` 默认写入数据库同目录下 `backups/`（本地 `data/backups/`，容器 `/data/backups/`），继续使用 `VACUUM INTO`；README 写清恢复与 `uploads/` 备份步骤。
- Worker：保留既有 `SIGTERM`/`SIGINT` 优雅停机（已有 `worker.test.ts` 覆盖重新入队与检查点续跑）；`openai-compatible` 缺配置时中文错误并退出 1（已有 `worker-cli.test.ts` 覆盖）。
- 环境变量：`.env.example` 补上传限制固定约束说明与 Docker Compose 提示，标明模型变量仅 Agent 需要；不新增真实密钥。
- CI：`.github/workflows/ci.yml`（push/PR，ubuntu-latest，Node 24）依次 typecheck、lint、Vitest、build、安装 Chromium 并运行 Playwright、eval；`playwright.config.ts` 支持 `PLAYWRIGHT_CHANNEL` 覆盖，Windows 本地默认 `msedge`、Linux CI 使用安装的 Chromium；CI 不联网访问真实平台、不配置真实模型密钥。
- 验证：本地 Docker 可用，实际执行 `docker compose build`/`up` 并 curl 健康检查与页面冒烟；fake 模型 Worker 冒烟，真实模型需用户 Key 仅记录手动步骤；无 Docker 时如实说明。新增 `src/app/api/health/route.test.ts` 与迁移锁并发/备份路径测试。

## Comments
- 2026-12-26：路线调整，票号由 17 改为 19；依赖改为票 19；补充无模型/无 Worker 独立运行说明。
- 2026-12-26：明确连接器同机回环部署约束：默认 bridge 网络的 Compose 不支持连接器，连接器路径需本机 Node 运行 Web 或 Linux host 网络。
- 2026-12-30：开始票 20 前先确定实现决策：Dockerfile/Compose 部署边界、迁移文件锁、`/api/health`、备份默认路径、可选 `.env` 挂载、CI 工作流与 Playwright 浏览器通道、文档与本地 Docker 验证计划。
- 2026-12-30：完成票 20。新增 `Dockerfile`（Node 24 bookworm-slim 多阶段 deps/prod-deps/builder/runner，`python3 make g++` 编译 `better-sqlite3`，非 root `nextjs` uid 1001、`/data` 卷与上传目录、复制 `src`/`scripts`/`drizzle`/`skills`/`evals` 与生产依赖，不复制 `connector`/`.env`/`data`/测试产物）、`.dockerignore`、`docker/entrypoint.sh`（先迁移再 `exec`）、`compose.yaml`（`web`/`worker` 共享 `workbench-data:/data`、可选 `.env` `env_file`、默认宿主绑定 `127.0.0.1:3000`、Web healthcheck、worker `init: true`/`stop_grace_period: 30s`/`restart: "no"`、`backup` 一次性服务）、`src/lib/db/migrations.ts`（`withMigrationLock` 文件锁，修复并发 `journal_mode=WAL`/迁移竞争）、`src/app/api/health/route.ts`（`SELECT 1`，200/503，`no-store`）、`scripts/db/migrate.mjs` 改用共享锁、`scripts/db/backup.mjs` 默认写入数据库同目录 `backups/`、`playwright.config.ts` 支持 `PLAYWRIGHT_CHANNEL`（Windows 默认 msedge，Linux CI 用安装的 Chromium）、`.env.example` 补充上传限制固定约束与 Compose 提示、`.github/workflows/ci.yml`（Ubuntu + Node 24：`npm ci` → typecheck → lint → 安装 Chromium → Vitest → build → Playwright → `npm run eval`）、README 增加 Mermaid 架构图、Docker Compose 快速开始/连接器边界、非 Agent/Agent 路径、备份恢复、参考项目归属，`docs/architecture.md`/`docs/connector.md` 同步。测试新增 `src/app/api/health/route.test.ts`（200/503/`no-store`）与 `src/lib/db/deploy-scripts.test.ts`（4 进程并发迁移仅记录一次迁移且锁清理、备份默认目录可读）。验证：typecheck/lint（0 error/0 warning）/build 通过；Vitest 97 文件 594 测试通过；`npm run eval` 10/10 通过；Playwright 35 E2E 通过（2.6m）。本地 Docker 实测：`docker compose build` 成功；`docker compose up -d web worker` 后 web healthy、worker `worker_started`，`/api/health` 返回 200 `{"status":"ok","database":"ok"}` 且 `cache-control: no-store`，两容器均输出「数据库迁移完成」，`docker compose exec web id` 为 `uid=1001(nextjs)`，端口仅绑定 `127.0.0.1:3000`；`docker compose run --rm backup` 写入 `/data/backups/workbench-<UTC>.db`；缺配置 `openai-compatible` 的 worker 容器退出码 1 且 stderr 中文提示缺少 `OPENAI_BASE_URL`、`OPENAI_API_KEY`、`MODEL_NAME`；停止 worker 日志记录 `worker_stopping` `SIGTERM`（容器内优雅停机路径实测）；停掉 worker 后仅 Web 运行时用 Playwright 对 Compose Web 冒烟通过（新建项目、平台版本保存/检查、发布包、排期/回执、日历、数据大屏、周报、设置页；连接器状态「连接器未运行」，CSV 导入 777 条数据并在数据页按 CSV 来源展示）；启动 Compose worker（默认 fake）后侧边栏发送消息得到「这是一条确定性的假模型回复。」、Worker 日志记录 `model_call`/`run_completed` 且 `/xray` 可访问。**未运行真实模型**（环境中无模型 Key）；连接器真实平台核对仍暂停（四平台 `verifiedAt: null`）。验证完成后已停止并清理 Compose 容器/测试卷/本地镜像与临时脚本。
