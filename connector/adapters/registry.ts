import { createPlatformAdapter } from "./common/adapter.ts";
import { AdapterConfigError, loadAdapterConfig } from "./common/config.ts";
import {
  CONNECTOR_PLATFORM_IDS,
  type ConnectorPlatformId,
  type PlatformAdapter,
} from "./common/types.ts";

export type AdapterCatalog = {
  adapters: Map<ConnectorPlatformId, PlatformAdapter>;
  errors: Map<ConnectorPlatformId, string>;
};

export function loadAdapterCatalog(adaptersRoot?: string): AdapterCatalog {
  const adapters = new Map<ConnectorPlatformId, PlatformAdapter>();
  const errors = new Map<ConnectorPlatformId, string>();
  for (const platform of CONNECTOR_PLATFORM_IDS) {
    try {
      const config = loadAdapterConfig(platform, adaptersRoot);
      adapters.set(platform, createPlatformAdapter(config));
    } catch (error) {
      if (error instanceof AdapterConfigError) {
        errors.set(platform, error.message);
      } else {
        errors.set(platform, `加载平台适配器失败：${String(error)}`);
      }
    }
  }
  return { adapters, errors };
}
