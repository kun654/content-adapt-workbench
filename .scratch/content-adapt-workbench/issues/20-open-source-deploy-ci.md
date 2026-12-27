# 20: 开源发布、Docker 一键部署与 CI

**What to build:** 把项目整理成可开源、可自托管的作品集仓库：MIT LICENSE、中文 README 与架构文档、Dockerfile + Compose（web + worker + SQLite 卷；连接器运行在有图形界面的本机，不在容器内）、健康检查、启动迁移、优雅停机、备份、CI 流水线、环境变量模板与安全清理；确保未配置模型或未启动 Worker 时非 Agent 功能仍可独立使用（连接器可选，缺失时 CSV/复制引导兜底），模型/Worker 仅 Agent 功能需要。

**Blocked by:** 19 本地数据导出与清空

**Status:** 可交给AI

## 验收标准

- [ ] `LICENSE` 为 MIT（版权人使用用户指定名称/占位，实施时确认）；仓库内不包含真实 API Key、`.env`、本地数据库、上传素材或测试产物；检查 `.gitignore`
- [ ] `README.md`（中文为主）：项目定位（自媒体内容运营 Agent 工作台）、功能列表、架构图（文字/Mermaid）、快速开始（本地开发 + Docker Compose + 可选本地连接器 `npm run connector`）、环境变量表、模型配置、单用户本地部署（免登录，默认不直接暴露公网）、非 Agent 功能（无需模型 Key/Worker 即可使用；连接器未启动时 CSV/复制引导兜底）与 Agent 功能说明、数据备份/恢复、评测运行、连接器启动与登录说明、已知限制与风险声明、开源协议与参考项目归属
- [ ] 架构文档（`docs/architecture.md` 或 README 链接）：本地连接器（浏览器/平台适配/配对/只读同步/发布预填）、Web/BFF、Worker、SQLite Run Ledger、Durable Runtime 状态机与恢复、权限/审批、记忆检索、工具/技能/MCP、可观测与评测的数据流；与代码一致
- [ ] `Dockerfile`（多阶段构建，生产运行 Web 与 Worker 共用镜像或分目标）+ `compose.yaml`：`web` 与 `worker` 服务共享 `/data` 卷（`workbench.db` + `uploads`）；启动时执行迁移；`/api/health` 健康检查（检查数据库可用）；Web 默认绑定本机/受信网络；非 root 用户运行；依赖层缓存合理；未配置模型或未启动 worker 时 web 仍可启动，非 Agent 功能可用，Agent 入口显示未启用提示；worker 在 openai-compatible 配置缺失时输出明确中文错误并退出
- [ ] 连接器部署边界：连接器（Playwright + 系统 Edge/Chrome 持久 profile）不在容器内运行，只监听 `127.0.0.1`；使用连接器时 Web 必须与连接器同机回环——本机 Node 运行 Web，或 Linux 宿主 Compose 使用 `network_mode: host`；默认 bridge 网络的 Docker Compose 下连接器不可用，回退 CSV/复制引导。README 明确说明在带图形界面的本机执行 `npm run connector` 并配置 `WORKBENCH_URL`；CI 只用假连接器与夹具，不启动真实浏览器、不联网访问平台
- [ ] Worker 支持 `SIGTERM` 优雅停机（完成当前步骤或安全释放租约，不丢失已完成检查点）；Web 迁移在多个进程启动时并发安全（SQLite 迁移可重复执行；若可能同时迁移，使用锁/单服务 migrate 或幂等保护并说明）
- [ ] 备份/恢复：`npm run db:backup` 可在容器内执行（`docker compose run --rm backup` 或脚本）；README 给出 `VACUUM INTO` 备份与恢复步骤；上传目录备份说明；明确连接器 profile 不进入备份/导出包
- [ ] `.env.example` 完整列出所需/可选变量（`DATABASE_PATH`、模型提供方、Worker 轮询、上传限制、预算/限流、可选 OTel/Langfuse、连接器地址与配对相关配置）并注释默认值，标注模型变量仅在启用 Agent 时需要；不提交真实密钥
- [ ] CI（GitHub Actions 或仓库实际托管平台的工作流）：安装依赖 → typecheck → lint → Vitest → build → Playwright E2E（安装浏览器/使用可用的 Edge/Chromium 方案）→ `npm run eval`；在 PR/push 上运行并全部通过
- [ ] 本地验证：`docker compose up --build` 启动后 `/api/health` 可用；不配置模型/不启动 worker 时非 Agent 路径可走通（创建项目、版本编辑、检查、发布包、日历/回执、仪表盘；默认 bridge 网络下连接器不可用，CSV 兜底；连接器路径用本机 Node 运行 Web 或 Linux host 网络验证同步数据）；假模型/真实模型下 Agent 路径可走通（记录验证结果；若环境无法运行 Docker，如实说明）
- [ ] `typecheck`、`lint`、`build`、Vitest、Playwright、`npm run eval` 通过

## 技术说明

- 镜像内 Node 版本与本地一致（Node 24+）；`better-sqlite3` 需在目标平台编译/安装，Docker 构建注意构建工具；native 模块缓存与多阶段复制 `node_modules` 要验证。
- 连接器不进 Docker 镜像依赖：Playwright 与系统浏览器由本机提供；CI 不访问真实平台，只跑夹具与假连接器。
- SQLite 卷单实例假设写入 README：不要为同一数据库文件启动多个 worker；不要挂载网络文件系统作为数据库卷。
- 不在 CI 里放任何真实密钥；真实模型冒烟仅本地手动执行。
- 非 Agent 功能不依赖 `worker` 进程与模型环境变量；Compose 同时提供 worker 是为了完整体验，不是 Web 启动前置条件。
- 演示部署文档可选（平台无关），不绑定具体云厂商。

## Comments
- 2026-12-26：路线调整，票号由 17 改为 19；依赖改为票 19；补充无模型/无 Worker 独立运行说明。
- 2026-12-26：明确连接器同机回环部署约束：默认 bridge 网络的 Compose 不支持连接器，连接器路径需本机 Node 运行 Web 或 Linux host 网络。
