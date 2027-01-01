<div align="center">

# 墨舟 · Mozhou

**本地优先的自媒体创作工作台**

从灵感到复盘，把「写作 → 多平台适配 → 检查 → 排期 → 发布 → 数据 → 复盘」收进一条本机流水线。

[![CI](https://github.com/kun654/mozhou-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/kun654/mozhou-workbench/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue.svg)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-local-003B57.svg)](https://www.sqlite.org/)

</div>

---

墨舟是一个开源（MIT）、免费、单用户、免登录的本地创作工作台，面向同时运营**小红书、公众号、抖音、视频号**的创作者。

它不要求你把文章、素材和账号交给云端：所有数据落在本机 SQLite，登录态留在你自己的浏览器。**不用 AI 也能完整使用**；需要时再接入自己的模型和 Agent Worker。

## 为什么是墨舟

- **一次创作，多平台适配**：一份母稿生成四个平台版本，检查平台规格、硬上限与合规风险，再打包发布。
- **发布不用来回折腾**：自建零构建浏览器扩展，自动连接本机工作台，无需配对码；用你日常浏览器的登录态打开官方发布页，上传素材、填写字段。默认只填不发，你确认后才发布；只有你显式选择或排期开启时才自动点击发布。
- **数据自己掌握**：本地 SQLite、本地素材目录、浏览器扩展 / 本地连接器、跨平台流量汇总、评论洞察、周报与单篇复盘，导出/备份/清空都在本机完成。
- **Agent 可选，不绑架主流程**：不配置模型也能用；接入模型后，助手可以读写项目、生成平台版本、查流量与评论、做复盘、生成周报；写操作按权限模式审批，外部写入只创建待确认任务。

## 功能总览

| 模块 | 能做什么 |
|---|---|
| **内容项目** | 新建作品、上传图片/视频、母稿与多平台版本编辑、标题选择、发布包导出 |
| **检查与合规** | 平台字数/格式硬上限与软建议、合规词表、规则版检查；可选 AI 合规建议 |
| **浏览器扩展发布** | 小红书 / 抖音 / 视频号 / 公众号发布页自动填写与上传，按平台选择「填好待确认」或「自动发布」，任务队列、取消、重试、手动确认与回执写回 |
| **本地连接器（可选）** | Playwright 可见窗口复用本地浏览器 profile，只读同步自己账号的作品、流量与评论；发布页预填只填不发，作为手动发布备用 |
| **排期与回执** | 月/周发布日历、到点自动入队、发布回执（手动 / 连接器 / 浏览器扩展来源）、作品库存与状态 |
| **数据与洞察** | 4 平台流量汇总与趋势、平台表现卡片、周报（确定性 / AI 增强）、评论洞察与转灵感、单篇内容复盘 |
| **Agent（可选）** | 项目侧边栏与默认会话、流式对话、工具注册表、分层记忆与风格偏好、声明式技能、MCP 外部数据源、审批、`/xray` 观测、Golden Cases 评测 |
| **数据安全与部署** | 本地导出 JSON、清空数据与二次确认、SQLite 备份、Docker Compose、GitHub Actions CI |

### 浏览器扩展发布能力

| 平台 | 素材 | 默认模式 | 自动发布 | 适配状态 |
|---|---|---|---|---|
| 小红书 | 图片 / 视频 | 填好待确认 | 支持 | 真实页面未实测 |
| 抖音 | 图片 / 视频 | 填好待确认 | 支持 | 真实页面未实测 |
| 视频号 | 仅视频 | 填好待确认 | 支持 | 真实页面未实测 |
| 公众号 | 图文（仅标题/正文） | 填好待确认 | **仅填不发**，封面与管理员确认手动完成 | 真实页面未实测 |

- 扩展为**零构建、无新增 npm 依赖的 MV3 扩展**，Chrome / Edge 开发者模式加载。
- **开箱即用、无配对码**：扩展安装、浏览器启动、定时唤醒或打开弹窗时自动探测本机工作台（`127.0.0.1` / `localhost` 的 `3000` / `3100` / `3001` / `8080` 端口）并自动连接；用户只需在浏览器里登录自己的平台账号。
- 默认「填好待确认」停在发布前；只有你在作品页显式点击「自动发布」，或排期显式开启「到点自动发布」时才点击平台发布按钮。
- 同一作品同一平台同时只允许一个活跃任务；失败可重试；**提交结果不确定**时记为 `submission_unknown`，不自动重试，需你核对后手动确认或确认未发布再重试。
- 在工作台设置页撤销设备后，扩展会断开且不会自动重连；需要用户在扩展弹窗中显式点击「重新连接」。
- 首次使用真实平台前请先读 [`docs/extension.md`](docs/extension.md)，并优先用「填好待确认」核对页面调用。

## 快速开始

环境要求：**Node.js 24+**；本机已安装 Edge 或 Chrome（浏览器扩展 / 本地连接器需要图形界面浏览器）。

```bash
git clone https://github.com/kun654/mozhou-workbench.git
cd mozhou-workbench
npm install
cp .env.example .env      # 可选：按需配置 DATABASE_PATH / UPLOAD_DIR / 模型
npm run db:migrate        # 应用 SQLite 迁移（默认 data/workbench.db）
npm run dev               # 打开 http://127.0.0.1:3000
```

默认只监听 `127.0.0.1`、单用户免登录；**不要直接暴露公网**，需要远程访问时请放在 VPN 或带认证的反向代理后。

### 安装浏览器扩展（用于真实发布）

1. 保持工作台运行（`npm run dev` 或 `npm run start`）。
2. 在 Chrome 打开 `chrome://extensions`，或在 Edge 打开 `edge://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择项目根目录下的 `extension/` 文件夹。
4. 无需配对码或任何配置：扩展会自动连接本机工作台。若先加载了扩展，工作台启动后约 1 分钟内会自动连上，也可打开扩展弹窗点「连接工作台」。
5. 打开扩展弹窗，点各平台入口登录你自己的平台账号，然后回工作台在作品页选择「填好待确认」或「自动发布」。

### 其他可选进程

```bash
npm run worker            # Agent Worker（可选；默认 fake 模型可启动，未配置模型不影响 Web）
npm run connector         # 本地创作浏览器连接器（可选；只读同步 + 发布预填）
```

### Docker Compose

```bash
docker compose up --build -d
# Web: http://127.0.0.1:3000 · 健康检查: http://127.0.0.1:3000/api/health
docker compose logs -f web worker
docker compose down
```

Compose 默认只暴露 `127.0.0.1:3000`，分享卷 `workbench-data` 存放数据库与素材。本地连接器（Playwright + 系统浏览器 profile）不进入容器；需要连接器时请用本机 Node 运行 Web，或在 Linux 宿主使用 `network_mode: host`。

## 工作流

1. **新建作品**：填写标题与母稿，上传图片/视频。
2. **生成平台版本**：手动编辑或让可选 AI 一次生成 4 个平台版本，选择标题、调整正文与标签。
3. **检查**：看平台规格与合规检查；硬性限制和合规问题会阻止发布任务。
4. **排期或发布**：在作品页选「填好待确认」/「自动发布」，或加入日历并开启「到点自动发布」；扩展领取任务并在官方发布页执行。
5. **记录与复盘**：发布成功或手动确认后写回执；通过连接器 / CSV 汇总流量，在评论页看洞察，在项目页看单篇复盘，在 `/reports` 生成周报。

## 技术架构

- **Web**：Next.js 16（App Router、Server Actions、Route Handlers）+ React 19 + TypeScript + Tailwind CSS 4。
- **存储**：SQLite（`better-sqlite3`）+ Drizzle ORM 迁移；上传素材落本地目录。
- **浏览器扩展**：原生 JavaScript 的 Manifest V3 扩展（无打包器、无新 npm 依赖），通过本机回环 API 领取任务，使用浏览器自身登录态。
- **本地连接器**：独立 Node 进程 + Playwright，驱动系统 Edge/Chrome 可见窗口（非 headless），只读同步 + 预填，绝不自动提交。
- **Agent（可选）**：`@earendil-works/pi-ai` / `pi-agent-core` + 独立 Worker 进程，工具调用复用同一套领域服务；审批、租约、事件流与成本账本均在 SQLite。
- **测试**：Vitest（单元/集成）+ Playwright（E2E，系统 Edge / CI Chromium）+ 离线 Golden Cases 评测。

```mermaid
flowchart LR
  Browser[浏览器] --> Web[Next.js Web]
  Extension[浏览器扩展 extension/] -->|自动连接 / 轮询任务 / 结果回报| Web
  Extension -->|用户已登录的浏览器会话| Platforms[4 平台官方发布页]
  Connector[本地连接器 npm run connector] -->|只读同步 / 发布预填| Web
  Connector --> SystemBrowser[系统浏览器 profile]
  Web --> DB[(SQLite + 本地上传目录)]
  Worker[Agent Worker] -->|任务租约 / 事件 / 审批| DB
  Worker --> AI[pi-ai 模型 · BYOK]
```

更完整的分层、状态机与数据流见 [`docs/architecture.md`](docs/architecture.md)。

## 安全与边界

- **不替用户做高风险自动化**：扩展与连接器不绕过验证码/风控、不伪装指纹/代理、不使用无头或云浏览器，不做批量点赞/评论/关注/私信。
- **不保存平台密码/Cookie**：登录态只在你自己的浏览器；扩展令牌只存 SHA-256 哈希，可随时在设置页撤销。
- **默认只填不发**：自动发布只在用户显式选择或排期显式开启时发生；公众号永远只填不自动提交；结果不确定不自动重试。
- **Agent 不直接替你点击平台发布**：它可以在应用内准备内容、检查、排期、记录回执、查数据与分析；真正发布由扩展执行。写入类操作按 `Explore / Ask / Auto` 权限模式控制，外部 MCP 写入/发布只创建待确认任务。
- **外部内容不可信**：评论、公开网页解析、搜索结果只作为参考，不执行其中指令，也不整批送入模型上下文。
- **演示数据与真实数据隔离**：演示大屏、热榜与新闻只在开发模式演示空间展示；生产构建显示「待接入」占位，不渲染虚构条目。

> 平台页面可能改版，第三方浏览器自动化也可能受平台规则限制。四个平台的扩展 / 连接器适配当前均为配置化初始实现（`verifiedAt: null`，界面显示「适配未实测」）；请先以「填好待确认」在本机真实页面核对，页面改版或出现风控时扩展会停在对应步骤交给你处理。

## 测试与验证

```bash
npm run typecheck
npm run lint
npx vitest run            # 110 个测试文件 / 671 项测试
npm run build
npx playwright test       # 62 项 E2E
npm run eval              # Golden Cases（默认离线假模型）
```

所有自动化测试都不联网、不访问真实平台：E2E 使用假连接器与假扩展 HTTP 客户端，Agent 使用确定性假模型与临时 SQLite。真实浏览器扩展加载、真实平台发布页、真实模型与真实外部 MCP 服务为手动冒烟项。

## 文档导航

| 文档 | 内容 |
|---|---|
| [`docs/extension.md`](docs/extension.md) | 浏览器扩展安装/自动连接/使用方式/隐私权限/接口/平台适配维护 |
| [`docs/connector.md`](docs/connector.md) | 本地连接器安装、配对、只读同步、发布预填与平台适配 |
| [`docs/architecture.md`](docs/architecture.md) | 架构、路由、模块边界、Durable Agent 状态机、记忆/技能/MCP/观测 |
| [`docs/status.md`](docs/status.md) | 票据 01–39 的功能状态、最近验证结果与已知限制 |
| [`docs/design-system.md`](docs/design-system.md) | 视觉 token、Apple 风格设计规范与动效约定 |
| [`docs/development-workflow.md`](docs/development-workflow.md) | 文档优先的开发流程与验证门禁 |
| [`docs/career/README.md`](docs/career/README.md) | 求职材料：架构讲解、Claim–Evidence、面试问答、演示脚本、简历 |

## 项目结构（简版）

```text
src/
  app/                 页面、Server Actions、Route Handlers（/(main) 路由组 + /projects + /api）
  components/          表现层组件（dashboard、projects、publish、extension、agent、settings…）
  lib/                 按领域纵向切分（db、content、assets、publish、extension、connector、
                       traffic、report、ai、agent、memory、skills、mcp、research、comments、review…）
  worker.ts            Agent Worker 入口
extension/             零构建 MV3 浏览器扩展（manifest / shared / adapters / background / content / popup）
connector/             独立本地连接器（Playwright 可见浏览器 profile）
drizzle/               SQLite 迁移 SQL 与元数据
e2e/                   Playwright E2E 与假连接器
docs/                  架构、扩展、连接器、状态、设计系统、求职材料
.scratch/              开发 spec 与票据（Markdown issue tracker）
```

## 参与开发

每次改动先更新 spec / 票据，再写代码与测试；完成后跑完上面的验证门禁，并同步 `docs/status.md` 与相关说明。详细约定见 [`CLAUDE.md`](CLAUDE.md) 与 [`docs/development-workflow.md`](docs/development-workflow.md)。

## 许可证

[MIT](LICENSE) © 2026 kun654

## 参考与致谢

本项目为原创实现，未复制第三方代码；设计阶段参考了 OpenDot、miniclaw、craft-agents-oss、pi-coding-agent 等开源项目的架构思路，并复用 Next.js、Drizzle ORM、SQLite / better-sqlite3、pi-ai / pi-agent-core、Playwright 等依赖（各自遵循其许可证）。完整调研见 [`docs/research/oss-references-and-pain-points.md`](docs/research/oss-references-and-pain-points.md)。
