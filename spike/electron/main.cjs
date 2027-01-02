/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const smoke = process.argv.includes("--smoke");
const runtime = process.env.SPIKE_SERVER_RUNTIME || "electron-node";
const port = Number(process.env.SPIKE_PORT || 3100);
const baseUrl = `http://127.0.0.1:${port}`;
const tmpRoot = path.join(root, ".tmp", "electron-spike", `${runtime}-${Date.now()}`);
const dbPath = path.join(tmpRoot, "workbench.db");
const uploadsDir = path.join(tmpRoot, "uploads");

fs.mkdirSync(uploadsDir, { recursive: true });

let server = null;
let serverLog = "";
let win = null;
let stopping = false;
let finished = false;

function startServer() {
  const env = {
    ...process.env,
    DATABASE_PATH: dbPath,
    UPLOAD_DIR: uploadsDir,
    NODE_ENV: "production",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
  };
  let command;
  let args;

  if (runtime === "electron-node") {
    env.ELECTRON_RUN_AS_NODE = "1";
    command = process.execPath;
    args = [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)];
  } else if (runtime === "system-node") {
    delete env.ELECTRON_RUN_AS_NODE;
    command = process.env.NODE_BINARY || "node";
    args = [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)];
  } else {
    throw new Error(`未知 SPIKE_SERVER_RUNTIME: ${runtime}`);
  }

  server = spawn(command, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const append = (chunk) => {
    serverLog += chunk.toString();
  };
  server.stdout.on("data", append);
  server.stderr.on("data", append);
  server.on("exit", (code, signal) => {
    serverLog += `\n[spike] next server exited code=${code} signal=${signal}\n`;
  });
  return server;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server && server.exitCode !== null) {
      throw new Error(`Next 服务提前退出（code=${server.exitCode}）：\n${serverLog.slice(-4000)}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return res;
    } catch {
      // 服务尚未就绪
    }
    await sleep(150);
  }
  throw new Error(`等待 /api/health 超时（${timeoutMs}ms）：\n${serverLog.slice(-4000)}`);
}

async function checkExtensionConnect() {
  const connectRes = await fetch(`${baseUrl}/api/extension/connect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-workbench-extension-client": "1",
      origin: "chrome-extension://postloomspike",
    },
    body: JSON.stringify({ name: "Electron Spike", extensionVersion: "0.0.0-spike" }),
  });
  const connectBody = await connectRes.json();
  const rejectRes = await fetch(`${baseUrl}/api/extension/connect`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-workbench-extension-client": "1",
      origin: "https://evil.example",
    },
    body: JSON.stringify({ name: "Web Page", extensionVersion: "0.0.0" }),
  });
  return {
    connectStatus: connectRes.status,
    tokenPrefix: typeof connectBody.token === "string" ? connectBody.token.slice(0, 5) : null,
    deviceIdPresent: typeof connectBody.deviceId === "string" && connectBody.deviceId.length > 0,
    webOriginStatus: rejectRes.status,
  };
}

function processMemoryMb(pid) {
  try {
    const out = execFileSync(
      "powershell",
      ["-NoProfile", "-Command", `(Get-Process -Id ${pid} -ErrorAction SilentlyContinue).WorkingSet64`],
      { encoding: "utf8", timeout: 5000 },
    ).trim();
    const bytes = Number(out);
    return Number.isFinite(bytes) && bytes > 0 ? Math.round((bytes / 1024 / 1024) * 10) / 10 : null;
  } catch {
    return null;
  }
}

function electronMemoryMb() {
  try {
    const metrics = app.getAppMetrics();
    const kb = metrics.reduce((sum, item) => sum + (item.memory?.workingSetSize || 0), 0);
    return Math.round((kb / 1024) * 10) / 10;
  } catch {
    return null;
  }
}

function waitForServerExit(timeoutMs) {
  return new Promise((resolve) => {
    if (!server || server.exitCode !== null) return resolve(true);
    const timer = setTimeout(() => resolve(false), timeoutMs);
    server.once("exit", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

async function stopServer() {
  if (stopping) return;
  stopping = true;
  if (!server || server.exitCode !== null) return;
  server.kill();
  const exited = await waitForServerExit(2500);
  if (!exited && server.pid) {
    try {
      execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // 已退出
    }
    await waitForServerExit(1500);
  }
}

async function portReachable() {
  try {
    await fetch(`${baseUrl}/api/health`);
    return true;
  } catch {
    return false;
  }
}

async function runSmoke(metrics) {
  const result = { runtime, port, metrics };
  try {
    const healthRes = await waitForHealth(45000);
    metrics.healthMsFromSpawn = Math.round(Date.now() - metrics.spawnAt);
    result.healthStatus = healthRes.status;
    metrics.electronMemoryMbAtHealth = electronMemoryMb();
    metrics.serverMemoryMbAtHealth = processMemoryMb(server.pid);

    result.extension = await checkExtensionConnect();

    win = new BrowserWindow({
      width: 1280,
      height: 860,
      show: !smoke,
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    const loadStart = Date.now();
    await win.loadURL(`${baseUrl}/`);
    metrics.windowLoadMs = Date.now() - loadStart;
    const title = await win.webContents.executeJavaScript("document.title");
    const text = await win.webContents.executeJavaScript("document.body.innerText.slice(0, 500)");
    result.window = {
      title,
      bodyTextSample: text.replace(/\s+/g, " ").slice(0, 160),
      loadedUrl: win.webContents.getURL(),
    };
    const shotPath = path.join(tmpRoot, "home.png");
    const image = await win.webContents.capturePage();
    fs.writeFileSync(shotPath, image.toPNG());
    result.screenshot = path.relative(root, shotPath);
    metrics.electronMemoryMbAfterLoad = electronMemoryMb();
    metrics.serverMemoryMbAfterLoad = processMemoryMb(server.pid);
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
    result.serverLogTail = serverLog.slice(-2500);
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
    await stopServer();
    metrics.stopAt = Date.now();
    result.portClosedAfterExit = !(await portReachable());
    result.passed =
      !result.error &&
      result.healthStatus === 200 &&
      result.extension?.connectStatus === 200 &&
      result.extension?.tokenPrefix === "wbex_" &&
      result.extension?.deviceIdPresent === true &&
      result.extension?.webOriginStatus === 403 &&
      result.window?.title?.includes("创作工作台") &&
      result.portClosedAfterExit === true;
    result.metrics = { ...metrics, totalMs: metrics.stopAt - metrics.spawnAt };
    const resultPath = path.join(tmpRoot, "result.json");
    fs.writeFileSync(resultPath, JSON.stringify(result, null, 2));
    console.log(`SPIKE_RESULT ${JSON.stringify(result)}`);
    app.exit(result.passed ? 0 : 1);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.whenReady().then(async () => {
    const metrics = { spawnAt: Date.now() };
    const args = process.argv.slice(1);
    const smokeFlag = smoke || args.includes("--smoke") || args.includes("--verify");
    try {
      startServer();
      if (smokeFlag) {
        await runSmoke(metrics);
      } else {
        await waitForHealth(45000);
        metrics.healthMsFromSpawn = Math.round(Date.now() - metrics.spawnAt);
        win = new BrowserWindow({
          width: 1280,
          height: 860,
          autoHideMenuBar: true,
          webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
        });
        await win.loadURL(`${baseUrl}/`);
        win.on("closed", () => {
          win = null;
        });
      }
    } catch (error) {
      console.error(error);
      await stopServer();
      app.exit(1);
    }
  });
}

app.on("window-all-closed", async () => {
  await stopServer();
  app.quit();
});

app.on("before-quit", (event) => {
  if (finished) return;
  if (!stopping && server && server.exitCode === null) {
    event.preventDefault();
    stopServer().finally(() => {
      finished = true;
      app.quit();
    });
  }
});

process.on("exit", () => {
  if (server && server.exitCode === null) {
    try {
      server.kill();
    } catch {
      // ignore
    }
  }
});
