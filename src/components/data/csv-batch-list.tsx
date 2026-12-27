"use client";

import { useActionState, useState } from "react";
import {
  deleteCsvBatchAction,
  type CsvDeleteState,
} from "@/app/actions/traffic";
import { Button } from "@/components/ui/button";

export type CsvBatchView = {
  id: string;
  platformName: string;
  recordCount: number;
  importedAtLabel: string;
};

function CsvBatchRow({ batch }: { batch: CsvBatchView }) {
  const [state, action, pending] = useActionState<CsvDeleteState | undefined, FormData>(
    deleteCsvBatchAction,
    undefined,
  );
  const [confirming, setConfirming] = useState(false);

  return (
    <li
      data-testid={`csv-batch-${batch.id}`}
      className="flex flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/45 px-3.5 py-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            {batch.platformName} · {batch.recordCount} 条记录
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            导入时间：{batch.importedAtLabel} · 批次 ID：{batch.id.slice(0, 8)}
          </p>
        </div>
        {confirming ? (
          <form action={action} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="batchId" value={batch.id} />
            <span className="text-xs text-destructive">
              确认清除？将删除该批次记录，不可恢复。
            </span>
            <Button type="submit" variant="destructive" size="sm" disabled={pending}>
              {pending ? "清除中…" : "确认清除"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(false)}
              disabled={pending}
            >
              取消
            </Button>
          </form>
        ) : (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setConfirming(true)}
          >
            清除批次
          </Button>
        )}
      </div>
      {state?.message && !state.ok ? (
        <p role="alert" className="text-xs text-destructive">
          {state.message}
        </p>
      ) : null}
    </li>
  );
}

export function CsvBatchList({ batches }: { batches: CsvBatchView[] }) {
  if (batches.length === 0) {
    return (
      <p data-testid="csv-batches-empty" className="text-sm text-muted-foreground">
        暂无 CSV 导入批次。导入 CSV 后会在这里列出批次，可按批次查看与清除。
      </p>
    );
  }
  return (
    <ul data-testid="csv-batches" className="flex flex-col gap-2.5">
      {batches.map((batch) => (
        <CsvBatchRow key={batch.id} batch={batch} />
      ))}
    </ul>
  );
}
