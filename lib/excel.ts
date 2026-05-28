import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";

/** One worksheet, converted to a header row + data rows. */
export interface SheetData {
  name: string;
  /** Column headers, in order. Empty if the sheet has no rows. */
  headers: string[];
  /** Rows, each keyed by header name. */
  rows: Record<string, string | number | boolean | null>[];
}

export interface Workbook {
  /** Absolute path the workbook was loaded from. */
  sourcePath: string;
  sheets: SheetData[];
  /** Total data rows across every sheet (excludes header rows). */
  totalRows: number;
}

/**
 * Candidate locations for the bundled workbook. The first that exists wins.
 * `EXCEL_FILE_PATH` (absolute or relative to cwd) overrides everything.
 */
function candidatePaths(): string[] {
  const paths: string[] = [];
  if (process.env.EXCEL_FILE_PATH) {
    paths.push(process.env.EXCEL_FILE_PATH);
  }
  // process.cwd() is the project root on Vercel; data/** is bundled via vercel.json.
  paths.push(join(process.cwd(), "data", "data.xlsx"));
  // Fallback for local execution from within /api or /lib.
  paths.push(join(process.cwd(), "..", "data", "data.xlsx"));
  return paths;
}

function resolveWorkbookPath(): string {
  for (const candidate of candidatePaths()) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    "Excel workbook not found. Expected data/data.xlsx (or set EXCEL_FILE_PATH).",
  );
}

/**
 * Module-level cache. Serverless containers stay warm between invocations, so
 * we parse the workbook once per cold start and reuse it. The cache is keyed by
 * the file's mtime so a redeploy with new data is picked up.
 */
let cache: { mtimeMs: number; workbook: Workbook } | null = null;

export function loadWorkbook(): Workbook {
  const path = resolveWorkbookPath();
  const { mtimeMs } = statSync(path);

  if (cache && cache.mtimeMs === mtimeMs) {
    return cache.workbook;
  }

  const raw = readFileSync(path);
  const wb = XLSX.read(raw, { type: "buffer" });

  const sheets: SheetData[] = wb.SheetNames.map((name) => {
    const worksheet = wb.Sheets[name];
    // defval: null keeps empty cells aligned to their column.
    const rows = XLSX.utils.sheet_to_json<Record<string, string | number | boolean | null>>(
      worksheet,
      { defval: null },
    );
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { name, headers, rows };
  });

  const workbook: Workbook = {
    sourcePath: path,
    sheets,
    totalRows: sheets.reduce((sum, s) => sum + s.rows.length, 0),
  };

  cache = { mtimeMs, workbook };
  return workbook;
}

/**
 * Render the workbook as compact CSV-style text for the model. This is the
 * stable context we send to Claude (and cache). Large sheets are capped so a
 * single huge file can't blow past the context window.
 */
export function workbookToText(workbook: Workbook, maxRowsPerSheet = 2000): string {
  const parts: string[] = [];

  for (const sheet of workbook.sheets) {
    parts.push(`# Sheet: ${sheet.name}`);

    if (sheet.rows.length === 0) {
      parts.push("(empty sheet)\n");
      continue;
    }

    parts.push(`Columns: ${sheet.headers.join(", ")}`);
    parts.push(`Row count: ${sheet.rows.length}`);
    parts.push("");
    parts.push(sheet.headers.map(csvEscape).join(","));

    const shown = sheet.rows.slice(0, maxRowsPerSheet);
    for (const row of shown) {
      parts.push(sheet.headers.map((h) => csvEscape(row[h])).join(","));
    }

    if (sheet.rows.length > shown.length) {
      parts.push(`... (${sheet.rows.length - shown.length} more rows truncated)`);
    }
    parts.push("");
  }

  return parts.join("\n");
}

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
