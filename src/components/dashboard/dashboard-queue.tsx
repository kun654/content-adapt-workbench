import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPlatformConfig } from "@/lib/content/platforms";
import type { ReminderItem } from "@/lib/publish/reminders";
import { receiptStatusLabel, type CalendarEntry } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";

function receiptChipClass(status: CalendarEntry["receiptStatus"]): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-card text-muted-foreground";
}

export function DashboardQueue({
  reminders,
  queueEntries,
  days,
}: {
  reminders: ReminderItem[];
  queueEntries: CalendarEntry[];
  days: number;
}) {
  return (
    <section
      aria-label="发布队列与即将到期提醒"
      data-testid="dashboard-queue"
      className="flex flex-col gap-4"
    >
      {reminders.length > 0 ? (
        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>即将到期提醒</h2>
            </CardTitle>
            <CardDescription>
              已逾期或 24 小时内到期、且尚未标记为已发布的排期。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2.5">
              {reminders.map((reminder) => {
                const platformName =
                  getPlatformConfig(reminder.platform)?.name ?? reminder.platform;
                const isOverdue = reminder.reminderKind === "overdue";
                return (
                  <li
                    key={reminder.id}
                    data-testid={`reminder-item-${reminder.id}`}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-[16px] border p-3.5 text-sm ${
                      isOverdue
                        ? "border-[color-mix(in_oklab,var(--color-danger)_28%,transparent)] bg-[var(--color-danger-soft)]/45"
                        : "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)]/45"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            isOverdue
                              ? "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-card text-[var(--color-danger)]"
                              : "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-card text-[var(--color-warning)]"
                          }`}
                        >
                          {isOverdue ? "已逾期" : "24 小时内"}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {platformName}
                        </span>
                      </div>
                      <Link
                        href={`/projects/${reminder.projectId}`}
                        className="mt-2 block break-words font-medium outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/25"
                      >
                        {reminder.projectTitle}
                      </Link>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        计划时间：{formatDateTime(reminder.scheduledAt)} · 回执：
                        {receiptStatusLabel(reminder.receiptStatus)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3">
              <Link
                href="/calendar"
                className="text-sm text-[var(--color-brand-ink)] hover:underline"
              >
                去发布日历处理 →
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-border/70 bg-card/95">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">
              <h2>近 {days} 天发布队列</h2>
            </CardTitle>
            <span
              data-testid="queue-count"
              className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
            >
              共 {queueEntries.length} 条
            </span>
          </div>
          <CardDescription>
            今天起未来 {days} 天内的已排期内容；按计划时间排序。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {queueEntries.length === 0 ? (
            <div
              data-testid="queue-empty"
              className="flex flex-col gap-3 rounded-[16px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground"
            >
              <p>未来 {days} 天暂无发布排期。</p>
              <Link
                href="/calendar"
                className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
              >
                去发布日历安排排期
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {queueEntries.map((entry) => {
                const platformName =
                  getPlatformConfig(entry.platform)?.name ?? entry.platform;
                return (
                  <li
                    key={entry.id}
                    data-testid={`queue-entry-${entry.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/45 px-3.5 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/projects/${entry.projectId}`}
                        className="block break-words font-medium outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/25"
                      >
                        {entry.projectTitle}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(entry.scheduledAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {platformName}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${receiptChipClass(entry.receiptStatus)}`}
                      >
                        {receiptStatusLabel(entry.receiptStatus)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
