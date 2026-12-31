"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { PlatformDot } from "@/components/shared/platform-badge";
import { MarkPublishedForm } from "./mark-published-form";

export type ReminderBarItem = {
  id: string;
  projectId: string;
  projectTitle: string;
  platform: string;
  platformName: string;
  reminderKind: "overdue" | "upcoming";
  scheduledLabel: string;
  receiptLabel: string;
};

export function ReminderBar({ reminders }: { reminders: ReminderBarItem[] }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || reminders.length === 0) return null;
  return (
    <section
      aria-label="发布提醒"
      data-testid="reminder-bar"
      className="flex flex-wrap items-start gap-3 rounded-none border border-[color-mix(in_oklab,var(--color-warning)_32%,transparent)] border-l-[3px] border-l-[var(--color-warning)] bg-[var(--color-warning-soft)]/60 px-3.5 py-2.5"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-[3px] bg-card text-[var(--color-warning)]"
      >
        <Bell className="size-3.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
        {reminders.map((reminder) => (
          <div
            key={reminder.id}
            className="flex min-w-0 flex-wrap items-center gap-2 text-[13px] leading-5"
          >
            <span
              className={`rounded-[3px] border border-current/25 bg-card px-1.5 py-0.5 text-[11px] font-semibold ${
                reminder.reminderKind === "overdue"
                  ? "text-destructive"
                  : "text-[var(--color-warning)]"
              }`}
            >
              {reminder.reminderKind === "overdue" ? "已逾期" : "24 小时内"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <PlatformDot platform={reminder.platform} size="sm" />
              {reminder.platformName}
            </span>
            <Link
              href={`/projects/${reminder.projectId}`}
              className="max-w-[16rem] truncate font-medium text-foreground hover:underline"
            >
              {reminder.projectTitle}
            </Link>
            <span className="text-xs text-muted-foreground">
              {reminder.scheduledLabel} · 发布状态：{reminder.receiptLabel}
            </span>
            <MarkPublishedForm
              projectId={reminder.projectId}
              platform={reminder.platform}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-label="关闭发布提醒"
        onClick={() => setDismissed(true)}
        className="flex size-8 shrink-0 items-center justify-center rounded-[3px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </section>
  );
}
