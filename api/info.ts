import type { VercelRequest, VercelResponse } from "@vercel/node";
import { loadWorkbook } from "../lib/excel.js";

/**
 * Lightweight metadata endpoint the front end uses to show what data is
 * available (sheet names, columns, row counts) without exposing every row.
 */
export default function handler(req: VercelRequest, res: VercelResponse): void {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed. Use GET." });
    return;
  }

  try {
    const workbook = loadWorkbook();
    res.status(200).json({
      totalRows: workbook.totalRows,
      sheets: workbook.sheets.map((s) => ({
        name: s.name,
        columns: s.headers,
        rowCount: s.rows.length,
      })),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to read the spreadsheet.",
    });
  }
}
