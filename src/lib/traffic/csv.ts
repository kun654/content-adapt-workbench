import { getPlatformConfig, PLATFORMS, type PlatformId } from "@/lib/content/platforms";
import { isValidDateKey } from "@/lib/shared/time";
import {
  CSV_MAPPING_FIELD_LABELS,
  CSV_MAPPING_FIELDS,
  CSV_REQUIRED_FIELDS,
  CSV_SAMPLE_ROW_LIMIT,
  CsvImportError,
  MAX_CSV_FILE_BYTES,
  MAX_CSV_ROWS,
  type CsvColumnMapping,
  type CsvImportAnalysis,
  type CsvMappingField,
  type CsvMappingInput,
  type CsvRowError,
  type CsvTrafficRow,
} from "./types";

const MAX_METRIC = 1_000_000_000;
const MAX_TITLE_LENGTH = 500;
const MAX_PROJECT_LENGTH = 200;

export type CsvRow = {
  rowNumber: number;
  cells: string[];
};

export type ParsedCsv = {
  headers: string[];
  rows: CsvRow[];
};

export type CsvProjectRef = {
  id: string;
  title: string;
};

export function validateCsvFileMeta(meta: {
  name: string;
  type: string;
  size: number;
}): void {
  const name = meta.name.trim();
  if (!name) {
    throw new CsvImportError("请选择要导入的 CSV 文件。");
  }
  const isCsvExtension = name.toLowerCase().endsWith(".csv");
  const isCsvMime = meta.type.trim().toLowerCase() === "text/csv";
  if (!isCsvExtension && !isCsvMime) {
    throw new CsvImportError("仅支持导入 .csv 文件（MIME 类型 text/csv）。");
  }
  if (!Number.isFinite(meta.size) || meta.size <= 0) {
    throw new CsvImportError("CSV 文件为空，无法导入。");
  }
  if (meta.size > MAX_CSV_FILE_BYTES) {
    throw new CsvImportError(
      `CSV 文件不能超过 ${Math.floor(MAX_CSV_FILE_BYTES / 1024)} KB，请拆分后导入。`,
    );
  }
}

export function parseCsvText(text: string): ParsedCsv {
  const byteLength = new TextEncoder().encode(text).length;
  if (byteLength === 0) {
    throw new CsvImportError("CSV 文件为空，无法导入。");
  }
  if (byteLength > MAX_CSV_FILE_BYTES) {
    throw new CsvImportError(
      `CSV 文件不能超过 ${Math.floor(MAX_CSV_FILE_BYTES / 1024)} KB，请拆分后导入。`,
    );
  }
  if (text.includes("\u0000")) {
    throw new CsvImportError("文件包含二进制内容，不是有效的 CSV 文本。");
  }

  const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const rawRows: CsvRow[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteStartLine = 1;
  let line = 1;
  let rowStartLine = 1;

  const pushRow = () => {
    cells.push(field);
    field = "";
    if (cells.some((cell) => cell.trim().length > 0)) {
      rawRows.push({ rowNumber: rowStartLine, cells });
    }
    cells = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") {
          line += 1;
        } else if (char === "\r") {
          if (source[index + 1] !== "\n") {
            line += 1;
          }
        }
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
      quoteStartLine = line;
      continue;
    }
    if (char === ",") {
      cells.push(field);
      field = "";
      continue;
    }
    if (char === "\r" || char === "\n") {
      if (char === "\r" && source[index + 1] === "\n") {
        index += 1;
      }
      pushRow();
      line += 1;
      rowStartLine = line;
      continue;
    }
    field += char;
  }

  if (inQuotes) {
    throw new CsvImportError(`CSV 第 ${quoteStartLine} 行的引号未闭合。`);
  }
  if (field.length > 0 || cells.length > 0) {
    pushRow();
  }

  if (rawRows.length === 0) {
    throw new CsvImportError("CSV 文件为空，无法导入。");
  }

  const [headerRow, ...dataRows] = rawRows;
  const headers = headerRow.cells.map((cell) => cell.trim());
  if (headers.length === 0 || headers.every((header) => !header)) {
    throw new CsvImportError("CSV 缺少表头行，请在第一行填写列名。");
  }
  if (dataRows.length === 0) {
    throw new CsvImportError("CSV 文件没有数据行。");
  }
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new CsvImportError(
      `CSV 数据行不能超过 ${MAX_CSV_ROWS} 行，当前为 ${dataRows.length} 行，请拆分后导入。`,
    );
  }
  return { headers, rows: dataRows };
}

function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_\-—/／()（）]/g, "");
}

const HEADER_ALIASES: Record<CsvMappingField, string[]> = {
  date: ["日期", "统计日期", "date", "statdate", "stat_date"],
  platform: ["平台", "platform"],
  views: ["播放", "阅读", "播放量", "阅读量", "播放/阅读", "播放或阅读", "浏览量", "views", "reads", "plays", "play"],
  likes: ["点赞", "点赞数", "赞", "likes", "like"],
  comments: ["评论", "评论数", "comments", "comment"],
  shares: ["分享", "分享数", "转发", "转发数", "shares", "share"],
  followerDelta: ["粉丝变化", "涨粉", "涨粉数", "粉丝增减", "粉丝变化数", "fansdelta", "followerdelta", "follower_delta", "fans_delta"],
  title: ["标题", "作品标题", "内容标题", "title"],
  project: ["项目", "内容项目", "项目匹配", "项目id", "project", "projectid", "project_id"],
};

export function detectCsvMapping(
  headers: string[],
): Partial<Record<CsvMappingField, number>> {
  const normalizedHeaders = headers.map(normalizeHeader);
  const used = new Set<number>();
  const mapping: Partial<Record<CsvMappingField, number>> = {};
  for (const field of CSV_MAPPING_FIELDS) {
    const aliases = HEADER_ALIASES[field].map(normalizeHeader);
    const index = normalizedHeaders.findIndex(
      (header, headerIndex) => !used.has(headerIndex) && aliases.includes(header),
    );
    if (index >= 0) {
      mapping[field] = index;
      used.add(index);
    }
  }
  return mapping;
}

export function resolveCsvMapping(
  headers: string[],
  raw: CsvMappingInput | undefined,
): {
  mapping: CsvColumnMapping | null;
  selected: Partial<Record<CsvMappingField, number>>;
  missingFields: CsvMappingField[];
} {
  const selected: Partial<Record<CsvMappingField, number>> = {};
  const usedColumns = new Map<number, CsvMappingField>();

  for (const field of CSV_MAPPING_FIELDS) {
    const value = raw?.[field];
    if (value === undefined || value === null || value === "") {
      continue;
    }
    const index = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(index) || index < 0 || index >= headers.length) {
      throw new CsvImportError(`${CSV_MAPPING_FIELD_LABELS[field]}映射的列不存在。`);
    }
    const previous = usedColumns.get(index);
    if (previous) {
      throw new CsvImportError(
        `列映射不能重复使用同一列：${CSV_MAPPING_FIELD_LABELS[previous]} 与 ${CSV_MAPPING_FIELD_LABELS[field]}。`,
      );
    }
    usedColumns.set(index, field);
    selected[field] = index;
  }

  const missingFields = CSV_REQUIRED_FIELDS.filter((field) => selected[field] === undefined);
  if (missingFields.length > 0) {
    return { mapping: null, selected, missingFields: [...missingFields] };
  }
  return {
    mapping: {
      date: selected.date as number,
      platform: selected.platform as number,
      views: selected.views as number,
      likes: selected.likes as number,
      comments: selected.comments as number,
      shares: selected.shares as number,
      followerDelta: selected.followerDelta as number,
      title: selected.title ?? null,
      project: selected.project ?? null,
    },
    selected,
    missingFields: [],
  };
}

const PLATFORM_LOOKUP = new Map<string, PlatformId>();
for (const platform of PLATFORMS) {
  PLATFORM_LOOKUP.set(platform.id.toLowerCase(), platform.id);
  PLATFORM_LOOKUP.set(platform.name, platform.id);
}

function normalizePlatformCell(value: string): PlatformId | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return PLATFORM_LOOKUP.get(trimmed) ?? PLATFORM_LOOKUP.get(trimmed.toLowerCase()) ?? null;
}

function parseIntegerField(
  raw: string,
  label: string,
  allowNegative: boolean,
): { value: number | null; error: string | null } {
  if (!raw) {
    return { value: null, error: `${label}不能为空` };
  }
  if (!/^[+-]?\d+$/.test(raw)) {
    return { value: null, error: `${label}必须是整数` };
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    return { value: null, error: `${label}超出范围` };
  }
  if (!allowNegative && value < 0) {
    return { value: null, error: `${label}不能为负数` };
  }
  if (Math.abs(value) > MAX_METRIC) {
    return { value: null, error: `${label}超出范围` };
  }
  return { value, error: null };
}

export function analyzeCsvImport(input: {
  text: string;
  rawMapping?: CsvMappingInput;
  projects?: CsvProjectRef[];
  now?: Date;
  fileName?: string;
}): CsvImportAnalysis {
  const parsed = parseCsvText(input.text);
  const rawMapping = input.rawMapping ?? detectCsvMapping(parsed.headers);
  const resolved = resolveCsvMapping(parsed.headers, rawMapping);
  const sampleRows = parsed.rows
    .slice(0, CSV_SAMPLE_ROW_LIMIT)
    .map((row) => parsed.headers.map((_, index) => row.cells[index] ?? ""));

  if (!resolved.mapping) {
    return {
      headers: parsed.headers,
      mapping: null,
      selectedMapping: resolved.selected,
      missingFields: resolved.missingFields,
      sampleRows,
      totalRows: parsed.rows.length,
      validRows: [],
      errorRows: [],
    };
  }

  const mapping = resolved.mapping;
  const projects = input.projects ?? [];
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  const projectsByTitle = new Map<string, CsvProjectRef[]>();
  for (const project of projects) {
    const key = project.title.trim();
    const list = projectsByTitle.get(key) ?? [];
    list.push(project);
    projectsByTitle.set(key, list);
  }

  const validRows: CsvTrafficRow[] = [];
  const errorRows: CsvRowError[] = [];

  for (const row of parsed.rows) {
    const messages: string[] = [];
    if (
      row.cells.length > parsed.headers.length &&
      row.cells.slice(parsed.headers.length).some((cell) => cell.trim().length > 0)
    ) {
      messages.push(`列数超过表头列数（表头 ${parsed.headers.length} 列）`);
    }

    const cell = (field: CsvMappingField): string => {
      const index = mapping[field];
      if (index === null || index === undefined) {
        return "";
      }
      return (row.cells[index] ?? "").trim();
    };

    const dateRaw = cell("date");
    let statDate: string | null = null;
    if (!dateRaw) {
      messages.push("日期不能为空");
    } else if (!isValidDateKey(dateRaw)) {
      messages.push("日期格式应为 YYYY-MM-DD");
    } else {
      statDate = dateRaw;
    }

    const platformRaw = cell("platform");
    const platform = normalizePlatformCell(platformRaw);
    if (!platformRaw) {
      messages.push("平台不能为空");
    } else if (!platform) {
      messages.push("平台只能是 xiaohongshu/wechat/douyin/shipinhao 或 小红书/公众号/抖音/视频号");
    }

    const viewsParsed = parseIntegerField(cell("views"), "播放/阅读", false);
    const likesParsed = parseIntegerField(cell("likes"), "点赞", false);
    const commentsParsed = parseIntegerField(cell("comments"), "评论", false);
    const sharesParsed = parseIntegerField(cell("shares"), "分享", false);
    const followerParsed = parseIntegerField(cell("followerDelta"), "粉丝变化", true);
    for (const result of [viewsParsed, likesParsed, commentsParsed, sharesParsed, followerParsed]) {
      if (result.error) {
        messages.push(result.error);
      }
    }

    const titleRaw = cell("title").replace(/\s+/g, " ").trim();
    if (titleRaw.length > MAX_TITLE_LENGTH) {
      messages.push(`标题不能超过 ${MAX_TITLE_LENGTH} 个字符`);
    }

    const projectRaw = cell("project");
    let matchedProject: CsvProjectRef | null = null;
    if (projectRaw) {
      if (projectRaw.length > MAX_PROJECT_LENGTH) {
        messages.push(`项目标识不能超过 ${MAX_PROJECT_LENGTH} 个字符`);
      } else {
        const byId = projectsById.get(projectRaw);
        if (byId) {
          matchedProject = byId;
        } else {
          const matches = projectsByTitle.get(projectRaw) ?? [];
          if (matches.length === 1) {
            matchedProject = matches[0];
          } else if (matches.length > 1) {
            messages.push(`项目名称不唯一，请填写项目 ID：${projectRaw}`);
          } else {
            messages.push(`未找到匹配的内容项目：${projectRaw}`);
          }
        }
      }
    }

    if (messages.length > 0) {
      errorRows.push({ rowNumber: row.rowNumber, messages });
      continue;
    }

    const resolvedPlatform = platform as PlatformId;
    const platformName = getPlatformConfig(resolvedPlatform)?.name ?? resolvedPlatform;
    const title = titleRaw || matchedProject?.title || `${platformName} ${statDate} 汇总`;

    validRows.push({
      rowNumber: row.rowNumber,
      statDate: statDate as string,
      platform: resolvedPlatform,
      contentProjectId: matchedProject?.id ?? null,
      externalId: null,
      title,
      link: null,
      publishedAt: null,
      views: viewsParsed.value as number,
      likes: likesParsed.value as number,
      comments: commentsParsed.value as number,
      shares: sharesParsed.value as number,
      favorites: null,
      followerDelta: followerParsed.value as number,
      raw: {
        csv: {
          fileName: input.fileName ?? null,
          rowNumber: row.rowNumber,
        },
      },
    });
  }

  return {
    headers: parsed.headers,
    mapping,
    selectedMapping: resolved.selected,
    missingFields: [],
    sampleRows,
    totalRows: parsed.rows.length,
    validRows,
    errorRows,
  };
}
