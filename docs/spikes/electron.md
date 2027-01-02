# Electron 桌面壳技术验证 spike（票 40）

日期：2027-01-02
环境：Windows 11 x64、Node v24.21.0、Next.js 16.5.3、Electron 45.8.3（win32-x64）、`better-sqlite3` 13.2.0
代码：`spike/electron/`（独立目录与依赖，未加入根 `package.json`，未进入 Next 构建/生产包）

## 结论

**技术可行，没有发现阻塞项；但不建议现在就默认切到 Electron。**

Electron 壳可以自动拉起现有 Next.js 生产服务、打开工作台窗口、使用独立 SQLite 数据库并完成迁移、暴露现有扩展自动连接接口，退出时也能清理子进程和端口。主要成本在体积/内存、跨平台打包签名与后续维护，而不是功能打通。

## 做了什么

最小 Electron 主进程 `spike/electron/main.cjs`：

1. 选择空闲探测端口（spike 固定 `127.0.0.1:3100`，属于扩展自动探测端口之一），在 `.tmp/electron-spike/` 创建临时 `DATABASE_PATH` 与 `UPLOAD_DIR`。
2. 自动启动 Next.js 生产服务（`next start -H 127.0.0.1 -p 3100`），轮询 `/api/health` 等待就绪。
3. 创建 `BrowserWindow`（`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`）加载工作台首页（实际跳转到 `/data`）。
4. 调用扩展自动连接接口，验证真实扩展链路仍然成立。
5. 截图、采集内存/耗时指标，然后销毁窗口、终止服务进程、检查端口释放。

对比了两种服务启动方式：

- `electron-node`：用 Electron 自带运行时（`ELECTRON_RUN_AS_NODE=1`）运行 Next 服务，不需要额外 Node。
- `system-node`：启动独立系统 `node` 运行 Next 服务，模拟后续打包独立 Node sidecar。

运行命令（在仓库根目录）：

```bash
npm run build
SPIKE_SERVER_RUNTIME=electron-node ./spike/electron/node_modules/electron/dist/electron.exe spike/electron --smoke
SPIKE_SERVER_RUNTIME=system-node ./spike/electron/node_modules/electron/dist/electron.exe spike/electron --smoke
```

> 首次安装 Electron 时若默认下载失败，可设置 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/` 后运行 `node spike/electron/node_modules/electron/install.js`。spike 结果文件与截图在 `.tmp/electron-spike/`（已忽略）。

## 实测结果

两次 smoke 均 `passed: true`，且每次使用全新的临时数据库：

| 指标 | electron-node | system-node |
| --- | --- | --- |
| `/api/health` 就绪（从 spawn 起） | 970 ms | 1044 ms |
| 窗口加载完成 | 186 ms | 213 ms |
| 启动到退出全程（含校验与清理） | 1943 ms | 2067 ms |
| Electron 服务就绪时内存（工作集合计） | 188.2 MB | 188.2 MB |
| Electron 页面加载后内存（工作集合计） | 355.2 MB | 348.2 MB |
| Next 服务进程内存（页面加载后） | 123.2 MB | 142.1 MB |
| 两者合计（页面加载后） | 约 478 MB | 约 490 MB |
| 扩展自动连接 `POST /api/extension/connect` | 200，返回 `wbex_` 令牌与 deviceId | 相同 |
| 网页 Origin（`https://evil.example`）连接 | 403 | 403 |
| 临时 SQLite 迁移/表数量 | 48 张表，设备记录 1 条 | 相同 |
| 退出后服务端口释放 | 是 | 是 |
| 残留 Electron/Next 进程 | 无 | 无 |

窗口验证：标题为「数据 · 创作工作台」，URL 为 `http://127.0.0.1:3100/data`，页面渲染出侧栏、数据大屏空态与助手按钮（截图见 `.tmp/electron-spike/.../home.png`）。

### 原生模块兼容性

虽然 Electron 45 的 ABI 为 150、系统 Node 24 的 ABI 为 137，但 `better-sqlite3` 13.2.0 的预编译产物在 `ELECTRON_RUN_AS_NODE=1` 下实测可以正常加载、迁移和读写（该版本预编译包不绑定旧式 Node ABI）。因此本次 spike 无需 `@electron/rebuild`。这是版本相关结果，后续升级 Electron 或 `better-sqlite3` 时必须重测。

### 体积

- Electron 45.8.3 win32-x64 运行时：下载压缩包 152 MB，解压后 `node_modules/electron/dist` 360 MB（其中 `electron.exe` 251 MB）。
- 本次未做正式 installer 打包；按 Electron 压缩运行时 + Next standalone 服务产物估算，**压缩安装包大致 180–300 MB 级别**，解压占用约 450–600 MB 级别（需下一阶段用 electron-builder 实测确认）。
- 另注意 `npm run build` 已出现 Next/Turbopack 动态文件追踪警告（`src/lib/assets/storage.ts`、`src/lib/skills/service.ts`）；改 standalone 打包时需要收紧追踪路径，否则可能把整个项目带进产物。

## 未验证 / 风险

- 只验证了 Windows 11 x64，从仓库 + 完整 `node_modules` 启动 Next；未验证 macOS/Linux，也未验证 asar 打包后的资源路径。
- 未验证正式安装器、应用签名/SmartScreen、macOS notarization、自动更新与卸载。
- 未验证 Next standalone 产物与 `public/`、`.next/static`、`drizzle/`、`skills/` 的打包路径；生产实现需要显式设计资源布局。
- 未内嵌 MV3 扩展：发布仍由用户日常 Chrome/Edge 中安装的扩展完成，Electron 只承载工作台界面；本次确认现有 `POST /api/extension/connect` 在 Electron 托管的 `127.0.0.1:3100` 上可直接工作。
- 生产壳还需补：单实例锁（spike 已有 `requestSingleInstanceLock` 初步保护）、端口冲突回退到 3000/3001/8080、外部导航拦截、CSP、崩溃恢复/孤儿进程兜底、退出时等待服务优雅关闭。
- 内存实测约 480–500 MB（Electron + Next 服务），明显高于浏览器标签页 + 用启动器拉起的本地服务。

## 建议

1. 若目标只是「每次双击就能用、不手动开服务」：**优先做一键启动器 + 桌面快捷方式/PWA**，成本低且资源占用更小。
2. 若确定要做正式桌面产品：Electron 路线可行，建议 Windows 优先，Next 服务打包为 standalone/sidecar，数据放用户目录（如 `%APPDATA%/Postloom/data`），扩展继续留在普通浏览器；先做最小可安装包，再加签名/自动更新/跨平台。
3. 在做正式 Electron 封装前，先把 500 MB 级内存和 ~200–300 MB 安装包是否可接受与用户确认。
