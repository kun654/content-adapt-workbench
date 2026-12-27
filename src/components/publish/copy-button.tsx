"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 回退到 textarea 复制
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    return succeeded;
  } catch {
    return false;
  }
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  async function handleCopy() {
    const succeeded = await copyToClipboard(text);
    setStatus(succeeded ? "copied" : "failed");
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => setStatus("idle"), 2500);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => void handleCopy()}>
        {label}
      </Button>
      <span
        role="status"
        aria-live="polite"
        className={
          status === "idle"
            ? "sr-only"
            : `motion-capsule-in inline-flex items-center rounded-full border border-border/70 px-2.5 py-1 text-xs font-medium shadow-xs ${
                status === "copied"
                  ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                  : "bg-[var(--color-danger-soft)] text-destructive"
              }`
        }
      >
        {status === "copied" ? "已复制" : status === "failed" ? "复制失败，请手动选择文本复制" : ""}
      </span>
    </span>
  );
}
