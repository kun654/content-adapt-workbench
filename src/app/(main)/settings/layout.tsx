import type { ReactNode } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="mb-5">
          <h1 className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em] sm:text-[30px]">
            设置
          </h1>
        </div>
        <div className="grid gap-4 lg:grid-cols-[186px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <aside className="min-w-0">
            <SettingsNav />
          </aside>
          <div className="flex min-w-0 flex-col gap-4 border border-border bg-card px-4 py-4 sm:px-[26px] sm:py-6">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
