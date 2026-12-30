import { randomUUID } from "node:crypto";
import type { AdapterCatalog } from "./adapters/registry.ts";
import type {
  ConnectorPlatformId,
  PlatformAdapter,
} from "./adapters/common/types.ts";
import { toConnectorError } from "./adapters/common/errors.ts";
import type { BrowserController } from "./browser.ts";
import type {
  ConnectorBatchPayload,
  ConnectorBatchTrigger,
  ConnectorCommentBatchPayload,
  ConnectorCommentSyncOutcome,
  ConnectorPrefillOutcome,
  ConnectorPrefillPayload,
  ConnectorReceiptOutcome,
  ConnectorReceiptPayload,
  ConnectorReceiptRequest,
  ConnectorReceiptResponse,
  ConnectorSyncOutcome,
  ConnectorStatusPayload,
  IngestBatchResponse,
  IngestCommentsResponse,
} from "./contract.ts";
import type { SyncScheduler } from "./scheduler.ts";
import { loadState, savePairedToken, setPlatformDisabledState } from "./state.ts";
import { runPlatformSync } from "./sync.ts";
import { runPlatformCommentsSync } from "./sync-comments.ts";

export class AdapterUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterUnavailableError";
  }
}

export class PlatformDisabledError extends Error {
  constructor(platform: ConnectorPlatformId) {
    super(`平台 ${platform} 已禁用，请先在设置页启用后再操作。`);
    this.name = "PlatformDisabledError";
  }
}

export type ConnectorRuntime = {
  getStatus(): ConnectorStatusPayload;
  pair(code: string): Promise<{ tokenId: string }>;
  setPlatformDisabled(platform: ConnectorPlatformId, disabled: boolean): void;
  openLogin(platform: ConnectorPlatformId): Promise<void>;
  sync(
    platform: ConnectorPlatformId,
    trigger: ConnectorBatchTrigger,
  ): Promise<ConnectorSyncOutcome>;
  syncComments(
    platform: ConnectorPlatformId,
    trigger: ConnectorBatchTrigger,
  ): Promise<ConnectorCommentSyncOutcome>;
  prefill(request: ConnectorPrefillPayload): Promise<ConnectorPrefillOutcome>;
  detectReceipt(input: ConnectorReceiptRequest): Promise<ConnectorReceiptOutcome>;
};

export type ConnectorRuntimeOptions = {
  statePath: string;
  catalog: AdapterCatalog;
  browser: BrowserController;
  scheduler: Pick<SyncScheduler, "getState" | "recordOutcome" | "resume">;
  serialize: <T>(platform: ConnectorPlatformId, task: () => Promise<T>) => Promise<T>;
  pairClient: (code: string) => Promise<{ token: string; tokenId: string }>;
  ingestClient: (
    token: string,
    payload: ConnectorBatchPayload,
  ) => Promise<IngestBatchResponse>;
  commentIngestClient?: (
    token: string,
    payload: ConnectorCommentBatchPayload,
  ) => Promise<IngestCommentsResponse>;
  receiptClient?: (
    token: string,
    payload: ConnectorReceiptPayload,
  ) => Promise<ConnectorReceiptResponse>;
  uploadsRoot?: string;
  now?: () => Date;
};

function requireAdapter(catalog: AdapterCatalog, platform: ConnectorPlatformId): PlatformAdapter {
  const adapter = catalog.adapters.get(platform);
  if (!adapter) {
    const reason = catalog.errors.get(platform) ?? "配置缺失";
    throw new AdapterUnavailableError(`平台适配器不可用：${reason}`);
  }
  return adapter;
}

function prefillFailure(
  adapter: PlatformAdapter,
  message: string,
  errorKind: ConnectorPrefillOutcome["errorKind"] = null,
): ConnectorPrefillOutcome {
  return {
    ok: false,
    platform: adapter.platform,
    adapterVersion: adapter.config.adapterVersion,
    verifiedAt: adapter.config.verifiedAt,
    fields: [],
    manualFields: [...adapter.config.publish.manualFields],
    errorKind,
    errorMessage: message,
    message,
    fallbackToAssistA: true,
  };
}

export function createConnectorRuntime(options: ConnectorRuntimeOptions): ConnectorRuntime {
  const clock = options.now ?? (() => new Date());

  return {
    getStatus() {
      const state = loadState(options.statePath);
      const adapters = Array.from(options.catalog.adapters.values()).map((adapter) => ({
        platform: adapter.platform,
        displayName: adapter.config.displayName,
        adapterVersion: adapter.config.adapterVersion,
        verifiedAt: adapter.config.verifiedAt,
      }));
      const configErrors: Partial<Record<ConnectorPlatformId, string>> = {};
      for (const [platform, message] of options.catalog.errors) {
        configErrors[platform] = message;
      }
      return {
        running: true,
        riskAccepted: state.riskAccepted,
        paired: Boolean(state.token),
        tokenId: state.token ? state.tokenId : null,
        browserOpen: options.browser.isOpen(),
        adapters,
        ...(Object.keys(configErrors).length > 0 ? { configErrors } : {}),
        disabledPlatforms: state.disabledPlatforms,
        scheduler: options.scheduler.getState(),
      };
    },
    async pair(code) {
      const result = await options.pairClient(code);
      savePairedToken(options.statePath, result.token, result.tokenId);
      return { tokenId: result.tokenId };
    },
    setPlatformDisabled(platform, disabled) {
      setPlatformDisabledState(options.statePath, platform, disabled);
    },
    async openLogin(platform) {
      const state = loadState(options.statePath);
      if (state.disabledPlatforms.includes(platform)) {
        throw new PlatformDisabledError(platform);
      }
      const adapter = requireAdapter(options.catalog, platform);
      const page = await options.browser.getPage(platform);
      await adapter.openLogin(page);
      // 用户已在设置页重新打开登录页，恢复此前因登录过期暂停的定时同步。
      options.scheduler.resume();
    },
    async sync(platform, trigger) {
      const adapter = requireAdapter(options.catalog, platform);
      const state = loadState(options.statePath);
      if (state.disabledPlatforms.includes(platform)) {
        throw new PlatformDisabledError(platform);
      }
      if (!state.token) {
        const batchId = randomUUID();
        return {
          ok: false,
          platform,
          batchId,
          adapterVersion: adapter.config.adapterVersion,
          status: "failed",
          recordCount: 0,
          errorKind: null,
          errorMessage: "连接器尚未配对，请先在设置页生成配对码并完成配对。",
          message: "连接器尚未配对，请先在设置页生成配对码并完成配对。",
        };
      }
      const token = state.token;
      return options.serialize(platform, async () => {
        const { outcome } = await runPlatformSync({
          adapter,
          getPage: () => options.browser.getPage(platform),
          trigger,
          now: clock,
          ingest: (payload) => options.ingestClient(token, payload),
        });
        options.scheduler.recordOutcome(outcome);
        return outcome;
      });
    },
    async syncComments(platform, trigger) {
      const adapter = requireAdapter(options.catalog, platform);
      const state = loadState(options.statePath);
      const emptyFailure = (
        message: string,
        errorKind: ConnectorCommentSyncOutcome["errorKind"] = null,
      ): ConnectorCommentSyncOutcome => ({
        ok: false,
        platform,
        batchId: randomUUID(),
        adapterVersion: adapter.config.adapterVersion,
        status: "failed",
        commentCount: 0,
        errorKind,
        errorMessage: message,
        message,
      });
      if (!state.token) {
        return emptyFailure("连接器尚未配对，请先在设置页生成配对码并完成配对。");
      }
      if (state.disabledPlatforms.includes(platform)) {
        throw new PlatformDisabledError(platform);
      }
      if (!options.commentIngestClient) {
        return emptyFailure("连接器未配置评论回传客户端。", "network");
      }
      const token = state.token;
      const commentIngestClient = options.commentIngestClient;
      return options.serialize(platform, async () => {
        const { outcome } = await runPlatformCommentsSync({
          adapter,
          getPage: () => options.browser.getPage(platform),
          trigger,
          now: clock,
          ingest: (payload) => commentIngestClient(token, payload),
        });
        return outcome;
      });
    },
    async prefill(request) {
      const adapter = requireAdapter(options.catalog, request.platform);
      const state = loadState(options.statePath);
      if (!state.riskAccepted) {
        return prefillFailure(
          adapter,
          "连接器尚未确认风险告知，请先在连接器终端确认后再使用发布预填。",
        );
      }
      if (!state.token) {
        return prefillFailure(
          adapter,
          "连接器尚未配对，请先在设置页生成配对码并完成配对。",
        );
      }
      return options.serialize(adapter.platform, async () => {
        try {
          const page = await options.browser.getPage(adapter.platform);
          return await adapter.prefillPublishPage(page, request, {
            uploadsRoot: options.uploadsRoot,
          });
        } catch (error) {
          const connectorError = toConnectorError(error);
          return prefillFailure(adapter, connectorError.message, connectorError.kind);
        }
      });
    },
    async detectReceipt(input) {
      const adapter = requireAdapter(options.catalog, input.platform);
      const state = loadState(options.statePath);
      const emptyOutcome = (
        status: ConnectorReceiptOutcome["status"],
        message: string,
        errorKind: ConnectorReceiptOutcome["errorKind"] = null,
      ): ConnectorReceiptOutcome => ({
        ok: false,
        platform: adapter.platform,
        status,
        message,
        errorKind,
        errorMessage: errorKind ? message : null,
        adapterVersion: adapter.config.adapterVersion,
        verifiedAt: adapter.config.verifiedAt,
        candidateCount: 0,
        receipt: null,
      });
      if (!state.riskAccepted) {
        return emptyOutcome(
          "failed",
          "连接器尚未确认风险告知，请先在连接器终端确认后再使用发布回执检测。",
        );
      }
      if (!state.token) {
        return emptyOutcome(
          "failed",
          "连接器尚未配对，请先在设置页生成配对码并完成配对。",
        );
      }
      if (!options.receiptClient) {
        return emptyOutcome("failed", "连接器未配置回执回写客户端。", "network");
      }
      const token = state.token;
      const receiptClient = options.receiptClient;
      return options.serialize(adapter.platform, async () => {
        try {
          const page = await options.browser.getPage(adapter.platform);
          const match = await adapter.detectReceipt(page, input, { now: clock() });
          if (match.status !== "matched" || !match.matched) {
            return {
              ok: false,
              platform: adapter.platform,
              status: match.status,
              message: match.message,
              errorKind: null,
              errorMessage: null,
              adapterVersion: adapter.config.adapterVersion,
              verifiedAt: adapter.config.verifiedAt,
              candidateCount: match.candidateCount,
              receipt: null,
            };
          }
          try {
            const response = await receiptClient(token, {
              projectId: input.projectId,
              platform: adapter.platform,
              status: "published",
              publishedAt: match.matched.publishedAt,
              link: match.matched.link,
              source: "connector",
            });
            return {
              ok: true,
              platform: adapter.platform,
              status: "matched",
              message: match.message,
              errorKind: null,
              errorMessage: null,
              adapterVersion: adapter.config.adapterVersion,
              verifiedAt: adapter.config.verifiedAt,
              candidateCount: 1,
              receipt: response.receipt,
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return emptyOutcome(
              "failed",
              `回执回写工作台失败：${message}`,
              "network",
            );
          }
        } catch (error) {
          const connectorError = toConnectorError(error);
          return emptyOutcome("failed", connectorError.message, connectorError.kind);
        }
      });
    },
  };
}
