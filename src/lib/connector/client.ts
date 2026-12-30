import type {
  ConnectorCommentSyncOutcome,
  ConnectorPrefillRequest,
  ConnectorPrefillResult,
  ConnectorReceiptDetectionOutcome,
  ConnectorReceiptDetectionRequest,
  ConnectorStatusResponse,
  ConnectorSyncOutcome,
  PrefillFieldResult,
  PrefillFieldStatusValue,
  ReceiptDetectionStatus,
} from "./types";

export const DEFAULT_CONNECTOR_URL = "http://127.0.0.1:17890";

export function getConnectorUrl(): string {
  const configured = process.env.CONNECTOR_URL?.trim();
  return (configured || DEFAULT_CONNECTOR_URL).replace(/\/+$/, "");
}

export type ConnectorStatusResult =
  | { reachable: true; status: ConnectorStatusResponse }
  | { reachable: false };

export async function fetchConnectorStatus(
  timeoutMs = 1500,
): Promise<ConnectorStatusResult> {
  try {
    const response = await fetch(`${getConnectorUrl()}/status`, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { reachable: false };
    }
    const data = (await response.json()) as Partial<ConnectorStatusResponse>;
    if (
      typeof data !== "object" ||
      data === null ||
      typeof data.running !== "boolean" ||
      !Array.isArray(data.adapters)
    ) {
      return { reachable: false };
    }
    const rawAdapters = data.adapters as unknown[];
    const adapters = rawAdapters.filter(
      (item): item is ConnectorStatusResponse["adapters"][number] =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { platform?: unknown }).platform === "string" &&
        typeof (item as { adapterVersion?: unknown }).adapterVersion === "string",
    );
    return {
      reachable: true,
      status: {
        running: data.running,
        riskAccepted: data.riskAccepted === true,
        paired: data.paired === true,
        tokenId: typeof data.tokenId === "string" && data.tokenId ? data.tokenId : null,
        browserOpen: data.browserOpen === true,
        adapters,
        configErrors:
          typeof data.configErrors === "object" && data.configErrors !== null
            ? data.configErrors
            : undefined,
        disabledPlatforms: Array.isArray(data.disabledPlatforms)
          ? data.disabledPlatforms.filter(
              (item): item is ConnectorStatusResponse["disabledPlatforms"][number] =>
                typeof item === "string",
            )
          : [],
        scheduler: data.scheduler ?? { enabled: false, stoppedForLogin: false },
      },
    };
  } catch {
    return { reachable: false };
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const data = (await response.json()) as unknown;
    return typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class ConnectorRequestError extends Error {}

function errorMessageFrom(data: Record<string, unknown>, fallback: string): string {
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error;
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }
  return fallback;
}

export async function requestConnectorSetPlatformDisabled(
  platform: string,
  disabled: boolean,
): Promise<{ message: string }> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/platform-state`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform, disabled }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(
      errorMessageFrom(data, disabled ? "禁用平台失败，请稍后重试。" : "启用平台失败，请稍后重试。"),
    );
  }
  return {
    message:
      typeof data.message === "string" && data.message.trim()
        ? data.message
        : disabled
          ? "平台已禁用。"
          : "平台已启用。",
  };
}

export async function requestConnectorOpenLogin(
  platform: string,
): Promise<{ url: string; message: string }> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/open-login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(
      errorMessageFrom(data, "打开登录页失败，请稍后重试。"),
    );
  }
  return {
    url: typeof data.url === "string" ? data.url : "",
    message:
      typeof data.message === "string" && data.message.trim()
        ? data.message
        : "已在本机连接器浏览器打开平台登录页，请手动扫码/登录。",
  };
}

export async function requestConnectorSync(
  platform: string,
  trigger: "manual" | "scheduled" = "manual",
): Promise<ConnectorSyncOutcome> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/sync`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform, trigger }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(errorMessageFrom(data, "触发同步失败，请稍后重试。"));
  }
  if (
    typeof data.ok !== "boolean" ||
    typeof data.platform !== "string" ||
    typeof data.message !== "string" ||
    typeof data.status !== "string"
  ) {
    throw new ConnectorRequestError("连接器返回了无法解析的同步结果。");
  }
  return data as unknown as ConnectorSyncOutcome;
}

export async function requestConnectorSyncComments(
  platform: string,
  trigger: "manual" | "scheduled" = "manual",
): Promise<ConnectorCommentSyncOutcome> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/sync-comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform, trigger }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(errorMessageFrom(data, "触发评论同步失败，请稍后重试。"));
  }
  if (
    typeof data.ok !== "boolean" ||
    typeof data.platform !== "string" ||
    typeof data.message !== "string" ||
    typeof data.status !== "string"
  ) {
    throw new ConnectorRequestError("连接器返回了无法解析的评论同步结果。");
  }
  return {
    ok: data.ok,
    platform: data.platform as ConnectorCommentSyncOutcome["platform"],
    batchId: typeof data.batchId === "string" ? data.batchId : "",
    adapterVersion: typeof data.adapterVersion === "string" ? data.adapterVersion : "",
    status: data.status as ConnectorCommentSyncOutcome["status"],
    commentCount: typeof data.commentCount === "number" ? data.commentCount : 0,
    errorKind:
      typeof data.errorKind === "string"
        ? (data.errorKind as ConnectorCommentSyncOutcome["errorKind"])
        : null,
    errorMessage: typeof data.errorMessage === "string" ? data.errorMessage : null,
    message: data.message,
  };
}

function normalizePrefillField(raw: unknown): PrefillFieldResult | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  if (
    typeof record.key !== "string" ||
    typeof record.label !== "string" ||
    (record.status !== "filled" && record.status !== "skipped" && record.status !== "failed")
  ) {
    return null;
  }
  return {
    key: record.key,
    label: record.label,
    status: record.status as PrefillFieldStatusValue,
    ...(typeof record.reason === "string" && record.reason
      ? { reason: record.reason }
      : {}),
  };
}

export async function requestConnectorPrefill(
  payload: ConnectorPrefillRequest,
): Promise<ConnectorPrefillResult> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/prefill`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(
      errorMessageFrom(data, "请求发布页预填失败，请稍后重试。"),
    );
  }
  if (
    typeof data.ok !== "boolean" ||
    typeof data.adapterVersion !== "string" ||
    !Array.isArray(data.fields) ||
    typeof data.message !== "string"
  ) {
    throw new ConnectorRequestError("连接器返回了无法解析的预填结果。");
  }
  const fields: PrefillFieldResult[] = [];
  for (const raw of data.fields) {
    const field = normalizePrefillField(raw);
    if (!field) {
      throw new ConnectorRequestError("连接器返回了无法解析的预填字段结果。");
    }
    fields.push(field);
  }
  return {
    ok: data.ok,
    platform: payload.platform,
    adapterVersion: data.adapterVersion,
    verifiedAt: typeof data.verifiedAt === "string" ? data.verifiedAt : null,
    fields,
    manualFields: Array.isArray(data.manualFields)
      ? data.manualFields.filter((item): item is string => typeof item === "string")
      : [],
    errorKind: typeof data.errorKind === "string" ? (data.errorKind as ConnectorPrefillResult["errorKind"]) : null,
    errorMessage: typeof data.errorMessage === "string" ? data.errorMessage : null,
    message: data.message,
    fallbackToAssistA: data.fallbackToAssistA === true || !data.ok,
  };
}

export async function requestConnectorDetectReceipt(
  payload: ConnectorReceiptDetectionRequest,
): Promise<ConnectorReceiptDetectionOutcome> {
  let response: Response;
  try {
    response = await fetch(`${getConnectorUrl()}/detect-receipt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ConnectorRequestError("连接器未运行，请先在本机终端执行 npm run connector。");
  }
  const data = await readJson(response);
  if (!response.ok) {
    throw new ConnectorRequestError(
      errorMessageFrom(data, "检测发布结果失败，请稍后重试。"),
    );
  }
  if (
    typeof data.ok !== "boolean" ||
    typeof data.status !== "string" ||
    !["matched", "not_found", "ambiguous", "failed"].includes(data.status) ||
    typeof data.message !== "string" ||
    typeof data.adapterVersion !== "string"
  ) {
    throw new ConnectorRequestError("连接器返回了无法解析的发布结果检测数据。");
  }
  const receiptRaw = data.receipt;
  let receipt: ConnectorReceiptDetectionOutcome["receipt"] = null;
  if (typeof receiptRaw === "object" && receiptRaw !== null) {
    const record = receiptRaw as Record<string, unknown>;
    receipt = {
      projectId: typeof record.projectId === "string" ? record.projectId : payload.projectId,
      platform: typeof record.platform === "string" ? record.platform : payload.platform,
      status: typeof record.status === "string" ? record.status : "published",
      publishedAt: typeof record.publishedAt === "string" ? record.publishedAt : null,
      link: typeof record.link === "string" ? record.link : null,
      source: typeof record.source === "string" ? record.source : "connector",
    };
  }
  return {
    ok: data.ok,
    platform: payload.platform,
    status: data.status as ReceiptDetectionStatus,
    message: data.message,
    errorKind: typeof data.errorKind === "string" ? (data.errorKind as ConnectorReceiptDetectionOutcome["errorKind"]) : null,
    errorMessage: typeof data.errorMessage === "string" ? data.errorMessage : null,
    adapterVersion: data.adapterVersion,
    verifiedAt: typeof data.verifiedAt === "string" ? data.verifiedAt : null,
    candidateCount: typeof data.candidateCount === "number" ? data.candidateCount : 0,
    receipt,
  };
}
