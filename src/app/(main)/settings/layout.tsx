import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:items-start">
          <aside className="min-w-0 lg:sticky lg:top-6">
            <SettingsNav />
          </aside>
          <div className="flex min-w-0 flex-col gap-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
