# 01: 应用骨架（单用户免登录）

**What to build:** 初始化 Next.js + TypeScript + Tailwind CSS + shadcn/ui 应用，单用户免登录直接进入中文工作台；建立 Vitest 与 Playwright 测试骨架、响应式布局基础；数据库持久化由票 03 统一为 SQLite。

**Blocked by:** 无（可立即开始）

**Status:** 已完成

- [x] 打开应用直接进入工作台（`/` 重定向到 `/workspace`），无需注册、登录或会话
- [x] 工作台首屏为简体中文，桌面与手机视口均能正常显示
- [x] 无 `users` / `sessions` 表与认证代码；所有数据属于本机唯一使用者
- [x] Playwright E2E 使用独立临时数据库；Vitest 可运行单元测试

## Comments

- 2026-12-25：最初按在线多用户定位实现（初始提交 322bd11），包含邮箱密码注册登录、会话、限流与托管 PostgreSQL/PGlite 支持（ADR 0001）。
- 2026-12-25：持久化全量切换为 SQLite（票 03，ADR 0002）。
- 2026-12-26：产品形态确认改为**纯单用户本地部署、完全不做登录**（见 ADR 0003）；已移除注册/登录/会话/限流/认证测试，`/` 直达工作台，E2E 改为免登录流程，并通过 typecheck/lint/Vitest/Playwright。