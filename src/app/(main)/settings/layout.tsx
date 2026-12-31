import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="grid gap-5 lg:grid-cols-[186px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <aside className="min-w-0 lg:sticky lg:top-6">
            <SettingsNav />
          </aside>
          <div className="flex min-w-0 flex-col gap-6 border border-border bg-card p-5 sm:p-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
