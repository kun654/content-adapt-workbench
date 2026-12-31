import fs from "node:fs";
import { createWorkerOwner, runWorkerOnce } from "@/lib/agent/worker";
import { loadAgentConfig } from "@/lib/agent/config";
import {
  removeWorkerHeartbeat,
  touchWorkerHeartbeat,
} from "@/lib/agent/worker-heartbeat";
import { generateObject, getModelRuntime, ModelConfigError, type ModelRuntime } from "@/lib/ai";
import { closeDatabase, getDb, type Database } from "@/lib/db";
import { resolveDatabasePath } from "@/lib/db/config";
import { getEffectiveModelRuntime } from "@/lib/settings/model-settings";
import {
  createJsonLogger,
  createTraceRuntime,
  sensitiveEnvValues,
} from "@/lib/observability";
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
  let openedDb: Database | null = null;
  try {
    // 数据库里保存过模型配置时优先使用；未创建数据库/未保存时保持环境变量行为。
    if (fs.existsSync(resolveDatabasePath())) {
      openedDb = await getDb();
      runtime = getEffectiveModelRuntime(openedDb, process.env);
    } else {
      runtime = getModelRuntime();
    }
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
  const log = createJsonLogger({ secrets: sensitiveEnvValues(process.env) });
  const trace = createTraceRuntime(process.env, { logger: log });
  const shutdown = new AbortController();
  let stopping = false;
  const requestStop = (signalName: string): void => {
    if (stopping) return;
    stopping = true;
    log.info("worker_stopping", { reason: signalName });
    shutdown.abort();
  };
  process.on("SIGTERM", () => requestStop("SIGTERM"));
  process.on("SIGINT", () => requestStop("SIGINT"));

  const db = openedDb ?? (await getDb());
  touchWorkerHeartbeat(db, owner);
  log.info("worker_started", { poll_ms: config.pollMs });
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
        logger: log,
        trace,
      });
      if (outcome.kind === "idle") {
        await sleep(config.pollMs, shutdown.signal);
        continue;
      }
      if (outcome.kind === "completed") {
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
            log.info("memory_extracted", {
              run_id: outcome.runId,
              status: extraction.status,
              reason: `written=${extraction.writtenIds.length}`,
            });
          }
        } catch {
          log.warn("memory_extraction_failed", {
            run_id: outcome.runId,
            error_kind: "internal",
          });
        }
      } else if (outcome.kind === "lease_lost") {
        log.warn("lease_lost", { run_id: outcome.runId, error_kind: "lease_lost" });
      }
    }
  } finally {
    await trace.flush();
    try {
      removeWorkerHeartbeat(db, owner);
    } catch {
      // 数据库已关闭或不可用时忽略心跳清理失败。
    }
    await closeDatabase();
  }
}

void main();
