# 41: 一键启动器与 README 展示升级

**What to build:** 为本地 Web 形态增加跨平台一键启动器（Windows `start.bat`、macOS/Linux `start.sh` / `start.command` 与停止命令）：自动检查 Node 版本、首次安装依赖、补 `.env`、执行迁移、按需构建生产产物、复用已运行的本机服务或后台启动 `next start` 并自动打开浏览器。同步把 README 升级为更易传播的项目主页：真实界面截图/演示动图、产品横幅、徽章、一键启动说明与英文 README。

**Blocked by:** 无（票 40 Electron spike 已完成，用户选择先做一键启动器）

**Status:** 已完成

## 验收标准

- [x] 新增 `scripts/launcher/launch.mjs` 与根入口 `start.bat` / `start.sh` / `start.command` / `stop.bat` / `stop.sh`（以及 `npm run launch` / `npm run stop`）；不改变默认 `npm run dev` / `npm run start` 与任何业务逻辑、schema、API、扩展边界。
- [x] 启动器行为：Node < 24 给出明确中文提示；缺少依赖时自动 `npm install`；缺少 `.env` 时从 `.env.example` 复制且不覆盖已有文件；执行 `node scripts/db/migrate.mjs`；缺少或过期生产构建时自动 `npm run build`；在扩展探测端口 `3000/3100/3001/8080` 上复用已有 Postloom 服务或选首个空闲端口后台启动 `next start -H 127.0.0.1`；等待 `/api/health` 就绪后打开默认浏览器；仅监听 `127.0.0.1`。
- [x] 再次运行会直接复用已运行服务并打开页面；`--stop` 只停止启动器自己记录且健康检查匹配的服务，不误杀非启动器进程；PID/日志放 `.tmp/launcher/`（已忽略）。
- [x] 单元测试覆盖启动器纯逻辑（Node 版本判断、端口复用/选择、构建新鲜度判断）。
- [x] 实测：`--no-open` 首次启动、二次复用、`--stop` 后端口释放且无残留进程；`start.bat` / `start.sh` 语法与路径处理在 Windows 验证。
- [x] README 升级：产品横幅/徽章、真实界面截图与演示动图（放 `docs/assets/`）、亮点/架构/安全边界/一键启动/手动启动、截图说明与英文版 `README.en.md` 互链；不夸大未验证能力（真实页面适配仍标注未实测、不承诺不封号）。
- [x] 文档同步：spec 记录启动器形态、`docs/architecture.md` 或相关说明、`docs/status.md`、票据勾选验收与完成评论。
- [x] 验证门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`；无业务代码改动时 Playwright 说明未重跑或按需运行。

## 技术说明与边界

- 启动器仅用于本地单用户便捷启动，不新增远程访问、不暴露公网、不改变免登录单用户边界；不保存平台密码/Cookie。
- `start.bat` 中 Node 缺失时只打印中文安装提示（Node 24+）并暂停，不静默安装系统软件。
- 服务后台启动并使用生产构建；不启动 Electron；扩展仍在用户日常 Chrome/Edge 加载并自动连接被启动器使用的探测端口。
- README 截图/动图来自开发模式演示空间与临时测试数据库，仅用于展示界面；不将演示数据混入真实数据路径。

## Comments
- 2027-01-02：用户决定采用一键启动器方案，并要求升级 README 视觉与传播力。先记录范围：跨平台启动/停止脚本、复用已有服务与自动构建、真实界面素材和英文 README；不引入 Electron 生产依赖，不改业务/扩展安全边界。
- 2027-01-02：完成实现并验证。新增 `scripts/launcher/launch.mjs`（Node 24+ 检查、缺依赖安装、.env 复制不覆盖、迁移、缺/过期生产构建自动 `npm run build`、探测端口复用或后台启动 `next start -H 127.0.0.1`、等待 `/api/health` 后打开浏览器、`.tmp/launcher/` 状态与日志、`--stop` 只停自己记录且健康匹配的服务）与根入口 `start.bat/stop.bat`（CRLF + UTF-8 中文提示）`start.sh/start.command/stop.sh`，package scripts 新增 `launch`/`stop`；新增 `src/lib/launcher/launcher.test.ts` 6 项单测覆盖版本、端口决策、构建/依赖新鲜度。实测 Windows 11：`node scripts/launcher/launch.mjs --no-open` 首次启动（构建后后台启动 3000，health 200）、二次运行 0.1s 复用、`stop` 后端口无监听；`start.bat --no-open`、`start.sh --no-open` 同样通过。README 重写为产品主页风格：SVG 横幅、徽章、真实界面截图 8 张（`docs/assets/screenshots/`，开发演示空间 + 临时数据库示例数据）、演示 GIF `docs/assets/demo.gif`、社交预览图 `docs/assets/social-preview.png`、一键启动说明、英文 `README.en.md`；文档同步 spec/architecture/status。
