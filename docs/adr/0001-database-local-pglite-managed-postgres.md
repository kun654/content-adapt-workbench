# ADR 0001：本地用 PGlite，生产用托管 PostgreSQL

- 状态：已被 ADR 0002 取代
- 日期：2026-12-25
- 相关：票据 01（应用骨架与注册登录）

## 背景

spec 要求持久化使用「托管型关系数据库（Postgres 类，选国内可稳定访问的方案）」，但本地开发与自动化测试不应依赖外部数据库服务或 Docker。

## 决策

- 数据访问统一走 Drizzle ORM（PostgreSQL 方言），schema 与迁移只有一份。
- 设置 `DATABASE_URL` 时（生产/联调）通过 `pg` 连接托管 PostgreSQL，并在连接时自动执行迁移与 `npm run db:migrate`。
- 未设置 `DATABASE_URL` 时（本地开发/测试）使用嵌入式 PGlite（WASM 版 PostgreSQL），数据目录由 `PGLITE_DATA_DIR` 指定，默认 `./data/pgdata`；E2E 使用独立临时目录 `.tmp/e2e-pgdata`。
- 迁移脚本 `npm run db:migrate` 两条路径都支持，迁移可重复执行。

## 影响

- 本地零外部依赖即可开发与跑测试；表结构与 SQL 与生产 PostgreSQL 一致。
- 部署前需准备托管 PostgreSQL 并配置 `DATABASE_URL`；该路径尚未对真实托管实例做过联调（首次部署时做一次迁移与登录冒烟验证）。
- PGlite 是单进程本地文件，只用于本地/测试，不用于多实例生产部署。
