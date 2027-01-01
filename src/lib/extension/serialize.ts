import type { PublishJobView } from "./types";

export type ExtensionJobJson = Omit<
  PublishJobView,
  | "createdAt"
  | "updatedAt"
  | "startedAt"
  | "lastHeartbeatAt"
  | "submittedAt"
  | "finishedAt"
> & {
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  lastHeartbeatAt: string | null;
  submittedAt: string | null;
  finishedAt: string | null;
};

export function serializeExtensionJob(job: PublishJobView): ExtensionJobJson {
  return {
    ...job,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    startedAt: job.startedAt ? job.startedAt.toISOString() : null,
    lastHeartbeatAt: job.lastHeartbeatAt ? job.lastHeartbeatAt.toISOString() : null,
    submittedAt: job.submittedAt ? job.submittedAt.toISOString() : null,
    finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null,
  };
}
