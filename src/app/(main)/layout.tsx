import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { isDemoSectionsEnabled } from "@/lib/shared/demo-mode";
import { getSpaceMode } from "@/lib/shared/space-mode-server";

export default async function MainLayout({ children }: { children: ReactNode }) {
  const [spaceMode] = await Promise.all([getSpaceMode()]);
  return (
    <AppShell initialSpaceMode={spaceMode} demoEnabled={isDemoSectionsEnabled()}>
      {children}
    </AppShell>
  );
}
