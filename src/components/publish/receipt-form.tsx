"use client";

import { useActionState, useId, useState } from "react";
import { saveReceiptAction, type PublishFormState } from "@/app/actions/publish";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RECEIPT_STATUSES,
  RECEIPT_STATUS_LABELS,
  type ReceiptStatus,
} from "@/lib/publish/types";

const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/15";

export function ReceiptForm({
  projectId,
  platform,
  status,
  publishedAtValue,
  link,
}: {
  projectId: string;
  platform: string;
  status: ReceiptStatus;
  publishedAtValue: string;
  link: string;
}) {
  const [state, action, pending] = useActionState<PublishFormState | undefined, FormData>(
    saveReceiptAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <ReceiptFields
      key={JSON.stringify([status, publishedAtValue, link])}
      projectId={projectId}
      platform={platform}
      initialStatus={status}
      initialPublishedAt={publishedAtValue}
      initialLink={link}
      state={state}
      action={action}
      pending={pending}
      idPrefix={idPrefix}
    />
  );
}

function ReceiptFields({
  projectId,
  platform,
  initialStatus,
  initialPublishedAt,
  initialLink,
  state,
  action,
  pending,
  idPrefix,
}: {
  projectId: string;
  platform: string;
  initialStatus: ReceiptStatus;
  initialPublishedAt: string;
  initialLink: string;
  state: PublishFormState | undefined;
  action: (payload: FormData) => void;
  pending: boolean;
  idPrefix: string;
}) {
  const [statusValue, setStatusValue] = useState(initialStatus);
  const [publishedAt, setPublishedAt] = useState(initialPublishedAt);
  const [linkValue, setLinkValue] = useState(initialLink);

  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="platform" value={platform} />

      {state?.message && !state.saved ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-status`}>回执状态</Label>
          <select
            id={`${idPrefix}-status`}
            name="status"
            value={statusValue}
            onChange={(event) => setStatusValue(event.target.value as ReceiptStatus)}
            aria-invalid={state?.errors?.status ? true : undefined}
            className={selectClassName}
          >
            {RECEIPT_STATUSES.map((option) => (
              <option key={option} value={option}>
                {RECEIPT_STATUS_LABELS[option]}
              </option>
            ))}
          </select>
          {state?.errors?.status ? (
            <p className="text-sm text-destructive">{state.errors.status}</p>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-published-at`}>发布时间（可选）</Label>
          <Input
            id={`${idPrefix}-published-at`}
            name="publishedAt"
            type="datetime-local"
            value={publishedAt}
            onChange={(event) => setPublishedAt(event.target.value)}
            aria-invalid={state?.errors?.publishedAt ? true : undefined}
          />
          {state?.errors?.publishedAt ? (
            <p className="text-sm text-destructive">{state.errors.publishedAt}</p>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${idPrefix}-link`}>发布链接（可选）</Label>
          <Input
            id={`${idPrefix}-link`}
            name="link"
            type="url"
            value={linkValue}
            onChange={(event) => setLinkValue(event.target.value)}
            placeholder="https://..."
            aria-invalid={state?.errors?.link ? true : undefined}
          />
          {state?.errors?.link ? (
            <p className="text-sm text-destructive">{state.errors.link}</p>
          ) : null}
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        设为「待发布」会清空发布时间与链接；回执可随时回退修改。
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "保存中…" : "保存回执"}
        </Button>
        {state?.saved && state.message ? (
          <p
            role="status"
            className="rounded-full border border-border/70 bg-[var(--color-success-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-success)]"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
