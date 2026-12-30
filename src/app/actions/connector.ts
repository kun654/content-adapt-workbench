"use server";

import { revalidatePath } from "next/cache";
import {
  ConnectorRequestError,
  requestConnectorOpenLogin,
  requestConnectorSetPlatformDisabled,
  requestConnectorSync,
} from "@/lib/connector/client";
import {
  createPairingCode,
  revokeConnectorToken,
} from "@/lib/connector/pairing";
import {
  ConnectorNotFoundError,
  type ConnectorSyncOutcome,
} from "@/lib/connector/types";
import { fieldText } from "@/lib/shared/forms";

export type ConnectorActionState = {
  ok?: boolean;
  message?: string;
  pairingCode?: string;
  expiresAt?: string;
  outcome?: ConnectorSyncOutcome;
};

export async function generatePairingCodeAction(): Promise<ConnectorActionState> {
  try {
    const pairing = await createPairingCode();
    revalidatePath("/settings/connections");
    return {
      ok: true,
      pairingCode: pairing.code,
      expiresAt: pairing.expiresAt.toISOString(),
      message: "配对码已生成：10 分钟内有效，且只能使用一次。",
    };
  } catch {
    return { ok: false, message: "生成配对码失败，请稍后重试。" };
  }
}

export async function revokeTokenAction(
  _previousState: ConnectorActionState | undefined,
  formData: FormData,
): Promise<ConnectorActionState> {
  try {
    const id = fieldText(formData, "id");
    if (!id) {
      return { ok: false, message: "缺少令牌标识，无法撤销。" };
    }
    await revokeConnectorToken(id);
    revalidatePath("/settings/connections");
    revalidatePath("/settings/data");
    return { ok: true, message: "访问令牌已撤销，连接器需要重新配对后才能继续同步。" };
  } catch (error) {
    if (error instanceof ConnectorNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "撤销令牌失败，请稍后重试。" };
  }
}

export async function openLoginAction(
  _previousState: ConnectorActionState | undefined,
  formData: FormData,
): Promise<ConnectorActionState> {
  const platform = fieldText(formData, "platform");
  try {
    const result = await requestConnectorOpenLogin(platform);
    revalidatePath("/settings/connections");
    return { ok: true, message: result.message };
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "打开登录页失败，请确认连接器正在本机运行。" };
  }
}

export async function setPlatformDisabledAction(
  _previousState: ConnectorActionState | undefined,
  formData: FormData,
): Promise<ConnectorActionState> {
  const platform = fieldText(formData, "platform");
  const disabled = fieldText(formData, "disabled") === "true";
  try {
    const result = await requestConnectorSetPlatformDisabled(platform, disabled);
    revalidatePath("/settings/connections");
    revalidatePath("/settings/data");
    return { ok: true, message: result.message };
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "切换平台禁用状态失败，请确认连接器正在本机运行。" };
  }
}

export async function syncPlatformAction(
  _previousState: ConnectorActionState | undefined,
  formData: FormData,
): Promise<ConnectorActionState> {
  const platform = fieldText(formData, "platform");
  try {
    const outcome = await requestConnectorSync(platform, "manual");
    revalidatePath("/settings/connections");
    revalidatePath("/settings/data");
    revalidatePath("/workspace");
    revalidatePath("/");
    return {
      ok: outcome.ok,
      message: outcome.message,
      outcome,
    };
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "触发同步失败，请确认连接器正在本机运行。" };
  }
}
