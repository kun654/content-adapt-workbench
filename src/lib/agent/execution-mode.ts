import type { ChatPermissionMode } from "@/lib/projects/chat-view";

export const EXECUTION_MODE_STORAGE_KEY = "workbench:agent-execution-mode";
export const ASSISTANT_WIDTH_STORAGE_KEY = "workbench:assistant-width";
const PREFERENCE_CHANGE_EVENT = "workbench:browser-preference-change";

export const DEFAULT_EXECUTION_MODE: ChatPermissionMode = "ask";
export const DEFAULT_ASSISTANT_WIDTH = 440;

export const EXECUTION_MODES: readonly ChatPermissionMode[] = ["explore", "ask", "auto"];

export function parseExecutionMode(value: string | null | undefined): ChatPermissionMode {
  return EXECUTION_MODES.includes(value as ChatPermissionMode)
    ? (value as ChatPermissionMode)
    : DEFAULT_EXECUTION_MODE;
}

export function clampAssistantWidth(width: number, viewportWidth: number): number {
  const maxByViewport = Math.max(360, viewportWidth - 48);
  const max = Math.min(760, maxByViewport);
  if (!Number.isFinite(width)) return Math.min(DEFAULT_ASSISTANT_WIDTH, max);
  return Math.max(360, Math.min(max, Math.round(width)));
}

function notifyPreferenceChange(): void {
  window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
}

export function subscribeBrowserPreference(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("resize", onChange);
  window.addEventListener(PREFERENCE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("resize", onChange);
    window.removeEventListener(PREFERENCE_CHANGE_EVENT, onChange);
  };
}

export function readStoredExecutionMode(): ChatPermissionMode {
  try {
    return parseExecutionMode(window.localStorage.getItem(EXECUTION_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_EXECUTION_MODE;
  }
}

export function writeStoredExecutionMode(mode: ChatPermissionMode): void {
  try {
    window.localStorage.setItem(EXECUTION_MODE_STORAGE_KEY, mode);
    notifyPreferenceChange();
  } catch {
    // 忽略本地存储不可用。
  }
}

export function readStoredAssistantWidth(viewportWidth: number): number {
  try {
    const raw = window.localStorage.getItem(ASSISTANT_WIDTH_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return clampAssistantWidth(parsed, viewportWidth);
    }
  } catch {
    // 忽略本地存储不可用。
  }
  return clampAssistantWidth(DEFAULT_ASSISTANT_WIDTH, viewportWidth);
}

export function writeStoredAssistantWidth(width: number): void {
  try {
    window.localStorage.setItem(ASSISTANT_WIDTH_STORAGE_KEY, String(width));
    notifyPreferenceChange();
  } catch {
    // 忽略本地存储不可用。
  }
}
