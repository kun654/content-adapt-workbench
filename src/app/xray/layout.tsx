import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "运行观测 · 创作工作台",
};

export default function XrayLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
