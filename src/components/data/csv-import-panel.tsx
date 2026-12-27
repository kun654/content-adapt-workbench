"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { importCsvAction, previewCsvAction } from "@/app/actions/traffic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CSV_MAPPING_FIELDS,
  CSV_MAPPING_FIELD_LABELS,
  CSV_REQUIRED_FIELDS,
  MAX_CSV_FILE_BYTES,
  type CsvImportAnalysis,
  type CsvImportResult,
  type CsvMappingField,
} from "@/lib/traffic/types";

const REQUIRED_FIELDS = new Set<string>(CSV_REQUIRED_FIELDS);
const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20";

type MappingState = Record<CsvMappingField, string>;

const EMPTY_MAPPING: MappingState = {
  date: "",
  platform: "",
  views: "",
  likes: "",
  comments: "",
  shares: "",
  followerDelta: "",
  title: "",
  project: "",
};

function toMappingState(
  selected: Partial<Record<CsvMappingField, number>>,
): MappingState {
  const next = { ...EMPTY_MAPPING };
  for (const field of CSV_MAPPING_FIELDS) {
    const index = selected[field];
    next[field] = index === undefined ? "" : String(index);
  }
  return next;
}

export function CsvImportPanel() {
  const [fileInputKey, setFileInputKey] = useState(0);
  const [fileName, setFileName] = useState("");
  const [text, setText] = useState("");
  const [mapping, setMapping] = useState<MappingState>(EMPTY_MAPPING);
  const [analysis, setAnalysis] = useState<CsvImportAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const previewSeq = useRef(0);

  async function runPreview(
    nextText: string,
    nextFileName: string,
    nextMapping?: MappingState | Record<string, string>,
  ) {
    const seq = previewSeq.current + 1;
    previewSeq.current = seq;
    setPending(true);
    setError(null);
    const result = await previewCsvAction({
      text: nextText,
      fileName: nextFileName,
      mapping: nextMapping,
    });
    if (seq !== previewSeq.current) {
      return;
    }
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setAnalysis(result.analysis);
    setMapping(toMappingState(result.analysis.selectedMapping));
    setImportResult(null);
    setImportMessage(null);
    setImportError(null);
  }

  function clearFile() {
    previewSeq.current += 1;
    setFileInputKey((value) => value + 1);
    setFileName("");
    setText("");
    setMapping(EMPTY_MAPPING);
    setAnalysis(null);
    setError(null);
    setPending(false);
    setImporting(false);
    setImportMessage(null);
    setImportError(null);
    setImportResult(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setImportResult(null);
    setImportMessage(null);
    setImportError(null);
    setError(null);
    setAnalysis(null);
    setMapping(EMPTY_MAPPING);
    setFileName(file.name);
    setText("");

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("仅支持导入 .csv 文件。");
      return;
    }
    if (file.size <= 0) {
      setError("CSV 文件为空，无法导入。");
      return;
    }
    if (file.size > MAX_CSV_FILE_BYTES) {
      setError("CSV 文件不能超过 1024 KB，请拆分后导入。");
      return;
    }
    let content: string;
    try {
      content = await file.text();
    } catch {
      setError("读取 CSV 文件失败，请确认文件编码与权限后重试。");
      return;
    }
    setText(content);
    await runPreview(content, file.name);
  }

  function handleMappingChange(field: CsvMappingField, value: string) {
    const next = { ...mapping, [field]: value };
    setMapping(next);
    if (text && fileName) {
      void runPreview(text, fileName, next);
    }
  }

  async function handleImport() {
    if (!analysis?.mapping || analysis.validRows.length === 0 || importing || pending) {
      return;
    }
    setImporting(true);
    setImportMessage(null);
    setImportError(null);
    const result = await importCsvAction({
      text,
      fileName,
      mapping,
    });
    setImporting(false);
    if (!result.ok) {
      setImportError(result.message);
      return;
    }
    setImportResult(result.result);
    setImportMessage(
      `已导入 ${result.result.importedCount} 条有效记录；跳过错误行 ${result.result.errorRows.length} 行；合并去重 ${result.result.dedupedCount} 条。`,
    );
  }

  const missingFields = analysis?.missingFields ?? [];
  const canImport = Boolean(
    analysis?.mapping && analysis.validRows.length > 0 && !pending && !importing,
  );
  const mappingResolved = Boolean(analysis?.mapping);

  return (
    <div data-testid="csv-import-panel" className="flex flex-col gap-4">
      <p className="text-xs leading-relaxed text-muted-foreground">
        兜底导入仅接受 UTF-8 编码的 .csv 文件，单文件不超过 1 MB、2000 行数据；至少包含日期、平台、播放/阅读、点赞、评论、分享、粉丝变化 7 列。错误行会在预览中明确列出，不会被静默吞掉。
      </p>

      <div className="flex flex-col gap-2">
        <Label htmlFor="csv-file">选择 CSV 文件</Label>
        <Input
          key={fileInputKey}
          id="csv-file"
          data-testid="csv-file-input"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => void handleFileChange(event)}
          disabled={pending || importing}
        />
        <p className="text-xs text-muted-foreground">
          可选列：标题、项目匹配（填写内容项目 ID 或唯一标题）。不填标题时按「平台 + 日期」生成汇总标题。
        </p>
        {fileName ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>已选择：{fileName}</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={clearFile}
              disabled={pending || importing}
            >
              清除选择
            </Button>
          </div>
        ) : null}
      </div>

      {pending ? (
        <p role="status" className="text-xs text-muted-foreground">
          正在解析并校验 CSV…
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          data-testid="csv-error"
          className="rounded-[12px] border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      {analysis ? (
        <>
          <div className="flex flex-col gap-3 rounded-[16px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span data-testid="csv-total-rows">数据行：{analysis.totalRows}</span>
              <span data-testid="csv-valid-rows">
                有效行：{analysis.validRows.length}
              </span>
              <span data-testid="csv-error-count">
                错误行：{analysis.errorRows.length}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CSV_MAPPING_FIELDS.map((field) => (
                <div key={field} className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={`csv-map-${field}`} className="text-xs">
                    {CSV_MAPPING_FIELD_LABELS[field]}
                    {REQUIRED_FIELDS.has(field) ? " *" : ""}
                  </Label>
                  <select
                    id={`csv-map-${field}`}
                    data-testid={`csv-map-${field}`}
                    value={mapping[field]}
                    onChange={(event) => handleMappingChange(field, event.target.value)}
                    disabled={pending || importing}
                    className={selectClassName}
                  >
                    <option value="">
                      {REQUIRED_FIELDS.has(field) ? "未选择（必填）" : "未选择（跳过）"}
                    </option>
                    {analysis.headers.map((header, index) => (
                      <option key={`${index}-${header}`} value={String(index)}>
                        {index + 1}. {header || `（空列名 ${index + 1}）`}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {missingFields.length > 0 ? (
              <p
                role="status"
                data-testid="csv-missing-fields"
                className="rounded-[12px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-sm text-[var(--color-warning)]"
              >
                缺少必填列映射：
                {missingFields.map((field) => CSV_MAPPING_FIELD_LABELS[field]).join("、")}
                。请为每个必填项选择对应列。
              </p>
            ) : null}

            {analysis.sampleRows.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium">
                  前 {analysis.sampleRows.length} 行预览（共 {analysis.totalRows} 行）
                </p>
                <div className="overflow-x-auto rounded-[12px] border border-border/60 bg-card">
                  <table
                    data-testid="csv-preview-table"
                    className="w-full min-w-max border-collapse text-left text-xs"
                  >
                    <thead>
                      <tr className="border-b border-border/60 bg-[var(--color-surface-muted)]/70">
                        {analysis.headers.map((header, index) => (
                          <th key={`${index}-${header}`} className="px-2.5 py-2 font-medium">
                            {header || `（空列名 ${index + 1}）`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.sampleRows.map((row, rowIndex) => (
                        <tr
                          key={rowIndex}
                          className="border-b border-border/40 last:border-b-0"
                        >
                          {row.map((cell, cellIndex) => (
                            <td
                              key={cellIndex}
                              className="max-w-[220px] truncate px-2.5 py-1.5"
                              title={cell}
                            >
                              {cell || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>

          {analysis.errorRows.length > 0 ? (
            <div
              data-testid="csv-error-rows"
              className="flex flex-col gap-2 rounded-[16px] border border-destructive/25 bg-[var(--color-danger-soft)]/60 p-4"
            >
              <p className="text-sm font-medium text-destructive">
                错误行报告（{analysis.errorRows.length} 行）
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                以下行未通过校验。导入时只写入有效行，错误行会被跳过并保留在此报告中。
              </p>
              <ul className="max-h-56 overflow-auto rounded-[12px] border border-border/60 bg-card p-2.5 text-xs">
                {analysis.errorRows.map((row) => (
                  <li
                    key={row.rowNumber}
                    data-testid="csv-error-row"
                    className="border-b border-border/40 py-1.5 leading-relaxed last:border-b-0"
                  >
                    <span className="font-medium">第 {row.rowNumber} 行：</span>
                    {row.messages.join("；")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {mappingResolved && analysis.validRows.length === 0 ? (
            <p
              role="status"
              data-testid="csv-no-valid-rows"
              className="rounded-[12px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-sm text-[var(--color-warning)]"
            >
              CSV 中没有可导入的有效数据行，请修正错误行后重新选择文件。
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              data-testid="csv-import-button"
              onClick={() => void handleImport()}
              disabled={!canImport}
            >
              {importing
                ? "导入中…"
                : `确认导入有效行${mappingResolved ? `（${analysis.validRows.length} 行）` : ""}`}
            </Button>
            {analysis.errorRows.length > 0 && mappingResolved ? (
              <span className="text-xs text-muted-foreground">
                将跳过 {analysis.errorRows.length} 行错误行
              </span>
            ) : null}
          </div>

          {importMessage ? (
            <p
              role="status"
              data-testid="csv-import-message"
              className="rounded-[12px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]"
            >
              {importMessage}
              {importResult && importResult.errorRows.length > 0
                ? ` 错误行未导入，请查看上方错误行报告。`
                : ""}
            </p>
          ) : null}
          {importError ? (
            <p
              role="alert"
              data-testid="csv-import-error"
              className="rounded-[12px] border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive"
            >
              {importError}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
