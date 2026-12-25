# ADR 0002：SQLite 单文件数据库与 Durable Agent Runtime

- 状态：已采纳（取代 ADR 0001）
- 日期：2026-12-25
- 相关：票据 03（SQLite 全量切换）、05（Durable Agent Runtime 与 Worker）、17（开源部署）

## 背景

产品升级为开源 MIT 的 Agent 工作台（不收费、求职作品集优先），需要：

- 自托管者一条 Docker Compose 命令即可运行，不依赖外部数据库服务；
- 长期记忆支持中文检索、版本/来源/软删除与事务性更新；
- Agent 运行需要持久化账本、任务队列、租约、审批与崩溃恢复；
- 单实例、个人/小团队规模，不追求水平扩展。

原 ADR 0001（本地 PGlite + 生产托管 PostgreSQL）需要外部托管数据库才能部署，且 PGlite 不支持向量扩展，已不匹配目标。

## 决策

- 统一使用 **SQLite**：`better-sqlite3` 同步驱动 + Drizzle ORM SQLite 方言；不再保留 PostgreSQL/PGlite 路径。
- 数据库文件路径由 `DATABASE_PATH` 指定，默认 `data/workbench.db`；E2E/测试使用独立临时文件。
- 连接参数：`journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`。
- 迁移由 Drizzle 管理（`drizzle/` 单一 SQLite 迁移链），`db:migrate` 与应用启动迁移可重复执行。
- 备份使用 `VACUUM INTO`（`npm run db:backup`），在线生成一致副本；恢复为停止服务后替换数据库文件。
- 单 Worker 实例；任务领取使用 `BEGIN IMMEDIATE` 事务 + 条件更新/CAS，运行期间写租约并心跳续租；事件流按 `(run_id, seq)` 轮询 + SSE `Last-Event-ID` 续传；不使用 `SKIP LOCKED` / `LISTEN/NOTIFY`。
- 记忆检索使用 SQLite FTS5 `tokenize='trigram'` + 应用层排序（重要度/时间/kind），短查询回退子串匹配；向量作为可选应用侧能力（默认关闭），不依赖向量扩展。

## 影响

- 本地开发、测试、自托管零外部数据库依赖；`VACUUM INTO` 可安全热备。
- SQLite 写并发串行化：通过短事务（不在事务中 await）与 WAL 控制锁竞争；单个 Worker 实例是硬约束，多个 worker 指向同一文件不受支持；数据库卷不可放在网络文件系统上。
- 不再支持多实例横向扩展；未来若需横向扩展需另行评估数据库迁移。
- SQLite 的 `RETURNING`（内置 ≥3.35）与部分索引/表达式索引可用；Drizzle 生成的 SQL 需与 better-sqlite3 版本兼容。
- 不可逆/外部工具调用在结果落库前崩溃时仍是「至少一次」语义，由幂等键、回执与人工审批兜底；需在架构文档中说明。
