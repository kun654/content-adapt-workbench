# 40: Electron 桌面壳技术验证 spike

**What to build:** 只做技术验证（spike），不改变产品默认形态、不引入 Electron 为生产依赖、不打包正式安装器：用 Electron 壳启动并托管现有 Postloom 本地 Next.js 服务，验证窗口加载、SQLite/迁移、扩展自动连接接口、退出清理，并记录启动耗时、内存/体积与原生模块（`better-sqlite3`）兼容性结论，最终给出是否进入正式 Electron 封装的建议。

**Blocked by:** 无（票 01–39 已完成，本票 2027-01-02 由用户要求立项）

**Status:** 已完成

## 验收标准

- [x] Electron 壳能自动启动 Next.js 生产服务并等待 `/api/health` 就绪，窗口加载工作台首页；spike 脚本可重复运行。
- [x] 启动的本地服务能连接临时 SQLite 数据库并完成迁移/读取（验证 `DATABASE_PATH`、`UPLOAD_DIR` 生效）。
- [x] 验证浏览器扩展自动连接接口可从 Electron 托管服务访问：携带 `X-Workbench-Extension-Client: 1` + `chrome-extension://` Origin 返回 `wbex_` 令牌，网页 Origin 被拒绝；不要求把 MV3 扩展塞进 Electron。
- [x] 关闭窗口/退出应用后 Next 子进程与端口被清理，无孤儿进程。
- [x] 记录 `ELECTRON_RUN_AS_NODE` 与独立 Node 进程两种服务启动方式的 `better-sqlite3` 兼容性、启动耗时、进程内存估算与最小打包体积估算。
- [x] 输出验证报告 `docs/spikes/electron.md`：做了什么、实测数据、限制、是否推荐正式做 Electron 及建议路线；不修改现有业务逻辑、schema、API、扩展或默认启动方式。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、受影响测试通过（spike 目录不进入 Next 构建/生产包）。

## 技术说明与边界

- Spike 代码放在独立目录 `spike/electron/`，依赖独立安装，不加入根 `package.json` 生产依赖。
- Electron 窗口只显示现有工作台页面（指向 `http://127.0.0.1:<port>`）；发布仍由用户日常 Chrome/Edge 的 MV3 扩展完成。
- 不验证/不承诺：Electron 内嵌 MV3 扩展、平台登录、正式安装包签名/公证、自动更新、三端发布流水线。
- 安全边界不变：不做桌面客户端托管平台账号、不保存 Cookie/密码、不做风控绕过；localhost 绑定与扩展接口校验保持原样。

## Comments
- 2027-01-02：用户选择先做 Electron 技术验证 spike。先记录范围与验证标准：以最小 Electron 壳自动拉起现有 Next 服务 + 临时 SQLite，验证窗口、扩展自动连接、退出清理和原生模块/体积成本，不纳入生产依赖与正式打包；结果写入 `docs/spikes/electron.md`。
- 2027-01-02：完成 spike 并实测通过（Windows 11 x64，Electron 45.8.3 + Next.js 16.5.3 + better-sqlite3 13.2.0）。`electron-node` 与 `system-node` 两种方式均：970–1044ms `/api/health` 就绪、186–213ms 窗口加载、临时 SQLite 自动迁移 48 张表、扩展自动连接 200 返回 `wbex_`（网页 Origin 403）、退出后端口释放且无残留进程；Electron 页面加载后内存约 350MB + Next 服务约 123–142MB，Electron 运行时压缩包 152MB / 解压 360MB。未做正式安装器/standalone 打包/签名/跨平台验证。报告见 `docs/spikes/electron.md`；不改变生产依赖与默认形态。
