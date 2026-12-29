import { createWorkerOwner, runWorkerOnce } from "@/lib/agent/worker";
import { loadAgentConfig } from "@/lib/agent/config";
import {
  removeWorkerHeartbeat,
  touchWorkerHeartbeat,
} from "@/lib/agent/worker-heartbeat";
import { generateObject, getModelRuntime, ModelConfigError, type ModelRuntime } from "@/lib/ai";
import { closeDatabase, getDb } from "@/lib/db";
import {
  autoMemoryExtractionSchema,
  runAutoMemoryExtraction,
  type AutoMemoryExtractionModel,
} from "@/lib/memory/auto-extract";

function loadEnvFile(): void {
  try {
    process.loadEnvFile();
  } catch {
    // .env 不存在时使用当前进程环境变量。
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}

async function main(): Promise<void> {
  loadEnvFile();
  let runtime: ModelRuntime;
  try {
    runtime = getModelRuntime();
  } catch (error) {
    if (error instanceof ModelConfigError) {
      console.error(`模型配置错误：${error.message}`);
    } else {
      console.error("模型运行初始化失败，Worker 退出。");
    }
    process.exit(1);
  }

  const config = loadAgentConfig();
  const owner = createWorkerOwner();
  const shutdown = new AbortController();
  let stopping = false;
  const requestStop = (signalName: string): void => {
    if (stopping) return;
    stopping = true;
    console.log(`[agent-worker] 收到 ${signalName}，准备优雅退出。`);
    shutdown.abort();
  };
  process.on("SIGTERM", () => requestStop("SIGTERM"));
  process.on("SIGINT", () => requestStop("SIGINT"));

  const db = await getDb();
  touchWorkerHeartbeat(db, owner);
  console.log(`[agent-worker] 已启动（owner=${owner}，轮询间隔 ${config.pollMs} ms）。`);
  try {
    while (!stopping) {
      touchWorkerHeartbeat(db, owner);
      const outcome = await runWorkerOnce({
        db,
        runtime,
        config,
        owner,
        shutdownSignal: shutdown.signal,
        onHeartbeat: (now) => touchWorkerHeartbeat(db, owner, now),
      });
      if (outcome.kind === "idle") {
        await sleep(config.pollMs, shutdown.signal);
        continue;
      }
      if (outcome.kind === "completed") {
        console.log(`[agent-worker] 运行 ${outcome.runId} 已完成。`);
        const extractModel: AutoMemoryExtractionModel = async ({ systemPrompt, prompt }) => {
          const result = await generateObject({
            schema: autoMemoryExtractionSchema,
            system: systemPrompt,
            prompt,
            runtime,
            timeoutMs: 20_000,
            temperature: 0,
          });
          return {
            output: result.object,
            provider: result.provider,
            model: result.model,
            usage: {
              inputTokens: result.usage.inputTokens,
              outputTokens: result.usage.outputTokens,
              costMicros: Math.round(result.usage.costUsd * 1_000_000),
            },
          };
        };
        try {
          const extraction = await runAutoMemoryExtraction({
            db,
            runId: outcome.runId,
            extractModel,
          });
          if (extraction.status !== "skipped") {
            console.log(
              `[agent-worker] 运行 ${outcome.runId} 记忆抽取：${extraction.status}（写入 ${extraction.writtenIds.length} 条）。`,
            );
          }
        } catch {
          console.warn(`[agent-worker] 运行 ${outcome.runId} 记忆抽取发生内部错误，已忽略。`);
        }
      } else if (outcome.kind === "waiting_approval") {
        console.log(`[agent-worker] 运行 ${outcome.runId} 正在等待审批。`);
      } else if (outcome.kind === "failed") {
        console.log(`[agent-worker] 运行 ${outcome.runId} 失败（${outcome.errorKind}）。`);
      } else if (outcome.kind === "requeued") {
        console.log(`[agent-worker] 运行 ${outcome.runId} 已释放租约并重新入队。`);
      } else if (outcome.kind === "lease_lost") {
        console.warn(`[agent-worker] 运行 ${outcome.runId} 租约丢失，已放弃。`);
      }
    }
  } finally {
    try {
      removeWorkerHeartbeat(db, owner);
    } catch {
      // 数据库已关闭或不可用时忽略心跳清理失败。
    }
    await closeDatabase();
  }
}

void main();
