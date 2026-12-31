import type { Metadata } from "next";
import { NewProjectWizard } from "@/components/projects/new-project-wizard";

export const metadata: Metadata = {
  title: "新建发布 · 创作工作台",
};

export default function NewProjectPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <NewProjectWizard />
    </div>
  );
}
