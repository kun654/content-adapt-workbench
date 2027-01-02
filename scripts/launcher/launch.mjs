import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DEFAULT_PORTS = [3000, 3100, 3001, 8080];
export const MIN_NODE_MAJOR = 24;
const HEALTH_TIMEOUT_MS = 45_000;

export function parseNodeMajor(version = process.versions.node) {
  const match = /^v?(\d+)/.exec(String(version).trim());
  return match ? Number(match[1]) : 0;
}

export function isNodeVersionSupported(version = process.versions.node) {
  return parseNodeMajor(version) >= MIN_NODE_MAJOR;
}

export function decidePort(healthyPorts, listeningPorts, ports = DEFAULT_PORTS) {
  const healthy = ports.find((port) => healthyPorts.includes(port));
  if (healthy !== undefined) return { mode: "reuse", port: healthy };
  const free = ports.find((port) => !listeningPorts.includes(port));
  return free !== undefined ? { mode: "start", port: free } : { mode: "none", port: null };
}

export function isPortListening(port, host = "127.0.0.1", timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

export async function probePostloomHealth(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1200),
    });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.status === "ok" && payload?.database === "ok";
  } catch {
    return false;
  }
}

export function collectNewestMtimeMs(targets) {
  let newest = 0;
  const visit = (target) => {
    if (!fs.existsSync(target)) return;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) visit(path.join(target, entry));
    } else if (stat.mtimeMs > newest) {
      newest = stat.mtimeMs;
    }
  };
  for (const target of targets) visit(target);
  return newest;
}

export function buildInputs(root) {
  return [
    path.join(root, "src"),
    path.join(root, "public"),
    path.join(root, "drizzle"),
    path.join(root, "skills"),
    path.join(root, "next.config.ts"),
    path.join(root, "package.json"),
    path.join(root, "package-lock.json"),
    path.join(root, "tsconfig.json"),
  ];
}

export function isBuildFresh(root, buildIdPath = path.join(root, ".next", "BUILD_ID")) {
  if (!fs.existsSync(buildIdPath)) return false;
  const buildTime = fs.statSync(buildIdPath).mtimeMs;
  return collectNewestMtimeMs(buildInputs(root)) <= buildTime;
}

export function isDependencyInstallRequired(root) {
  if (!fs.existsSync(path.join(root, "node_modules", "next", "package.json"))) {
    return true;
  }
  const marker = path.join(root, "node_modules", ".package-lock.json");
  if (!fs.existsSync(marker)) return true;
  const markerTime = fs.statSync(marker).mtimeMs;
  const manifests = [path.join(root, "package.json"), path.join(root, "package-lock.json")];
  return collectNewestMtimeMs(manifests) > markerTime;
}

function launcherPaths(root) {
  const dir = path.join(root, ".tmp", "launcher");
  return {
    dir,
    state: path.join(dir, "server.json"),
    log: path.join(dir, "server.log"),
  };
}

function readState(root) {
  try {
    return JSON.parse(fs.readFileSync(launcherPaths(root).state, "utf8"));
  } catch {
    return null;
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function runNpm(root, args) {
  const options = { cwd: root, env: process.env, stdio: "inherit" };
  const result =
    process.platform === "win32"
      ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `npm ${args.join(" ")}`], options)
      : spawnSync("npm", args, options);
  return result.status === 0;
}

function loadEnvFile(root) {
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return;
  try {
    process.loadEnvFile(envPath);
  } catch (error) {
    console.warn(`读取 .env 失败，将使用系统环境变量：${error.message}`);
  }
}

function openBrowser(url) {
  if (process.env.POSTLOOM_LAUNCHER_NO_OPEN === "1") return;
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
    console.log(`未能自动打开浏览器，请手动访问：${url}`);
  }
}

async function waitForHealth(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await probePostloomHealth(port)) return true;
    await sleep(250);
  }
  return false;
}

function tailLog(logPath, lines = 20) {
  try {
    return fs.readFileSync(logPath, "utf8").trimEnd().split(/\r?\n/).slice(-lines).join("\n");
  } catch {
    return "";
  }
}

export async function stopLauncherService(root) {
  const paths = launcherPaths(root);
  const state = readState(root);
  if (!state?.pid || !state?.port) {
    console.log("没有由一键启动器启动的服务记录。");
    return 0;
  }
  const healthy = await probePostloomHealth(state.port);
  const listening = await isPortListening(state.port);
  if (!isProcessAlive(state.pid) || (!healthy && !listening)) {
    fs.rmSync(paths.state, { force: true });
    console.log("启动器记录的服务已不在运行，已清理记录。");
    return 0;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(state.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try {
      process.kill(state.pid, "SIGTERM");
    } catch {
      // 进程可能已经退出
    }
  }
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (!isProcessAlive(state.pid) || !(await probePostloomHealth(state.port))) break;
    await sleep(200);
  }
  if (process.platform !== "win32" && isProcessAlive(state.pid)) {
    try {
      process.kill(state.pid, "SIGKILL");
    } catch {
      // ignore
    }
  }
  fs.rmSync(paths.state, { force: true });
  console.log(`已停止 Postloom 本地服务（端口 ${state.port}）。`);
  return 0;
}

function fail(message) {
  console.error(message);
  return 1;
}

export async function launch(root, options = {}) {
  if (!isNodeVersionSupported()) {
    return fail(`需要 Node.js ${MIN_NODE_MAJOR}+，当前为 ${process.version}。请前往 https://nodejs.org/ 安装后重试。`);
  }

  const healthyPorts = [];
  const listeningPorts = [];
  for (const port of DEFAULT_PORTS) {
    const healthy = await probePostloomHealth(port);
    if (healthy) {
      healthyPorts.push(port);
    } else if (await isPortListening(port)) {
      listeningPorts.push(port);
    }
  }

  const decision = decidePort(healthyPorts, listeningPorts);
  if (decision.mode === "reuse") {
    const url = `http://127.0.0.1:${decision.port}`;
    console.log(`检测到 Postloom 已在运行：${url}`);
    if (!options.noOpen) openBrowser(url);
    return 0;
  }
  if (decision.mode === "none") {
    return fail(
      `端口 ${DEFAULT_PORTS.join(" / ")} 均被占用且不是 Postloom 服务。请先关闭占用程序或停止旧的 Postloom 服务后重试。`,
    );
  }

  const envExample = path.join(root, ".env.example");
  const envFile = path.join(root, ".env");
  if (!fs.existsSync(envFile) && fs.existsSync(envExample)) {
    fs.copyFileSync(envExample, envFile);
    console.log("已从 .env.example 创建 .env（可按需修改配置）。");
  }
  loadEnvFile(root);

  if (isDependencyInstallRequired(root)) {
    console.log("首次启动：正在安装依赖（npm install）...");
    if (!runNpm(root, ["install", "--no-audit", "--no-fund"])) {
      return fail("依赖安装失败，请检查网络或 npm 配置后重试。");
    }
  }

  console.log("正在检查/应用数据库迁移...");
  const migrate = spawnSync(process.execPath, [path.join(root, "scripts", "db", "migrate.mjs")], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  if (migrate.status !== 0) {
    return fail("数据库迁移失败，请查看上方错误信息。");
  }

  if (!isBuildFresh(root)) {
    console.log("首次启动或检测到代码更新：正在构建生产版本（约 30–60 秒）...");
    if (!runNpm(root, ["run", "build"])) {
      return fail("生产构建失败，请查看上方错误信息。");
    }
  }

  const paths = launcherPaths(root);
  fs.mkdirSync(paths.dir, { recursive: true });
  fs.writeFileSync(paths.log, "");
  const logFd = fs.openSync(paths.log, "a");
  const port = decision.port;
  const url = `http://127.0.0.1:${port}`;
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(
    process.execPath,
    [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: root,
      env: { ...process.env, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(port) },
      detached: true,
      windowsHide: true,
      stdio: ["ignore", logFd, logFd],
    },
  );
  child.unref();
  fs.closeSync(logFd);
  fs.writeFileSync(
    paths.state,
    JSON.stringify({ pid: child.pid, port, url, startedAt: new Date().toISOString() }, null, 2),
  );

  console.log(`正在后台启动 Postloom：${url}`);
  const ready = await waitForHealth(port, HEALTH_TIMEOUT_MS);
  if (!ready) {
    const log = tailLog(paths.log);
    try {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        process.kill(child.pid, "SIGTERM");
      }
    } catch {
      // ignore
    }
    fs.rmSync(paths.state, { force: true });
    return fail(`服务启动超时（端口 ${port}）。\n日志：${paths.log}\n${log}`);
  }

  console.log(`Postloom 已启动：${url}`);
  console.log(`后台日志：${paths.log}；停止服务：npm run stop`);
  if (!options.noOpen) openBrowser(url);
  return 0;
}

async function main() {
  const args = process.argv.slice(2);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  if (args.includes("--stop")) {
    const code = await stopLauncherService(root);
    process.exitCode = code;
    return;
  }
  const code = await launch(root, { noOpen: args.includes("--no-open") || process.env.POSTLOOM_LAUNCHER_NO_OPEN === "1" });
  process.exitCode = code;
}

const isDirectRun =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  await main();
}
