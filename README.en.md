<div align="center">
  <img src="docs/assets/postloom-banner.svg" alt="Postloom — local-first self-media creation workbench" width="100%">
</div>

<h1 align="center">Postloom</h1>

<p align="center">
  <strong>Local-first, open-source workbench for self-media creators</strong><br>
  One local pipeline for writing, multi-platform adaptation, checks, scheduling, publishing, analytics and review.
</p>

<p align="center">
  <a href="https://github.com/kun654/postloom/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/kun654/postloom/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-2c6a45.svg"></a>
  <a href="https://github.com/kun654/postloom/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/kun654/postloom?style=flat&color=d6472b"></a>
  <img alt="Node.js 24+" src="https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-161512?logo=next.js&logoColor=white">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white">
  <img alt="Chrome / Edge MV3" src="https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3-4285F4?logo=googlechrome&logoColor=white">
</p>

<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="#preview">Preview</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#browser-extension-publishing">Extension</a> ·
  <a href="#architecture">Architecture</a>
</p>

---

Postloom is an MIT-licensed, free, single-user local creator workbench with no login, built for creators publishing across **Xiaohongshu, WeChat Official Accounts, Douyin and WeChat Channels**.

Your drafts, media and account sessions stay on your machine: data lives in local SQLite, and platform logins stay in your own browser. **It works fully without AI**; when you want an assistant, plug in your own model and optional Agent Worker.

> If Postloom saves you a few copy-pastes, consider giving it a **Star** or sharing it with another creator.

## Preview

<p align="center">
  <img src="docs/assets/demo.gif" alt="Postloom UI demo: dashboard, content workspace, calendar, extension settings, trends and comments" width="100%">
  <br>
  <sub>Real UI capture (development demo space + temporary sample data)</sub>
</p>

| Dashboard | Content workspace |
| --- | --- |
| <img src="docs/assets/screenshots/data-dashboard.png" alt="Cross-platform dashboard"> | <img src="docs/assets/screenshots/workspace.png" alt="Content workspace"> |
| **Platform performance** | **Publishing calendar** |
| <img src="docs/assets/screenshots/data-platforms.png" alt="Platform cards"> | <img src="docs/assets/screenshots/calendar.png" alt="Publishing calendar"> |
| **Project detail** | **Extension settings** |
| <img src="docs/assets/screenshots/project.png" alt="Project detail"> | <img src="docs/assets/screenshots/settings-extension.png" alt="Browser extension settings"> |

## Why Postloom

- **Write once, adapt to four platforms**: generate platform-specific versions from one master draft, run platform-format and compliance checks, then package for publishing.
- **Publishing without giving away accounts**: a zero-build MV3 browser extension auto-connects to your local workbench — no pairing code. It uses your browser's own logged-in sessions to open the official publishing pages, upload media and fill fields. Default mode fills the form and stops before publishing; auto-click publish only happens when you explicitly choose it or enable scheduled auto-publish.
- **Own your data**: local SQLite, local media folder, browser extension / local connector, cross-platform traffic summaries, comment insights, weekly reports and per-post reviews; export, backup and clear data on your machine.
- **Optional AI, never required**: use the manual workflow without a model key. With a model, the assistant can read/write projects, draft platform versions, inspect traffic and comments, generate reviews and reports. Write actions follow approval modes; external writes only create pending tasks.

## Quick start

Requirements: **Node.js 24+** and a desktop Chrome or Edge (needed for the browser extension / local connector).

### One-click launcher

```bash
git clone https://github.com/kun654/postloom.git
cd postloom
```

- **Windows**: double-click `start.bat` (double-click `stop.bat` to stop).
- **macOS / Linux**: `chmod +x start.sh start.command && ./start.sh` (then `start.command` can be launched from Finder; `./stop.sh` stops it).
- Or run `npm run launch` / `npm run stop`.

The launcher checks Node 24+, installs dependencies on first run, creates `.env` from `.env.example` without overwriting it, runs database migrations, builds the production bundle when missing or stale, starts the local server in the background on `127.0.0.1` (reusing an existing Postloom service on ports `3000/3100/3001/8080`), then opens your browser when `/api/health` is ready.

### Manual setup

```bash
git clone https://github.com/kun654/postloom.git
cd postloom
npm install
cp .env.example .env      # optional: DATABASE_PATH / UPLOAD_DIR / model settings
npm run db:migrate
npm run dev               # open http://127.0.0.1:3000
```

The server binds to `127.0.0.1` by default with no login. **Do not expose it directly to the public internet**; use a VPN or an authenticated reverse proxy if remote access is needed.

### Install the browser extension

1. Keep the workbench running.
2. Open `chrome://extensions` or `edge://extensions` and enable Developer mode.
3. Click **Load unpacked** and choose the `extension/` folder from the repo.
4. No pairing code or configuration is required: the extension auto-discovers the local workbench. You can also open the extension popup and click **连接工作台** to reconnect.
5. Open the extension popup, sign in to your platform accounts in your browser, then choose **填好待确认** (fill only) or **自动发布** (auto publish) from the project page.

### Optional processes

```bash
npm run worker            # optional Agent Worker
npm run connector         # optional local Playwright connector: read-only sync + publish prefill
docker compose up --build -d
```

## Browser extension publishing

| Platform | Media | Default mode | Auto publish | Adapter status |
| --- | --- | --- | --- | --- |
| Xiaohongshu | Image / Video | Fill and confirm | Supported | Real page not yet verified |
| Douyin | Image / Video | Fill and confirm | Supported | Real page not yet verified |
| WeChat Channels | Video only | Fill and confirm | Supported | Real page not yet verified |
| WeChat Official Accounts | Article (title/body only) | Fill and confirm | **Fill only**, never auto-submit | Real page not yet verified |

- Default mode stops before publishing; auto-click requires explicit user choice or scheduled auto-publish enabled by the user. WeChat Official Accounts never auto-submit.
- One active job per project + platform; failures can be retried; uncertain submissions become `submission_unknown` and are never auto-retried — verify and confirm manually.
- Revoking a device in Settings disconnects it; the extension will not auto-reconnect until you explicitly click reconnect in the extension popup.
- See [`docs/extension.md`](docs/extension.md) for details and limitations.

## Architecture

- **Web**: Next.js 16 (App Router, Server Actions, Route Handlers) + React 19 + TypeScript + Tailwind CSS 4.
- **Storage**: SQLite (`better-sqlite3`) + Drizzle ORM migrations; uploaded media in a local folder.
- **Browser extension**: dependency-free Manifest V3 extension in vanilla JavaScript; long-polls the local loopback API using your own browser session.
- **Local connector**: separate Node process + Playwright driving a visible system Edge/Chrome window (never headless), read-only sync and prefill only.
- **Optional Agent**: `@earendil-works/pi-ai` / `pi-agent-core` + independent Worker; approvals, leases, events and cost ledger in SQLite.
- **Desktop launcher**: cross-platform start/stop scripts; an Electron spike was evaluated and documented in [`docs/spikes/electron.md`](docs/spikes/electron.md) (not a production dependency).
- **Tests**: Vitest + Playwright E2E (with fake connector and fake extension HTTP client; no network / real platforms) + offline Golden Cases eval.

```mermaid
flowchart LR
  Browser[Browser] --> Web[Next.js Web]
  Extension[Browser extension] -->|auto-connect / poll jobs / report results| Web
  Extension -->|user's logged-in session| Platforms[Official platform pages]
  Connector[Local connector] -->|read-only sync / prefill| Web
  Connector --> SystemBrowser[System browser profile]
  Web --> DB[(SQLite + local uploads)]
  Worker[Agent Worker] -->|leases / events / approvals| DB
  Worker --> AI[pi-ai model · BYOK]
```

## Safety boundaries

- No CAPTCHA / risk-control bypass, no fingerprint spoofing or proxies, no headless/cloud browser, no bulk likes/comments/follows/DMs.
- No platform passwords or cookies stored in the workbench: logins stay in your browser; extension tokens are stored as SHA-256 hashes and can be revoked anytime.
- Fill-only by default; auto-publish only on explicit choice or scheduled opt-in; uncertain submissions are never auto-retried.
- The Agent never clicks platform publish buttons; external MCP writes only create pending tasks requiring manual confirmation.
- Real platform page adapters are configuration-first initial implementations (`verifiedAt: null`, marked as unverified in the UI). Verify with **fill and confirm** on real pages first; pages may change and platforms may restrict third-party automation. No guarantee against account restrictions.

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/extension.md`](docs/extension.md) | Extension install / auto-connect / privacy / API / adapter maintenance |
| [`docs/connector.md`](docs/connector.md) | Local connector setup, read-only sync, publish prefill |
| [`docs/architecture.md`](docs/architecture.md) | Architecture, routes, modules, Agent runtime, memory/skills/MCP/observability |
| [`docs/status.md`](docs/status.md) | Feature status, recent verification and known limits |
| [`docs/design-system.md`](docs/design-system.md) | Visual tokens and motion conventions |
| [`docs/spikes/electron.md`](docs/spikes/electron.md) | Electron technical spike report |

## License

[MIT](LICENSE) © 2026 kun654
