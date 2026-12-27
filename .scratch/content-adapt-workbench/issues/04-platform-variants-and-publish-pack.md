# 04: 多平台版本编辑、素材与发布包（无需 Agent）

**What to build:** 不依赖模型或 Worker 的 4 平台（小红书、公众号、抖音、视频号）内容版本工作流：用户可从母稿手动初始化各平台版本，编辑 3 个标题候选并选定标题、正文/口播稿、标签、简介、封面文案；上传/排序/删除图片素材；查看发布包并单字段复制、整版本复制、导出 Markdown/JSON。所有能力先通过页面与服务直接可用，后续 Agent 工具复用同一套服务。

**Blocked by:** 03 全量切换 SQLite

**Status:** 已完成

## 验收标准

- [x] 新增表（SQLite 迁移）：`platform_variants`、`assets`、`publish_packs`（字段满足 spec「内容业务」定义）；按项目归属，删除项目时级联清理数据库记录
- [x] 平台配置集中定义 4 平台标识、名称与字段提示；不在本票硬编码字数限制（完整规则在 05）
- [x] 项目页可进入平台版本工作区；某平台无版本时可「从母稿初始化」：默认以母稿标题作为第 1 个标题候选、母稿正文作为正文，也可新建空白版本；刷新后仍在
- [x] 每个平台版本可编辑并保存：3 个标题候选（可修改，校验非空与长度）、选定标题（必须是候选之一）、正文/口播稿、标签列表、简介、封面文案；保存后刷新仍在
- [x] 图片素材：可上传常见图片格式（限制类型与单张大小，校验项目存在），列表显示缩略图、可排序、可删除；文件存 `data/uploads/<projectId>/`（路径安全校验，防穿越），数据库只存元数据
- [x] 发布包视图：按平台分组，单字段复制、整版本复制、整包导出（Markdown + JSON 下载），包含每平台图片素材清单（按排序、缩略图/下载）；剪贴板操作在浏览器可用并有成功反馈
- [x] 手动保存/复制/导出不创建 Agent 运行、不写运行账本、不要求审批
- [x] 解耦约束：`src/lib/content/` 与 `src/lib/assets/` 不得 import `src/lib/agent`、`src/lib/ai`、`pi-ai`、`pi-agent-core`；页面与 Server Action 直接调用领域服务，不依赖 Worker 或模型环境变量
- [x] 单元/集成测试：非法/不存在项目拒绝、标题候选与选定标题校验、素材类型/大小/路径校验、排序与删除、发布包 Markdown/JSON 内容与图片顺序
- [x] Playwright E2E（不启动 Worker、不配置模型）：新建项目 → 手动初始化 4 平台 → 编辑字段/切换选定标题 → 上传素材并排序 → 复制字段反馈 → 导出发布包（下载内容含 4 平台与图片清单）→ 刷新后仍在
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 业务模块放 `src/lib/content/`（variants、publish-pack）与 `src/lib/assets/`（存储接口 + 本地实现）；页面组件放 `src/components/content/`、`src/components/publish/`。
- 发布包由选定平台版本 + 素材清单按需生成；JSON 为结构化完整数据；Markdown 按平台分节，含标题/正文/标签/简介/封面文案与图片文件名顺序。
- 素材上传走 Web 表单/路由；上传大小/类型限制集中配置。
- AI 生成/重生成、编辑学习与 Agent 工具在票 14/15 接入；本票不预留对 `lib/agent` 的调用。
- 当前仓库只有母稿 CRUD 与 SQLite 基础设施，尚无平台版本表；本票创建内容业务第一批表与页面。

## Comments

- 2026-12-26：路线调整，由旧票 09 拆出非 Agent 基础能力并提前；AI 适配/重生成迁至票 15。
- 2026-12-26：已实现。新增迁移 `drizzle/0001_outgoing_cobalt_man.sql`（`platform_variants`、`assets`、`publish_packs`，项目删除级联）；领域层 `src/lib/content/`（平台配置、校验、版本服务、发布包生成/Markdown/JSON）与 `src/lib/assets/`（类型/大小/魔术字节校验、路径安全存储、排序删除）；页面 `/projects/[id]/variants` 与 `/projects/[id]/publish-pack`，API 导出与素材文件路由；素材默认存 `data/uploads/<projectId>/`，可用 `UPLOAD_DIR` 覆盖，E2E 用 `.tmp/e2e-uploads`；导出时保存快照并递增版本号，JSON 含版本号与完整素材清单。验证：`npm run db:migrate`、`typecheck`、`lint`、`build` 通过，Vitest 25 项全绿，Playwright 7 项全绿（含无 Worker/模型的完整手动流程与手机宽度检查）。
