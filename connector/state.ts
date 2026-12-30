import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CONNECTOR_PLATFORM_IDS,
  type ConnectorPlatformId,
} from "./adapters/common/types.ts";

export type ConnectorState = {
  version: 1;
  riskAccepted: boolean;
  riskAcceptedAt: string | null;
  token: string | null;
  tokenId: string | null;
  disabledPlatforms: ConnectorPlatformId[];
};

export function getProjectRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "..");
}

export function getStatePath(): string {
  const override = process.env.CONNECTOR_STATE_PATH?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(getProjectRoot(), "data", "connector", "state.json");
}

export function getProfileDir(): string {
  const override = process.env.CONNECTOR_PROFILE_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(getProjectRoot(), "data", "connector-profile");
}

export function defaultState(): ConnectorState {
  return {
    version: 1,
    riskAccepted: false,
    riskAcceptedAt: null,
    token: null,
    tokenId: null,
    disabledPlatforms: [],
  };
}

function normalizeDisabledPlatforms(raw: unknown): ConnectorPlatformId[] {
  if (!Array.isArray(raw)) return [];
  const values = new Set(
    raw.filter(
      (item): item is ConnectorPlatformId =>
        typeof item === "string" &&
        (CONNECTOR_PLATFORM_IDS as readonly string[]).includes(item),
    ),
  );
  return CONNECTOR_PLATFORM_IDS.filter((platform) => values.has(platform));
}

export function loadState(statePath: string = getStatePath()): ConnectorState {
  let text: string;
  try {
    text = fs.readFileSync(statePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return defaultState();
    }
    throw new Error(`无法读取连接器本地状态文件：${statePath}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`连接器本地状态文件不是合法 JSON：${statePath}`);
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`连接器本地状态文件格式不正确：${statePath}`);
  }
  const record = parsed as Record<string, unknown>;
  return {
    version: 1,
    riskAccepted: record.riskAccepted === true,
    riskAcceptedAt:
      typeof record.riskAcceptedAt === "string" ? record.riskAcceptedAt : null,
    token: typeof record.token === "string" && record.token ? record.token : null,
    tokenId: typeof record.tokenId === "string" && record.tokenId ? record.tokenId : null,
    disabledPlatforms: normalizeDisabledPlatforms(record.disabledPlatforms),
  };
}

export function saveState(
  state: ConnectorState,
  statePath: string = getStatePath(),
): void {
  const dir = path.dirname(statePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${statePath}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(state, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(tempPath, statePath);
}

export function acceptRisk(
  statePath: string = getStatePath(),
  now: Date = new Date(),
): ConnectorState {
  const state = loadState(statePath);
  if (state.riskAccepted) {
    return state;
  }
  const next: ConnectorState = {
    ...state,
    riskAccepted: true,
    riskAcceptedAt: now.toISOString(),
  };
  saveState(next, statePath);
  return next;
}

export function savePairedToken(
  statePath: string,
  token: string,
  tokenId: string,
): ConnectorState {
  const state = loadState(statePath);
  const next: ConnectorState = { ...state, token, tokenId };
  saveState(next, statePath);
  return next;
}

export function setPlatformDisabledState(
  statePath: string,
  platform: ConnectorPlatformId,
  disabled: boolean,
): ConnectorState {
  const state = loadState(statePath);
  const values = new Set(state.disabledPlatforms);
  if (disabled) {
    values.add(platform);
  } else {
    values.delete(platform);
  }
  const next: ConnectorState = {
    ...state,
    disabledPlatforms: CONNECTOR_PLATFORM_IDS.filter((id) => values.has(id)),
  };
  saveState(next, statePath);
  return next;
}
