# 25: 代码审查与目录结构优化（对齐成熟 Next.js 项目约定）

**What to build:** 在行为与接口不变的前提下，对工作台代码做一次审查与小范围结构优化：用 Next.js 路由组 + 共享布局消除每个页面重复的顶栏；将顶栏从 `components/ui` 移到 `components/layout` 并按路径自动计算激活态；将共享测试数据库辅助从 `lib/agent` 移到 `src/test` 消除非 Agent 测试对 Agent 层的依赖；收敛重复的 `isHttpUrl` 与 SQLite 唯一约束判断；拆分选题研究的大组件，保持目录职责清晰。不改变现有 URL、数据模型、权限与安全约束。

**Blocked by:** 22 选题研究与灵感池（2026-12-29 已完成）

**Status:** 已完成

## 验收标准

- [x] Next.js App Router 路由组：新增 `src/app/(main)/layout.tsx` 统一渲染顶栏；`/`、`/workspace`、`/calendar`、`/reports`、`/research`、`/settings/*` 移入 `(main)` 且 URL 不变；项目详情/变体/发布包路由保持独立布局与既有返回入口；各页面不再重复 import/渲染 `SiteHeader`。
- [x] 顶栏迁移到 `src/components/layout/site-header.tsx`，客户端组件通过 `usePathname` 解析激活导航项，覆盖全部既有导航；导航链接的 `aria-current="page"` 行为与 E2E 断言保持通过。
- [x] 测试公共设施：`src/test/database.ts` 提供 `setupTestDatabase` / `TestDatabase` 替换 `src/lib/agent/test-helpers.ts`；所有既有测试改用新路径；非 Agent 领域测试不再 import `lib/agent`。
- [x] 公共工具去重：`isHttpUrl` 统一来自 `src/lib/shared/links.ts`（ai config、publish validation、research config/provider 复用）；SQLite 唯一约束判断统一为 `src/lib/db/errors.ts`（mcp/skills/research service 复用）。
- [x] 选题研究组件拆分：`components/research/` 按职责拆为表单控件、赛道表单、发现面板、解析/手动表单与灵感卡片等模块；`app/(main)/research/page.tsx` 只负责数据读取与页面编排；表单行为与 testid 不变。
- [x] 文档更新：`docs/architecture.md`、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md` 与 `docs/architecture.md` 目录树同步；本票验收勾选、追加完成评论并把 `Status:` 改为 `已完成`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过；不自动 commit。

## 技术说明

- 仅做结构与小范围代码复用优化，不修改数据库 schema、迁移、Agent 权限、连接器预填与公开链接解析安全边界。
- 新增 `src/components/layout/nav.ts` 纯函数解析导航激活态并补单元测试；不引入新依赖。
- 既有大型 Agent/MCP 服务文件（`lib/mcp/service.ts`、`lib/agent/{approvals,worker,store}.ts` 等）本次仅在审查记录中标记为后续按用例拆分候选，不做高风险大改。

## 实现决策（2026-12-29 开发前确定）

- **路由分组**：`src/app/(main)/` 包含根页面、workspace、calendar、reports、research、settings；布局只负责在 children 前渲染 `<SiteHeader />`，各页面保留自己的 `<main>` 宽度与间距（不同页面 max-w 不同）。`projects/*` 继续留在 `src/app/projects`（无顶栏，使用返回链接）。
- **顶栏**：`src/components/layout/site-header.tsx` 为客户端组件，读取 `usePathname()`，激活规则由 `src/components/layout/nav.ts` 的纯函数 `resolveActiveNav(pathname)` 决定；导航配置集中在 `NAV_ITEMS`。
- **测试辅助**：新文件 `src/test/database.ts` 导出 `setupTestDatabase`/`TestDatabase`；删除 `src/lib/agent/test-helpers.ts` 并更新全部测试导入。
- **工具去重**：`isHttpUrl` 复用 `lib/shared/links.ts`；新增 `lib/db/errors.ts` 导出 `isSqliteUniqueError`，mcp/skills/research service 直接 `import "@/lib/db/errors"`（不经过数据库连接入口）。
- **研究 UI 拆分**：`components/research/form-controls.tsx`、`track-form.tsx`、`discovery-panel.tsx`、`inspiration-forms.tsx`、`inspiration-item-card.tsx`；删除原 `research-forms.tsx`，页面从新模块导入。
- **验证**：新增 `src/components/layout/nav.test.ts` 覆盖全部激活路径；更新受路径/导入影响的测试；运行全部门禁并核对路由列表保持不变。

## Comments
- 2026-12-29：用户要求「审查并优化代码，参考成熟项目的目录优化目录结构」。先审查目录与分层，确认保持领域驱动 `lib/<domain>` 与 `components/<domain>` 不变，选取低风险高收益优化：Next.js 路由组共享布局、布局组件归位、测试依赖解耦、重复工具收敛、研究 UI 拆分；不改变行为/接口/安全边界。记录实现决策并开始开发。
- 2026-12-29：完成票 25 并验证。实现：主页面（`/`、/workspace、/calendar、/reports、/research、/settings/*）迁入 `src/app/(main)/`，新增共享 `layout.tsx` 渲染 `SiteHeader`，各页面移除重复顶栏且 URL 与页面外层布局不变，`/projects/*` 保持独立布局；`SiteHeader` 迁至 `src/components/layout/site-header.tsx` 并改为客户端组件，新增 `src/components/layout/nav.ts`（`NAV_ITEMS`、`resolveActiveNav`）与 `nav.test.ts`（14 用例覆盖全部导航、嵌套路径、尾斜杠、数据/数据源区分与未知路径）；共享测试辅助迁至 `src/test/database.ts`（`setupTestDatabase`/`TestDatabase`），更新 19 个测试文件导入并删除 `src/lib/agent/test-helpers.ts`，非 Agent 领域测试不再 import `lib/agent`；`publish/validation.ts`、`ai/config.ts`、`research/config.ts`、`research/provider.ts` 统一复用 `lib/shared/links.ts` 的 `isHttpUrl`；新增 `lib/db/errors.ts` 的 `isSqliteUniqueError`，替换 `mcp/service.ts`（2 处）、`skills/service.ts`（原 `isUniqueViolation`）与 `research/service.ts`（原本地 `isSqliteUniqueError`）的重复判断；`components/research/` 拆为 `form-controls.tsx`、`track-form.tsx`、`discovery-panel.tsx`、`inspiration-forms.tsx`、`inspiration-item-card.tsx`，删除 `research-forms.tsx`，`app/(main)/research/page.tsx` 仅保留数据读取与页面编排，全部 testid/文案/交互不变；同步更新 `connector`/`publish`/`traffic` 边界测试中的页面路径到 `(main)`。验证（2026-12-29）：`npm run typecheck` 通过；`npm run lint` 通过；`npx vitest run` 72 文件 450 测试通过；`npm run build` 通过（仅有票 16 既有的 4 条 skills 动态文件系统 Turbopack 警告），构建路由列表与改造前一致（`/`、/workspace、/calendar、/reports、/research、/settings/*、/projects/* 等不变）；`npx playwright test` 25 个 E2E 通过。未改变数据库 schema/迁移、Agent 权限、连接器预填与公开链接解析安全边界；大型 Agent/MCP 服务文件未拆分，留作后续按用例重构。未自动提交 git。
