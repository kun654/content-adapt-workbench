# 03: 全量切换 SQLite（better-sqlite3 + Drizzle SQLite）

**What to build:** 将现有持久化层从 PGlite / 托管 PostgreSQL 全量切换为 SQLite 单文件数据库：`better-sqlite3` + Drizzle SQLite 方言，统一 schema 与迁移，重写数据库连接、迁移脚本、测试与 E2E 配置，补充 `VACUUM INTO` 备份脚本与 ADR 0002。

**Blocked by:** 02 内容项目基础流程

**Status:** 已完成

## 验收标准

- [ ] 数据库文件路径由 `DATABASE_PATH` 配置，默认 `data/workbench.db`（相对当前工作目录解析，自动创建父目录）；E2E 使用独立临时库 `.tmp/e2e-db/workbench.db`
- [ ] 连接开启并验证 `journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`
- [ ] `src/lib/db/schema.ts` 改为 Drizzle SQLite（`sqliteTable`）：保留 `users`、`sessions`、`accounts`、`content_projects` 全部字段与语义（UUID 以 text 存、时间戳以 `timestamp_ms` 存、`platform_metrics` 以 JSON 文本存、`status` 默认 `draft`、外键级联 `set null` 行为不变），索引与唯一约束保留
- [ ] 迁移文件由 `npm run db:generate` 重新生成（删除旧 PostgreSQL 迁移，一份全新 SQLite 初始迁移）；`npm run db:migrate` 与 `getDb()` 启动迁移可重复执行
- [ ] 移除 `@electric-sql/pglite`、`pg`、`@types/pg` 依赖及所有 PGlite/PG 路径代码；`next.config.ts` 的 `serverExternalPackages` 改为 `better-sqlite3`
- [ ] 注册邮箱唯一冲突处理从 PG 错误码 `23505` 改为 SQLite 唯一约束错误（`SQLITE_CONSTRAINT_UNIQUE` / `SQLITE_CONSTRAINT`），并发重复注册仍返回 `email_taken`
- [ ] `npm run db:backup` 通过 `VACUUM INTO` 生成一致备份文件（默认 `data/backups/workbench-<时间戳>.db` 或参数指定路径），可在存在写入时安全执行
- [ ] `.env.example` 更新为 `DATABASE_PATH=./data/workbench.db`，移除 `PGLITE_DATA_DIR` / `DATABASE_URL`
- [ ] 新增 `docs/adr/0002-sqlite-and-durable-agent-runtime.md`（状态：已采纳；记录 SQLite 选型、WAL/单实例/备份边界、与 durable runtime 的关系），并在 ADR 0001 标注「已被 0002 取代」
- [ ] 现有 Vitest 与 Playwright（auth 6 + projects 5）全部通过；`typecheck`、`lint`、`build` 通过

## 技术说明

- `getDb()` 保持返回 `Promise<Database>` 的现有调用方式，内部同步打开/迁移 `better-sqlite3` 实例并缓存到 globalThis，避免调用方改动。
- 类型：`Database = BetterSQLite3Database<typeof schema>`（`drizzle-orm/better-sqlite3`）。
- 时间戳默认值使用数据库表达式 `(unixepoch() * 1000)`（`sql` 模板）或保留 Drizzle 默认；插入路径不传 `createdAt/updatedAt` 时仍能落库。
- 迁移文件夹仍为 `drizzle/`，`drizzle.config.ts` 的 `dialect` 改为 `sqlite`。
- 测试/E2E 清理逻辑更新：global-setup 删除 `.tmp/e2e-db` 目录（含 `-wal`/`-shm`）；`.gitignore` 已忽略 `*.db` 与 `.tmp/`。
- 备份脚本可用 Node 执行：`node scripts/backup.mjs [目标路径]`，输出备份路径。
- 本票不新增 Agent/记忆/业务表，只做既有 4 表迁移与底座切换。

## Comments

- 2026-12-25：已实现。`better-sqlite3` 13.2.0 + Drizzle SQLite 方言；默认 `data/workbench.db`，E2E 使用 `.tmp/e2e-db/workbench.db`；清理 `@electric-sql/pglite`、`pg`、`@types/pg`；新增 `scripts/db/backup.mjs`（`npm run db:backup`）与 `src/lib/db/database.test.ts`（WAL/busy_timeout/foreign_keys/synchronous、迁移、时间戳默认值、级联删除）；ADR 0002 已采纳并标注取代 ADR 0001。验证：`npm run db:migrate` 重复执行通过、`npm run db:backup` 生成可读备份、typecheck / lint / build 通过，Vitest 17 项、Playwright 11 项全绿。
- 2026-12-26：产品改为纯单用户本地部署（ADR 0003）后，schema 移除 `users`/`sessions` 并保留 `accounts`、`content_projects`（无 `user_id`），迁移重新生成；E2E 清库改为在启动 dev server 前执行 `e2e/reset-db.mjs`（Playwright 的 globalSetup 在 webServer 启动之后执行，会与已打开的 SQLite 文件冲突）。
